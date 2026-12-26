import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AppointmentStatus,
  AttachmentKind,
  AttachmentOwnerType,
  AttachmentStage,
  Prisma,
  RequestStatus,
  ReworkStatus,
  SourceApp,
  WorkOrderStatus,
} from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestsService } from '../requests/requests.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { AssignTechnicianDto } from './dto/assign-technician.dto';
import type { ChangeWorkOrderStatusDto } from './dto/change-work-order-status.dto';
import type { AddMaterialDto } from './dto/add-material.dto';
import type { RequestReworkDto } from './dto/request-rework.dto';
import type { RateWorkOrderDto } from './dto/rate-work-order.dto';

interface Actor {
  userId: string | null;
  role: string;
  sourceApp: SourceApp;
  ipAddress?: string | null;
}

/** Valid `from` statuses for each forward-progress `toStatus` the generic endpoint accepts. */
const FROM_STATUSES_FOR: Partial<Record<WorkOrderStatus, WorkOrderStatus[]>> = {
  [WorkOrderStatus.TECHNICIAN_DISPATCHED]: [WorkOrderStatus.TECHNICIAN_ASSIGNED],
  [WorkOrderStatus.CHECKED_IN]: [WorkOrderStatus.TECHNICIAN_DISPATCHED],
  [WorkOrderStatus.IN_PROGRESS]: [WorkOrderStatus.CHECKED_IN, WorkOrderStatus.PENDING_MATERIAL],
  [WorkOrderStatus.PENDING_MATERIAL]: [WorkOrderStatus.IN_PROGRESS],
  [WorkOrderStatus.COMPLETED]: [WorkOrderStatus.IN_PROGRESS],
  // Resuming after a resident-requested rework.
  [WorkOrderStatus.TECHNICIAN_ASSIGNED]: [WorkOrderStatus.REWORK_REQUIRED],
};

/** The MaintenanceRequest status this WorkOrder status corresponds to, where one exists —
 * CHECKED_IN has no request-level mirror (request stays TECHNICIAN_DISPATCHED through it). */
const REQUEST_STATUS_FOR: Partial<Record<WorkOrderStatus, RequestStatus>> = {
  [WorkOrderStatus.TECHNICIAN_DISPATCHED]: RequestStatus.TECHNICIAN_DISPATCHED,
  [WorkOrderStatus.IN_PROGRESS]: RequestStatus.WORK_IN_PROGRESS,
  [WorkOrderStatus.PENDING_MATERIAL]: RequestStatus.PENDING_MATERIAL,
};

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly requestsService: RequestsService,
  ) {}

  private providerScopeIds(principal: AuthenticatedPrincipal): string[] {
    return principal.roles
      .filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId)
      .map((r) => r.scopeId as string);
  }

  private isResidentOnly(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.length > 0 && principal.roles.every((r) => r.roleKey === SystemRoleKey.RESIDENT);
  }

  private isTechnicianOnly(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.length > 0 && principal.roles.every((r) => r.roleKey === SystemRoleKey.TECHNICIAN);
  }

  private visibilityWhere(principal: AuthenticatedPrincipal): Prisma.WorkOrderWhereInput {
    if (!principal.organizationId) return { id: '00000000-0000-0000-0000-000000000000' };

    if (this.isTechnicianOnly(principal)) {
      return { technician: { userId: principal.userId } };
    }
    if (this.isResidentOnly(principal)) {
      return { request: { residentUserId: principal.userId } };
    }
    const scopeIds = this.providerScopeIds(principal);
    if (scopeIds.length > 0) {
      return { serviceProviderId: { in: scopeIds } };
    }
    return { request: { organizationId: principal.organizationId } };
  }

  private async loadVisible(principal: AuthenticatedPrincipal, workOrderId: string) {
    const workOrder = await this.prisma.workOrder.findFirst({
      where: { id: workOrderId, ...this.visibilityWhere(principal) },
      include: {
        materials: true,
        technician: { include: { user: { select: { fullName: true, email: true } } } },
        serviceProvider: { select: { legalName: true } },
        request: { select: { id: true, requestNumber: true, title: true, status: true, residentUserId: true } },
      },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    return workOrder;
  }

  async findOne(principal: AuthenticatedPrincipal, workOrderId: string) {
    return this.loadVisible(principal, workOrderId);
  }

  async list(
    principal: AuthenticatedPrincipal,
    filters: { status?: WorkOrderStatus; serviceProviderId?: string },
  ) {
    const where: Prisma.WorkOrderWhereInput = {
      AND: [
        this.visibilityWhere(principal),
        ...(filters.status ? [{ status: filters.status }] : []),
        ...(filters.serviceProviderId ? [{ serviceProviderId: filters.serviceProviderId }] : []),
      ],
    };
    return this.prisma.workOrder.findMany({
      where,
      include: {
        technician: { include: { user: { select: { fullName: true } } } },
        serviceProvider: { select: { legalName: true } },
        request: { select: { requestNumber: true, title: true, priority: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Called by QuotationsService once a quotation is approved — one work order per request,
   * created automatically and linked to the exact approved quotation version (brief's Phase 5
   * acceptance criterion). Runs inside the same transaction as the approval itself.
   */
  async createForApprovedQuotation(
    tx: Prisma.TransactionClient,
    quotation: { id: string; serviceProviderId: string },
    request: { id: string; requestNumber: string },
    actor: Actor,
    autoDispatched = false,
  ) {
    const workOrder = await tx.workOrder.create({
      data: {
        workOrderNumber: `${request.requestNumber}-WO`,
        maintenanceRequestId: request.id,
        quotationId: quotation.id,
        serviceProviderId: quotation.serviceProviderId,
        autoDispatched,
      },
    });

    await this.requestsService.applyStatusTransition(
      tx,
      request.id,
      RequestStatus.APPROVED,
      RequestStatus.PROVIDER_ASSIGNED,
      actor,
    );

    return workOrder;
  }

  async assignTechnician(
    principal: AuthenticatedPrincipal,
    workOrderId: string,
    dto: AssignTechnicianDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const workOrder = await this.loadVisible(principal, workOrderId);
    if (workOrder.request.status !== RequestStatus.VISIT_SCHEDULED) {
      throw new BadRequestException(
        `Cannot assign a technician while the request is ${workOrder.request.status} — it must be VISIT_SCHEDULED`,
      );
    }

    const technician = await this.prisma.technician.findFirst({
      where: { id: dto.technicianId, serviceProviderId: workOrder.serviceProviderId, status: 'ACTIVE', deletedAt: null },
    });
    if (!technician) {
      throw new BadRequestException('Technician not found, inactive, or does not belong to this service provider');
    }

    // Conflict check (brief's Phase 5 acceptance criterion): this technician must not already be
    // booked on another job whose CONFIRMED appointment window overlaps this request's own.
    const myAppointment = await this.prisma.appointment.findFirst({
      where: { maintenanceRequestId: workOrder.maintenanceRequestId, status: AppointmentStatus.CONFIRMED },
    });
    if (myAppointment) {
      const conflict = await this.prisma.workOrder.findFirst({
        where: {
          id: { not: workOrderId },
          technicianId: technician.id,
          request: {
            appointments: {
              some: {
                status: AppointmentStatus.CONFIRMED,
                proposedStart: { lt: myAppointment.proposedEnd },
                proposedEnd: { gt: myAppointment.proposedStart },
              },
            },
          },
        },
      });
      if (conflict) {
        throw new ConflictException(
          'This technician already has a confirmed appointment that overlaps this visit window',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await this.assignTechnicianWrite(tx, workOrderId, workOrder.maintenanceRequestId, technician.id, {
        userId: principal.userId,
        role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
        sourceApp,
        ipAddress,
      });
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'work_order.assign_technician',
      entityType: 'work_order',
      entityId: workOrderId,
      newValue: { technicianId: technician.id },
      ipAddress,
      sourceApp,
    });

    return this.loadVisible(principal, workOrderId);
  }

  /** Shared write path for assigning a technician — used by the manual endpoint above and by
   *  the auto-dispatch path below, so both go through the exact same status writes. */
  private async assignTechnicianWrite(
    tx: Prisma.TransactionClient,
    workOrderId: string,
    maintenanceRequestId: string,
    technicianId: string,
    actor: Actor,
  ) {
    const result = await tx.workOrder.updateMany({
      where: { id: workOrderId, status: { in: [WorkOrderStatus.CREATED, WorkOrderStatus.SCHEDULED] } },
      data: { technicianId, status: WorkOrderStatus.TECHNICIAN_ASSIGNED },
    });
    if (result.count === 0) {
      throw new ConflictException('This work order was already updated by another action');
    }

    await this.requestsService.applyStatusTransition(
      tx,
      maintenanceRequestId,
      RequestStatus.VISIT_SCHEDULED,
      RequestStatus.TECHNICIAN_ASSIGNED,
      actor,
    );
  }

  /** Among a provider's ACTIVE technicians, the one with the fewest open (non-terminal) work
   *  orders, excluding any whose own CONFIRMED appointment overlaps this visit's window. */
  private async pickLeastBusyTechnician(
    tx: Prisma.TransactionClient,
    serviceProviderId: string,
    confirmedWindow: { proposedStart: Date; proposedEnd: Date },
  ) {
    const technicians = await tx.technician.findMany({
      where: { serviceProviderId, status: 'ACTIVE', deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });

    let best: (typeof technicians)[number] | null = null;
    let bestOpenCount = Infinity;
    for (const technician of technicians) {
      const conflict = await tx.workOrder.findFirst({
        where: {
          technicianId: technician.id,
          request: {
            appointments: {
              some: {
                status: AppointmentStatus.CONFIRMED,
                proposedStart: { lt: confirmedWindow.proposedEnd },
                proposedEnd: { gt: confirmedWindow.proposedStart },
              },
            },
          },
        },
      });
      if (conflict) continue;

      const openCount = await tx.workOrder.count({
        where: {
          technicianId: technician.id,
          status: { notIn: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED] },
        },
      });
      if (openCount < bestOpenCount) {
        best = technician;
        bestOpenCount = openCount;
      }
    }
    return best;
  }

  /**
   * Auto-dispatch's final step: once the resident confirms a visit time (the one thing we can't
   * do on their behalf), assign a technician immediately with no ops click — but only for work
   * orders that came from the auto-dispatch path and don't already have one. Called from inside
   * AppointmentsService.confirmAppointment's own transaction, right after the appointment flips
   * to CONFIRMED. Silently does nothing if no ACTIVE technician is available or all conflict —
   * ops can still assign one manually, exactly as the request-status matrix already allows.
   */
  async autoAssignTechnicianIfEligible(
    tx: Prisma.TransactionClient,
    maintenanceRequestId: string,
    confirmedWindow: { proposedStart: Date; proposedEnd: Date },
    actor: Actor,
  ): Promise<void> {
    const workOrder = await tx.workOrder.findUnique({ where: { maintenanceRequestId } });
    if (!workOrder || !workOrder.autoDispatched || workOrder.technicianId) return;

    const technician = await this.pickLeastBusyTechnician(tx, workOrder.serviceProviderId, confirmedWindow);
    if (!technician) return;

    await this.assignTechnicianWrite(tx, workOrder.id, maintenanceRequestId, technician.id, actor);
  }

  async changeStatus(
    principal: AuthenticatedPrincipal,
    workOrderId: string,
    dto: ChangeWorkOrderStatusDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const workOrder = await this.loadVisible(principal, workOrderId);
    const allowedFrom = FROM_STATUSES_FOR[dto.toStatus] ?? [];
    if (!allowedFrom.includes(workOrder.status)) {
      throw new BadRequestException(`Cannot move a ${workOrder.status} work order to ${dto.toStatus}`);
    }

    if (dto.toStatus === WorkOrderStatus.COMPLETED) {
      if (!dto.diagnosis) {
        throw new BadRequestException('diagnosis is required to mark a work order Completed');
      }
      const afterPhotoCount = await this.prisma.attachment.count({
        where: {
          ownerType: AttachmentOwnerType.WORK_ORDER,
          ownerId: workOrderId,
          kind: AttachmentKind.IMAGE,
          stage: AttachmentStage.AFTER,
          deletedAt: null,
        },
      });
      if (afterPhotoCount < 1) {
        throw new BadRequestException('At least one after-photo is required to mark a work order Completed');
      }
    }

    const actor = { userId: principal.userId, role: principal.roles[0]?.roleKey ?? 'UNKNOWN', sourceApp, ipAddress };

    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.WorkOrderUpdateInput = { status: dto.toStatus };
      if (dto.toStatus === WorkOrderStatus.CHECKED_IN) data.checkedInAt = new Date();
      if (dto.toStatus === WorkOrderStatus.IN_PROGRESS && workOrder.status !== WorkOrderStatus.PENDING_MATERIAL) {
        data.workStartedAt = new Date();
      }
      if (dto.toStatus === WorkOrderStatus.COMPLETED) {
        data.diagnosis = dto.diagnosis;
        data.workPerformed = dto.workPerformed;
        data.workCompletedAt = new Date();
        if (workOrder.reworkStatus === ReworkStatus.IN_PROGRESS) data.reworkStatus = ReworkStatus.RESOLVED;
      }
      if (dto.toStatus === WorkOrderStatus.TECHNICIAN_ASSIGNED) {
        data.reworkStatus = ReworkStatus.IN_PROGRESS;
      }

      const result = await tx.workOrder.updateMany({
        where: { id: workOrderId, status: workOrder.status },
        data,
      });
      if (result.count === 0) {
        throw new ConflictException('This work order was already updated by another action');
      }

      const requestTarget = REQUEST_STATUS_FOR[dto.toStatus];
      if (requestTarget) {
        await this.requestsService.applyStatusTransition(
          tx,
          workOrder.maintenanceRequestId,
          workOrder.request.status,
          requestTarget,
          actor,
        );
      }
      if (dto.toStatus === WorkOrderStatus.COMPLETED) {
        // Two-hop: work finishing and the request becoming visible-to-resident are the same
        // moment from the technician's action, but each is its own row in request status history.
        await this.requestsService.applyStatusTransition(
          tx,
          workOrder.maintenanceRequestId,
          RequestStatus.WORK_IN_PROGRESS,
          RequestStatus.COMPLETED,
          actor,
        );
        await this.requestsService.applyStatusTransition(
          tx,
          workOrder.maintenanceRequestId,
          RequestStatus.COMPLETED,
          RequestStatus.PENDING_CUSTOMER_CONFIRMATION,
          actor,
        );
      }
      if (dto.toStatus === WorkOrderStatus.TECHNICIAN_ASSIGNED) {
        await this.requestsService.applyStatusTransition(
          tx,
          workOrder.maintenanceRequestId,
          RequestStatus.REWORK_REQUIRED,
          RequestStatus.TECHNICIAN_ASSIGNED,
          actor,
        );
      }
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'work_order.change_status',
      entityType: 'work_order',
      entityId: workOrderId,
      newValue: { toStatus: dto.toStatus },
      ipAddress,
      sourceApp,
    });

    return this.loadVisible(principal, workOrderId);
  }

  async addMaterial(principal: AuthenticatedPrincipal, workOrderId: string, dto: AddMaterialDto) {
    await this.loadVisible(principal, workOrderId);
    return this.prisma.workOrderMaterial.create({
      data: {
        workOrderId,
        name: dto.name,
        quantity: dto.quantity,
        unit: dto.unit,
        unitCost: dto.unitCost,
      },
    });
  }

  async confirmCompletion(
    principal: AuthenticatedPrincipal,
    workOrderId: string,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const workOrder = await this.loadVisible(principal, workOrderId);
    if (!this.isResidentOnly(principal) && workOrder.request.residentUserId !== principal.userId) {
      throw new ForbiddenException('Only the resident who owns this request may confirm completion');
    }
    if (workOrder.status !== WorkOrderStatus.COMPLETED) {
      throw new BadRequestException(`Cannot confirm a work order that is ${workOrder.status}`);
    }

    const actor = { userId: principal.userId, role: principal.roles[0]?.roleKey ?? 'UNKNOWN', sourceApp, ipAddress };
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.workOrder.updateMany({
        where: { id: workOrderId, status: WorkOrderStatus.COMPLETED },
        data: { status: WorkOrderStatus.CLOSED, residentConfirmedAt: new Date() },
      });
      if (result.count === 0) {
        throw new ConflictException('This work order was already updated by another action');
      }
      await this.requestsService.applyStatusTransition(
        tx,
        workOrder.maintenanceRequestId,
        RequestStatus.PENDING_CUSTOMER_CONFIRMATION,
        RequestStatus.CLOSED,
        actor,
      );
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'work_order.confirm_completion',
      entityType: 'work_order',
      entityId: workOrderId,
      ipAddress,
      sourceApp,
    });

    return this.loadVisible(principal, workOrderId);
  }

  async requestRework(
    principal: AuthenticatedPrincipal,
    workOrderId: string,
    dto: RequestReworkDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const workOrder = await this.loadVisible(principal, workOrderId);
    if (!this.isResidentOnly(principal) && workOrder.request.residentUserId !== principal.userId) {
      throw new ForbiddenException('Only the resident who owns this request may request rework');
    }
    if (workOrder.status !== WorkOrderStatus.COMPLETED) {
      throw new BadRequestException(`Cannot request rework on a work order that is ${workOrder.status}`);
    }

    const actor = {
      userId: principal.userId,
      role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
      sourceApp,
      ipAddress,
      notes: `Rework requested: ${dto.reason}`,
    };
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.workOrder.updateMany({
        where: { id: workOrderId, status: WorkOrderStatus.COMPLETED },
        data: {
          status: WorkOrderStatus.REWORK_REQUIRED,
          reworkStatus: ReworkStatus.REQUESTED,
          reworkReason: dto.reason,
        },
      });
      if (result.count === 0) {
        throw new ConflictException('This work order was already updated by another action');
      }
      await this.requestsService.applyStatusTransition(
        tx,
        workOrder.maintenanceRequestId,
        RequestStatus.PENDING_CUSTOMER_CONFIRMATION,
        RequestStatus.REWORK_REQUIRED,
        actor,
      );
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'work_order.request_rework',
      entityType: 'work_order',
      entityId: workOrderId,
      newValue: { reason: dto.reason },
      ipAddress,
      sourceApp,
    });

    return this.loadVisible(principal, workOrderId);
  }

  async rate(principal: AuthenticatedPrincipal, workOrderId: string, dto: RateWorkOrderDto) {
    const workOrder = await this.loadVisible(principal, workOrderId);
    if (!this.isResidentOnly(principal) && workOrder.request.residentUserId !== principal.userId) {
      throw new ForbiddenException('Only the resident who owns this request may rate it');
    }
    if (workOrder.status !== WorkOrderStatus.CLOSED) {
      throw new BadRequestException('Can only rate a closed work order');
    }

    const rating = await this.prisma.$transaction(async (tx) => {
      const created = await tx.rating.create({
        data: {
          workOrderId,
          ratedByUserId: principal.userId,
          serviceProviderId: workOrder.serviceProviderId,
          score: dto.score,
          comment: dto.comment,
        },
      });

      const agg = await tx.rating.aggregate({
        where: { serviceProviderId: workOrder.serviceProviderId },
        _avg: { score: true },
      });
      await tx.serviceProvider.update({
        where: { id: workOrder.serviceProviderId },
        data: { averageRating: agg._avg.score ?? dto.score },
      });

      return created;
    });

    return rating;
  }
}
