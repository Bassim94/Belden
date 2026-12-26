import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  RequestPriority,
  RequestSource,
  RequestStatus,
  SourceApp,
} from '@prisma/client';
import {
  getManualTransitionRule,
  isValidRequestTransition,
  SystemRoleKey,
  type RequestStatus as SharedRequestStatus,
} from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SlaService } from '../sla/sla.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateRequestDto } from './dto/create-request.dto';
import type { UpdateRequestDto } from './dto/update-request.dto';
import type { UpdateStatusDto } from './dto/update-status.dto';

export interface ListRequestsFilters {
  status?: RequestStatus;
  priority?: RequestPriority;
  buildingId?: string;
  serviceCategoryId?: string;
  search?: string;
}

/** Input to create a request bypassing the HTTP principal — used by the WhatsApp intake pipeline. */
export interface CreateRequestInternalInput {
  organizationId: string;
  unitId: string;
  residentUserId: string;
  serviceCategoryId: string;
  serviceSubcategoryId?: string;
  title: string;
  description: string;
  priority?: RequestPriority;
  source: RequestSource;
  preferredVisitWindows?: string[];
  accessInstructions?: string;
  contactPhone?: string;
  contactName?: string;
  internalNotes?: string;
  sourceApp: SourceApp;
  actorUserId: string | null;
  ipAddress?: string | null;
}

const RESIDENT_UPDATABLE_FIELDS = ['accessInstructions', 'contactPhone', 'contactName'] as const;

@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sla: SlaService,
    private readonly notifications: NotificationsService,
  ) {}

  private isResidentOnly(principal: AuthenticatedPrincipal): boolean {
    return (
      principal.roles.length > 0 &&
      principal.roles.every((r) => r.roleKey === SystemRoleKey.RESIDENT)
    );
  }

  private isServiceProviderOnly(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.length > 0 && principal.roles.every((r) => r.scopeType === 'SERVICE_PROVIDER');
  }

  /**
   * Tenant + role scoped visibility, per docs/workflows/role-permission-matrix.md's footnote
   * ("a RES only sees their own occupancies/requests"). Property-manager/service-provider
   * scoping is wired for when Phase 4/5 start seeding staff users with those role scopes;
   * today's seed only has Belden staff (org-wide) and one resident, so only those two paths
   * are exercised, but both are written generically rather than special-cased.
   */
  private visibilityWhere(principal: AuthenticatedPrincipal): Prisma.MaintenanceRequestWhereInput {
    if (!principal.organizationId) {
      // A principal with no organization (should not normally happen post-seed) sees nothing —
      // the safe default rather than an unscoped query. Mirrors UsersService's same rule.
      return { id: '00000000-0000-0000-0000-000000000000' };
    }

    const base: Prisma.MaintenanceRequestWhereInput = {
      organizationId: principal.organizationId,
      deletedAt: null,
    };

    if (this.isResidentOnly(principal)) {
      return { ...base, residentUserId: principal.userId };
    }

    const pmScopeIds = principal.roles
      .filter((r) => r.scopeType === 'PROPERTY_MANAGER' && r.scopeId)
      .map((r) => r.scopeId as string);
    const buildingScopeIds = principal.roles
      .filter((r) => r.scopeType === 'BUILDING' && r.scopeId)
      .map((r) => r.scopeId as string);
    const providerScopeIds = principal.roles
      .filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId)
      .map((r) => r.scopeId as string);

    const isBeldenStaff = principal.roles.some((r) =>
      [
        SystemRoleKey.BELDEN_SUPER_ADMIN,
        SystemRoleKey.BELDEN_ADMIN,
        SystemRoleKey.BELDEN_OPS_AGENT,
        SystemRoleKey.AUDITOR,
        SystemRoleKey.BELDEN_FINANCE,
        SystemRoleKey.BELDEN_CONTRACT_MANAGER,
      ].includes(r.roleKey as SystemRoleKey),
    );

    if (isBeldenStaff) return base; // org-wide

    if (pmScopeIds.length > 0 || buildingScopeIds.length > 0) {
      return {
        ...base,
        OR: [
          ...(pmScopeIds.length ? [{ propertyManagerId: { in: pmScopeIds } }] : []),
          ...(buildingScopeIds.length ? [{ buildingId: { in: buildingScopeIds } }] : []),
        ],
      };
    }

    if (providerScopeIds.length > 0) {
      // A provider sees requests it's already assigned to AND requests it's been invited to
      // quote on (Phase 4) — the latter has no assignedServiceProviderId yet.
      return {
        ...base,
        OR: [
          { assignedServiceProviderId: { in: providerScopeIds } },
          { quotationRequests: { some: { serviceProviderId: { in: providerScopeIds } } } },
        ],
      };
    }

    // No recognized scope — safe default is "see nothing" rather than accidentally org-wide.
    return { ...base, id: '00000000-0000-0000-0000-000000000000' };
  }

  private redact<T extends { internalNotes?: string | null }>(
    principal: AuthenticatedPrincipal,
    request: T,
  ): T {
    // internalNotes is ops-staff-only commentary — residents never saw it, but Phase 4 gave
    // invited providers visibility into the request itself (to review/quote on it) without
    // revisiting this redaction, so they could read it too. contactPhone/accessInstructions
    // are left as-is: a provider legitimately needs those to do the job.
    if (!this.isResidentOnly(principal) && !this.isServiceProviderOnly(principal)) return request;
    return { ...request, internalNotes: null };
  }

  async list(principal: AuthenticatedPrincipal, filters: ListRequestsFilters, page = 1, pageSize = 20) {
    const take = Math.min(pageSize, 100);
    const skip = (Math.max(page, 1) - 1) * take;

    // visibilityWhere() may itself carry an `OR` (e.g. a provider's own-vs-invited scoping) —
    // spreading a second `OR` for search would silently replace it (last key wins), letting a
    // scoped principal's search match requests outside their scope. AND the two instead.
    const where: Prisma.MaintenanceRequestWhereInput = {
      AND: [
        this.visibilityWhere(principal),
        ...(filters.status ? [{ status: filters.status }] : []),
        ...(filters.priority ? [{ priority: filters.priority }] : []),
        ...(filters.buildingId ? [{ buildingId: filters.buildingId }] : []),
        ...(filters.serviceCategoryId ? [{ serviceCategoryId: filters.serviceCategoryId }] : []),
        ...(filters.search
          ? [
              {
                OR: [
                  { requestNumber: { contains: filters.search, mode: Prisma.QueryMode.insensitive } },
                  { title: { contains: filters.search, mode: Prisma.QueryMode.insensitive } },
                ],
              },
            ]
          : []),
      ],
    };

    const [items, total] = await Promise.all([
      this.prisma.maintenanceRequest.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { building: true, unit: true, serviceCategory: true },
      }),
      this.prisma.maintenanceRequest.count({ where }),
    ]);

    return {
      items: items.map((r) => this.redact(principal, r)),
      total,
      page,
      pageSize: take,
    };
  }

  async findByIdScoped(principal: AuthenticatedPrincipal, id: string) {
    const request = await this.prisma.maintenanceRequest.findFirst({
      where: { id, ...this.visibilityWhere(principal) },
      include: {
        building: true,
        floor: true,
        unit: true,
        serviceCategory: true,
        serviceSubcategory: true,
        statusHistory: { orderBy: { occurredAt: 'asc' } },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    return this.redact(principal, request);
  }

  /** Atomically mints BEL-YYYY-NNNNNN. See RequestNumberSequence in schema.prisma. */
  private async generateRequestNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getUTCFullYear();
    const seq = await tx.requestNumberSequence.upsert({
      where: { year },
      create: { year, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    return `BEL-${year}-${String(seq.lastValue).padStart(6, '0')}`;
  }

  private async resolveUnitContext(tx: Prisma.TransactionClient, unitId: string) {
    const unit = await tx.unit.findFirst({
      where: { id: unitId, deletedAt: null },
      include: { floor: { include: { building: { include: { propertyManager: true } } } } },
    });
    if (!unit || !unit.floor) throw new NotFoundException('Unit not found');
    const building = unit.floor.building;
    return {
      unit,
      floorId: unit.floor.id,
      buildingId: building.id,
      propertyManagerId: building.propertyManagerId,
      organizationId: building.propertyManager.organizationId,
    };
  }

  async create(
    principal: AuthenticatedPrincipal,
    dto: CreateRequestDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const isResident = this.isResidentOnly(principal);
    const residentUserId = isResident ? principal.userId : dto.residentUserId;
    if (!residentUserId) {
      throw new BadRequestException('residentUserId is required when creating on behalf of a resident');
    }

    return this.createRequestRecord({
      organizationId: principal.organizationId as string,
      unitId: dto.unitId,
      residentUserId,
      serviceCategoryId: dto.serviceCategoryId,
      serviceSubcategoryId: dto.serviceSubcategoryId,
      title: dto.title,
      description: dto.description,
      priority: dto.priority,
      source: isResident ? RequestSource.RESIDENT_APP : RequestSource.ADMIN_WEB,
      preferredVisitWindows: dto.preferredVisitWindows,
      accessInstructions: dto.accessInstructions,
      contactPhone: dto.contactPhone,
      contactName: dto.contactName,
      sourceApp,
      actorUserId: principal.userId,
      ipAddress,
    });
  }

  /**
   * The actual write path, shared by the authenticated HTTP create() above and the WhatsApp
   * intake pipeline (which has no AuthenticatedPrincipal — it resolves the resident from the
   * inbound phone number instead). Verifies the resident actually occupies the given unit
   * (never trust a client-supplied unit/org pairing), mints the request number and the
   * initial SUBMITTED status-history row in one transaction, then audits best-effort.
   */
  async createRequestRecord(input: CreateRequestInternalInput) {
    const result = await this.prisma.runInTransaction(async (tx) => {
      const unitCtx = await this.resolveUnitContext(tx, input.unitId);
      if (unitCtx.organizationId !== input.organizationId) {
        // Cross-tenant unit reference — 404, not 403 (don't reveal the unit exists elsewhere).
        throw new NotFoundException('Unit not found');
      }

      const occupancy = await tx.occupancy.findFirst({
        where: { unitId: input.unitId, residentUserId: input.residentUserId, status: 'ACTIVE' },
      });
      if (!occupancy) {
        throw new ForbiddenException('Resident does not have an active occupancy on this unit');
      }

      const category = await tx.serviceCategory.findFirst({
        where: { id: input.serviceCategoryId, deletedAt: null },
      });
      if (!category) throw new NotFoundException('Service category not found');

      const requestNumber = await this.generateRequestNumber(tx);

      const request = await tx.maintenanceRequest.create({
        data: {
          requestNumber,
          organizationId: input.organizationId,
          propertyManagerId: unitCtx.propertyManagerId,
          buildingId: unitCtx.buildingId,
          floorId: unitCtx.floorId,
          unitId: input.unitId,
          residentUserId: input.residentUserId,
          serviceCategoryId: input.serviceCategoryId,
          serviceSubcategoryId: input.serviceSubcategoryId,
          title: input.title,
          description: input.description,
          priority: input.priority ?? RequestPriority.MEDIUM,
          source: input.source,
          status: RequestStatus.SUBMITTED,
          preferredVisitWindows: input.preferredVisitWindows ?? undefined,
          accessInstructions: input.accessInstructions,
          contactPhone: input.contactPhone,
          contactName: input.contactName,
          internalNotes: input.internalNotes,
        },
      });

      await tx.requestStatusHistory.create({
        data: {
          maintenanceRequestId: request.id,
          previousStatus: null,
          newStatus: RequestStatus.SUBMITTED,
          changedByUserId: input.actorUserId ?? input.residentUserId,
          changedByRole: input.actorUserId ? 'CREATOR' : 'RESIDENT',
          sourceApp: input.sourceApp,
          ipAddress: input.ipAddress ?? null,
        },
      });

      // Best-effort: resolving/starting SLA timers must never block a request from being
      // created — a missing/misconfigured policy just means this request isn't SLA-tracked.
      try {
        await this.sla.onRequestCreated(tx, {
          id: request.id,
          organizationId: request.organizationId,
          buildingId: request.buildingId,
          propertyManagerId: request.propertyManagerId,
          serviceCategoryId: request.serviceCategoryId,
          priority: request.priority,
        });
      } catch (error) {
        this.logger.warn(`SLA policy resolution failed for request ${request.id}: ${(error as Error).message}`);
      }

      return request;
    });

    await this.audit.log({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      action: 'request.create',
      entityType: 'maintenance_request',
      entityId: result.id,
      newValue: { requestNumber: result.requestNumber, status: result.status },
      ipAddress: input.ipAddress,
      sourceApp: input.sourceApp,
    });

    return result;
  }

  async update(principal: AuthenticatedPrincipal, id: string, dto: UpdateRequestDto, sourceApp: SourceApp) {
    const existing = await this.prisma.maintenanceRequest.findFirst({
      where: { id, ...this.visibilityWhere(principal) },
    });
    if (!existing) throw new NotFoundException('Request not found');

    const isResident = this.isResidentOnly(principal);
    const patch: Prisma.MaintenanceRequestUpdateInput = {};
    for (const [field, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (isResident && !(RESIDENT_UPDATABLE_FIELDS as readonly string[]).includes(field)) continue;
      (patch as Record<string, unknown>)[field] = value;
    }

    const updated = await this.prisma.maintenanceRequest.update({ where: { id }, data: patch });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'request.update',
      entityType: 'maintenance_request',
      entityId: id,
      previousValue: existing,
      newValue: patch,
      sourceApp,
    });

    return this.redact(principal, updated);
  }

  async updateStatus(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: UpdateStatusDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const existing = await this.prisma.maintenanceRequest.findFirst({
      where: { id, ...this.visibilityWhere(principal) },
    });
    if (!existing) throw new NotFoundException('Request not found');

    const from = existing.status;
    const to = dto.toStatus;
    // Prisma's generated RequestStatus and shared-types' RequestStatus are distinct TS enum
    // declarations with identical string values — safe to bridge with a value-preserving cast.
    const sharedFrom = from as unknown as SharedRequestStatus;
    const sharedTo = to as unknown as SharedRequestStatus;

    if (!isValidRequestTransition(sharedFrom, sharedTo)) {
      throw new BadRequestException(`Cannot transition from ${from} to ${to}`);
    }

    const rule = getManualTransitionRule(sharedFrom, sharedTo);
    if (!rule) {
      throw new BadRequestException(
        `${from} → ${to} is a valid lifecycle transition but isn't driven manually yet — it will be ` +
          'triggered by its owning module (Quotations/Scheduling/Work Orders) once that phase lands.',
      );
    }

    const isOwner = existing.residentUserId === principal.userId;
    const hasPermission = principal.permissions.includes(rule.permission);
    const allowed = hasPermission && (!this.isResidentOnly(principal) || (rule.residentOwnAllowed && isOwner));
    if (!allowed) {
      throw new ForbiddenException(`Missing permission or ownership for ${from} → ${to}`);
    }

    if (rule.requiresReasonField && !dto[rule.requiresReasonField]) {
      throw new BadRequestException(`${rule.requiresReasonField} is required for this transition`);
    }

    const terminalFields: Prisma.MaintenanceRequestUpdateInput = {};
    if (to === RequestStatus.REJECTED) terminalFields.rejectionReason = dto.rejectionReason;
    if (to === RequestStatus.ESCALATED) terminalFields.escalationReason = dto.escalationReason;
    if (to === RequestStatus.CANCELLED) terminalFields.cancellationReason = dto.cancellationReason;
    if (to === RequestStatus.COMPLETED) terminalFields.completedAt = new Date();
    if (to === RequestStatus.CLOSED) terminalFields.closedAt = new Date();

    const updated = await this.prisma.runInTransaction((tx) =>
      this.applyStatusTransition(
        tx,
        id,
        from,
        to,
        {
          userId: principal.userId,
          role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
          sourceApp,
          ipAddress,
          notes: dto.notes,
        },
        terminalFields,
      ),
    );

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'request.status_change',
      entityType: 'maintenance_request',
      entityId: id,
      previousValue: { status: from },
      newValue: { status: to },
      ipAddress,
      sourceApp,
    });

    return this.redact(principal, updated);
  }

  /**
   * Shared status-transition write path: validates against the lifecycle matrix, updates the
   * request, and appends a `RequestStatusHistory` row — all inside the caller's transaction.
   *
   * `updateStatus()` above is one caller (the manual endpoint, matrix + permission checked
   * there). The other callers are domain modules whose own actions drive a request forward —
   * e.g. QuotationsService moving QUOTATION_REQUIRED → QUOTATION_REQUESTED when Ops invites a
   * provider, or AWAITING_APPROVAL → APPROVED when an approver decides. Those modules enforce
   * their own permission/band checks before calling this; this method only re-validates that
   * the transition is legal per the matrix (defense in depth) and performs the write.
   */
  async applyStatusTransition(
    tx: Prisma.TransactionClient,
    requestId: string,
    from: RequestStatus,
    to: RequestStatus,
    actor: {
      // null = system-driven transition with no human actor (e.g. ApprovalPolicy auto-approve).
      userId: string | null;
      role: string;
      sourceApp: SourceApp;
      ipAddress?: string | null;
      notes?: string;
    },
    extraFields: Prisma.MaintenanceRequestUpdateInput = {},
  ) {
    const sharedFrom = from as unknown as SharedRequestStatus;
    const sharedTo = to as unknown as SharedRequestStatus;
    if (!isValidRequestTransition(sharedFrom, sharedTo)) {
      throw new BadRequestException(`Cannot transition from ${from} to ${to}`);
    }

    // Conditional on the row's *current* status, not just its id: every caller reads `from`
    // before entering this transaction, so without this check a stale/overlapping call would
    // silently overwrite whatever happened in between (e.g. a late quotation submission
    // dragging an already-APPROVED request back to AWAITING_APPROVAL). A 0-row result means
    // someone else already moved this request since the caller last read it.
    const result = await tx.maintenanceRequest.updateMany({
      where: { id: requestId, status: from },
      data: { status: to, ...extraFields },
    });
    if (result.count === 0) {
      throw new ConflictException(
        `Request ${requestId} is no longer in status ${from} — it was already moved by another action`,
      );
    }
    const request = await tx.maintenanceRequest.findUniqueOrThrow({ where: { id: requestId } });
    await tx.requestStatusHistory.create({
      data: {
        maintenanceRequestId: requestId,
        previousStatus: from,
        newStatus: to,
        changedByUserId: actor.userId ?? 'SYSTEM',
        changedByRole: actor.role,
        notes: actor.notes,
        sourceApp: actor.sourceApp,
        ipAddress: actor.ipAddress ?? null,
      },
    });

    // Both are cross-cutting side effects of a status change, not the status change itself —
    // best-effort so neither can ever block or roll back the transition they're reacting to.
    try {
      await this.sla.onStatusTransition(tx, requestId, from, to, actor.userId);
    } catch (error) {
      this.logger.warn(`SLA timer update failed for request ${requestId} (${from} -> ${to}): ${(error as Error).message}`);
    }
    try {
      await this.notifications.notifyInTx(tx, {
        userId: request.residentUserId,
        eventType: 'REQUEST_STATUS_CHANGED',
        placeholders: { requestNumber: request.requestNumber, status: to },
        relatedEntityType: 'maintenance_request',
        relatedEntityId: requestId,
      });
    } catch (error) {
      this.logger.warn(`Status-change notification failed for request ${requestId}: ${(error as Error).message}`);
    }

    return request;
  }
}
