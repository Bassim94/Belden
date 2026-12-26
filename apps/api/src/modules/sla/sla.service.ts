import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  EscalationStatus,
  Prisma,
  RequestPriority,
  RequestStatus,
  SlaEventType,
  SlaTimerEventType,
  SourceApp,
} from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateSlaPolicyDto } from './dto/create-sla-policy.dto';
import type { ResolveEscalationDto } from './dto/resolve-escalation.dto';

/** A request's lifecycle is terminal for SLA purposes once it reaches any of these. */
const TERMINAL_STATUSES: RequestStatus[] = [
  RequestStatus.COMPLETED,
  RequestStatus.CLOSED,
  RequestStatus.CANCELLED,
  RequestStatus.REJECTED,
];

/**
 * SLA engine (brief Phase 6). Two stages are actively timed and enforced end-to-end:
 *  - `response`  — SUBMITTED until the request first moves to any other status.
 *  - `resolution` — SUBMITTED until a terminal status (COMPLETED/CLOSED/CANCELLED/REJECTED).
 * The schema (and CreateSlaPolicyDto) carries every per-stage minute target the brief
 * describes (quotation request/received/approval, provider assignment, scheduling, arrival,
 * closure) so a policy can be fully configured, but only these two are evaluated by the sweep
 * below this round — finer per-stage timers are intentionally deferred, same as Phase 3
 * originally deferred all of Phase 6 (see docs/operations/sprint-plan.md).
 */
@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- Policy management (sla.manage) ----

  async listPolicies(principal: AuthenticatedPrincipal) {
    return this.prisma.slaPolicy.findMany({
      where: { organizationId: principal.organizationId as string },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPolicy(principal: AuthenticatedPrincipal, dto: CreateSlaPolicyDto, sourceApp: SourceApp, ipAddress: string | null) {
    const policy = await this.prisma.slaPolicy.create({
      data: { organizationId: principal.organizationId as string, ...dto },
    });
    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'sla_policy.create',
      entityType: 'sla_policy',
      entityId: policy.id,
      newValue: dto,
      sourceApp,
      ipAddress,
    });
    return policy;
  }

  // ---- Resolution: most-specific-match, same spirit as ApprovalPolicy's band match ----

  private async resolvePolicyForRequest(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      buildingId: string;
      propertyManagerId: string;
      serviceCategoryId: string;
      priority: RequestPriority;
    },
  ) {
    const contractBuilding = await tx.contractBuilding.findFirst({
      where: { buildingId: params.buildingId, contract: { status: { in: ['ACTIVE', 'EXPIRING'] } } },
      select: { contractId: true },
    });

    const orConditions: Prisma.SlaPolicyWhereInput[] = [
      { contractId: null, buildingId: null, propertyManagerId: null, serviceCategoryId: null },
      { buildingId: params.buildingId },
      { propertyManagerId: params.propertyManagerId },
      { serviceCategoryId: params.serviceCategoryId },
    ];
    if (contractBuilding) orConditions.push({ contractId: contractBuilding.contractId });

    const candidates = await tx.slaPolicy.findMany({
      where: { organizationId: params.organizationId, OR: orConditions },
    });

    const eligible = candidates.filter((p) => !p.priority || p.priority === params.priority);
    const specificity = (p: (typeof candidates)[number]) =>
      [p.contractId, p.buildingId, p.propertyManagerId, p.serviceCategoryId].filter(Boolean).length;

    eligible.sort((a, b) => specificity(b) - specificity(a));
    return eligible[0] ?? null;
  }

  /** Called from RequestsService.createRequestRecord, inside the same transaction. Best-effort: no policy configured for this context means no SLA tracking, not an error. */
  async onRequestCreated(
    tx: Prisma.TransactionClient,
    request: {
      id: string;
      organizationId: string;
      buildingId: string;
      propertyManagerId: string;
      serviceCategoryId: string;
      priority: RequestPriority;
    },
  ): Promise<void> {
    const policy = await this.resolvePolicyForRequest(tx, request);
    if (!policy) return;

    const now = Date.now();
    const responseTargetMinutes = policy.firstResponseMinutes ?? policy.responseMinutes;
    const data: Prisma.MaintenanceRequestUpdateInput = { slaPolicy: { connect: { id: policy.id } } };
    if (responseTargetMinutes != null) {
      data.responseDeadline = new Date(now + responseTargetMinutes * 60_000);
    }
    if (policy.resolutionMinutes != null) {
      data.resolutionDeadline = new Date(now + policy.resolutionMinutes * 60_000);
    }

    await tx.maintenanceRequest.update({ where: { id: request.id }, data });

    if (responseTargetMinutes != null) {
      await tx.slaTimerEvent.create({
        data: { maintenanceRequestId: request.id, stage: 'response', eventType: SlaTimerEventType.START },
      });
    }
    if (policy.resolutionMinutes != null) {
      await tx.slaTimerEvent.create({
        data: { maintenanceRequestId: request.id, stage: 'resolution', eventType: SlaTimerEventType.START },
      });
    }
  }

  /** Called from RequestsService.applyStatusTransition, inside the same transaction. */
  async onStatusTransition(
    tx: Prisma.TransactionClient,
    requestId: string,
    from: RequestStatus,
    to: RequestStatus,
    recordedByUserId: string | null,
  ): Promise<void> {
    const request = await tx.maintenanceRequest.findUnique({
      where: { id: requestId },
      select: { slaPolicyId: true },
    });
    if (!request?.slaPolicyId) return;

    if (from === RequestStatus.SUBMITTED) {
      await tx.slaTimerEvent.create({
        data: {
          maintenanceRequestId: requestId,
          stage: 'response',
          eventType: SlaTimerEventType.STOP,
          recordedByUserId,
        },
      });
    }
    if (TERMINAL_STATUSES.includes(to)) {
      await tx.slaTimerEvent.create({
        data: {
          maintenanceRequestId: requestId,
          stage: 'resolution',
          eventType: SlaTimerEventType.STOP,
          recordedByUserId,
        },
      });
    }
  }

  // ---- Breach sweep: cron (every 5 minutes) + a manual trigger for ops/tests ----

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scheduledSweep(): Promise<void> {
    try {
      await this.sweepBreaches();
    } catch (error) {
      this.logger.error(`SLA sweep failed: ${(error as Error).message}`);
    }
  }

  async sweepBreaches(): Promise<{ warnings: number; breaches: number }> {
    const now = new Date();
    const requests = await this.prisma.maintenanceRequest.findMany({
      where: { slaPolicyId: { not: null }, status: { notIn: TERMINAL_STATUSES } },
      include: { slaPolicy: true },
    });

    let warnings = 0;
    let breaches = 0;

    for (const request of requests) {
      if (!request.slaPolicy) continue;
      const stages: Array<{ stage: string; deadline: Date | null; active: boolean }> = [
        { stage: 'response', deadline: request.responseDeadline, active: request.status === RequestStatus.SUBMITTED },
        { stage: 'resolution', deadline: request.resolutionDeadline, active: true },
      ];

      for (const { stage, deadline, active } of stages) {
        if (!active || !deadline) continue;
        const target = deadline.getTime() - request.createdAt.getTime();
        const warningAt = request.createdAt.getTime() + (target * request.slaPolicy.warningThresholdPct) / 100;

        if (now.getTime() >= deadline.getTime()) {
          if (await this.recordEventOnce(request.id, stage, SlaEventType.BREACH)) {
            breaches += 1;
            await this.onBreach(request.id, request.organizationId, request.requestNumber, stage);
          }
        } else if (now.getTime() >= warningAt) {
          if (await this.recordEventOnce(request.id, stage, SlaEventType.WARNING)) {
            warnings += 1;
          }
        }
      }
    }

    return { warnings, breaches };
  }

  /** Each (request, stage, type) fires at most once per request lifetime — returns true iff it just created the event. */
  private async recordEventOnce(requestId: string, stage: string, type: SlaEventType): Promise<boolean> {
    const existing = await this.prisma.slaEvent.findFirst({ where: { maintenanceRequestId: requestId, stage, type } });
    if (existing) return false;
    await this.prisma.slaEvent.create({ data: { maintenanceRequestId: requestId, stage, type } });
    return true;
  }

  private async onBreach(requestId: string, organizationId: string, requestNumber: string, stage: string): Promise<void> {
    const openEscalation = await this.prisma.escalation.findFirst({
      where: { maintenanceRequestId: requestId, status: { in: [EscalationStatus.OPEN, EscalationStatus.IN_PROGRESS] } },
    });
    if (!openEscalation) {
      await this.prisma.escalation.create({
        data: {
          maintenanceRequestId: requestId,
          reason: `SLA breach: ${stage} stage exceeded its target`,
          raisedByUserId: 'SYSTEM',
        },
      });
    }

    const opsAgents = await this.prisma.userRole.findMany({
      where: { role: { key: SystemRoleKey.BELDEN_OPS_AGENT }, user: { organizationId, status: 'ACTIVE' } },
      select: { userId: true },
      distinct: ['userId'],
    });

    for (const { userId } of opsAgents) {
      try {
        await this.notifications.notify({
          userId,
          eventType: 'SLA_BREACH',
          placeholders: { requestNumber, stage },
          relatedEntityType: 'maintenance_request',
          relatedEntityId: requestId,
        });
      } catch (error) {
        this.logger.warn(`Failed to notify ops agent ${userId} of SLA breach on ${requestNumber}: ${(error as Error).message}`);
      }
    }
  }

  // ---- Escalations (sla.manage) ----

  async listEscalations(principal: AuthenticatedPrincipal, status?: EscalationStatus) {
    return this.prisma.escalation.findMany({
      where: {
        status,
        request: { organizationId: principal.organizationId as string },
      },
      include: { request: { select: { requestNumber: true, title: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolveEscalation(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ResolveEscalationDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const escalation = await this.prisma.escalation.findFirst({
      where: { id, request: { organizationId: principal.organizationId as string } },
    });
    if (!escalation) throw new NotFoundException('Escalation not found');
    if (escalation.status === EscalationStatus.RESOLVED) {
      throw new ForbiddenException('Escalation is already resolved');
    }

    const updated = await this.prisma.escalation.update({
      where: { id },
      data: {
        status: EscalationStatus.RESOLVED,
        resolvedAt: new Date(),
        assignedToUserId: principal.userId,
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'escalation.resolve',
      entityType: 'escalation',
      entityId: id,
      newValue: { notes: dto.notes },
      sourceApp,
      ipAddress,
    });

    return updated;
  }
}
