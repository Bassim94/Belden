import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, RequestStatus, SourceApp } from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestsService } from '../requests/requests.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { ProposeAppointmentDto } from './dto/propose-appointment.dto';
import type { CancelAppointmentDto } from './dto/cancel-appointment.dto';

/**
 * Appointment statuses that still represent a live, not-yet-fully-confirmed proposal —
 * reschedule/cancel only operate on these. Once CONFIRMED the request has already moved to
 * VISIT_SCHEDULED (request-status matrix has no way back to VISIT_PROPOSED), so changing a
 * confirmed slot is cancel-then-repropose territory, not covered by this MVP.
 */
const LIVE_PROPOSAL_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.PROPOSED,
  AppointmentStatus.RESIDENT_CONFIRMED,
  AppointmentStatus.PM_CONFIRMED,
];

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly requestsService: RequestsService,
    private readonly workOrdersService: WorkOrdersService,
  ) {}

  private isResidentOnly(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.length > 0 && principal.roles.every((r) => r.roleKey === SystemRoleKey.RESIDENT);
  }

  private async loadAppointment(principal: AuthenticatedPrincipal, appointmentId: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment) throw new NotFoundException('Appointment not found');
    // Visibility is enforced via the parent request — throws NotFoundException if out of scope.
    await this.requestsService.findByIdScoped(principal, appointment.maintenanceRequestId);
    return appointment;
  }

  async proposeAppointment(
    principal: AuthenticatedPrincipal,
    requestId: string,
    dto: ProposeAppointmentDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const request = await this.requestsService.findByIdScoped(principal, requestId);
    if (request.status !== RequestStatus.PROVIDER_ASSIGNED && request.status !== RequestStatus.VISIT_PROPOSED) {
      throw new BadRequestException(
        `Cannot propose a visit while the request is ${request.status} — it must be PROVIDER_ASSIGNED or VISIT_PROPOSED`,
      );
    }
    if (new Date(dto.proposedStart) >= new Date(dto.proposedEnd)) {
      throw new BadRequestException('proposedEnd must be after proposedStart');
    }

    const approvedQuotation = await this.prisma.quotation.findFirst({
      where: { maintenanceRequestId: requestId, status: 'APPROVED' },
    });

    const appointment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          maintenanceRequestId: requestId,
          quotationId: approvedQuotation?.id,
          proposedByUserId: principal.userId,
          proposedStart: new Date(dto.proposedStart),
          proposedEnd: new Date(dto.proposedEnd),
        },
      });

      await tx.appointmentHistory.create({
        data: {
          appointmentId: created.id,
          previousStatus: null,
          newStatus: AppointmentStatus.PROPOSED,
          changedByUserId: principal.userId,
        },
      });

      if (request.status === RequestStatus.PROVIDER_ASSIGNED) {
        await this.requestsService.applyStatusTransition(
          tx,
          requestId,
          RequestStatus.PROVIDER_ASSIGNED,
          RequestStatus.VISIT_PROPOSED,
          {
            userId: principal.userId,
            role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
            sourceApp,
            ipAddress,
            notes: `Visit proposed for ${dto.proposedStart}–${dto.proposedEnd}`,
          },
        );
      }

      return created;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'appointment.propose',
      entityType: 'appointment',
      entityId: appointment.id,
      newValue: { requestId, proposedStart: dto.proposedStart, proposedEnd: dto.proposedEnd },
      ipAddress,
      sourceApp,
    });

    return appointment;
  }

  /** Tomorrow at 10:00 UTC, a 1-hour window — a simple, deterministic default slot for
   *  auto-dispatch. The resident can reschedule via the normal endpoint if it doesn't suit them. */
  private nextDefaultSlot(): { proposedStart: Date; proposedEnd: Date } {
    const proposedStart = new Date();
    proposedStart.setUTCDate(proposedStart.getUTCDate() + 1);
    proposedStart.setUTCHours(10, 0, 0, 0);
    const proposedEnd = new Date(proposedStart.getTime() + 60 * 60 * 1000);
    return { proposedStart, proposedEnd };
  }

  /**
   * Auto-dispatch's scheduling half: proposes a visit slot on the provider's behalf and
   * immediately auto-confirms the PM/ops side of the two-sided handshake, within one
   * transaction — exactly the same two recorded steps (PROPOSED, then PM_CONFIRMED) a human
   * ops agent would leave, just automatic. The resident's own confirmation, via the normal
   * confirmAppointment endpoint, is the only step left for a person — it's their calendar to
   * agree to, not ours to assume.
   */
  async autoProposeAndPmConfirm(requestId: string): Promise<{ appointmentId: string } | null> {
    const { proposedStart, proposedEnd } = this.nextDefaultSlot();

    const result = await this.prisma.$transaction(async (tx) => {
      const request = await tx.maintenanceRequest.findUniqueOrThrow({ where: { id: requestId } });
      if (request.status !== RequestStatus.PROVIDER_ASSIGNED) return null;

      const approvedQuotation = await tx.quotation.findFirst({
        where: { maintenanceRequestId: requestId, status: 'APPROVED' },
      });

      const created = await tx.appointment.create({
        data: {
          maintenanceRequestId: requestId,
          quotationId: approvedQuotation?.id,
          proposedByUserId: 'SYSTEM',
          proposedStart,
          proposedEnd,
        },
      });

      await tx.appointmentHistory.create({
        data: {
          appointmentId: created.id,
          previousStatus: null,
          newStatus: AppointmentStatus.PROPOSED,
          changedByUserId: 'SYSTEM',
        },
      });

      await this.requestsService.applyStatusTransition(
        tx,
        requestId,
        RequestStatus.PROVIDER_ASSIGNED,
        RequestStatus.VISIT_PROPOSED,
        {
          userId: null,
          role: 'SYSTEM',
          sourceApp: SourceApp.WHATSAPP,
          notes: `Auto-dispatch: visit proposed for ${proposedStart.toISOString()}–${proposedEnd.toISOString()}`,
        },
      );

      await tx.appointment.update({
        where: { id: created.id },
        data: { status: AppointmentStatus.PM_CONFIRMED },
      });

      await tx.appointmentHistory.create({
        data: {
          appointmentId: created.id,
          previousStatus: AppointmentStatus.PROPOSED,
          newStatus: AppointmentStatus.PM_CONFIRMED,
          changedByUserId: 'SYSTEM',
          reason: 'Auto-dispatch: pre-agreed standard job, no manual ops review needed',
        },
      });

      return { appointmentId: created.id, organizationId: request.organizationId };
    });

    if (!result) return null;

    await this.audit.log({
      userId: null,
      organizationId: result.organizationId,
      action: 'appointment.auto_propose_pm_confirm',
      entityType: 'appointment',
      entityId: result.appointmentId,
      newValue: { requestId, proposedStart, proposedEnd },
      ipAddress: null,
      sourceApp: SourceApp.WHATSAPP,
    });

    return { appointmentId: result.appointmentId };
  }

  /**
   * Two-sided handshake: a resident and a PM/ops principal each confirm independently. The
   * first confirmation records which side confirmed (RESIDENT_CONFIRMED/PM_CONFIRMED); the
   * second, from the *other* side, flips it to CONFIRMED and advances the request. The same
   * side confirming twice is a no-op error, not a silent double-count.
   */
  async confirmAppointment(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const appointment = await this.loadAppointment(principal, appointmentId);
    if (!LIVE_PROPOSAL_STATUSES.includes(appointment.status)) {
      throw new BadRequestException(`Cannot confirm an appointment that is ${appointment.status}`);
    }

    const confirmingSide: 'RESIDENT' | 'PM' = this.isResidentOnly(principal) ? 'RESIDENT' : 'PM';
    let nextStatus: AppointmentStatus;
    if (appointment.status === AppointmentStatus.PROPOSED) {
      nextStatus = confirmingSide === 'RESIDENT' ? AppointmentStatus.RESIDENT_CONFIRMED : AppointmentStatus.PM_CONFIRMED;
    } else if (appointment.status === AppointmentStatus.RESIDENT_CONFIRMED && confirmingSide === 'PM') {
      nextStatus = AppointmentStatus.CONFIRMED;
    } else if (appointment.status === AppointmentStatus.PM_CONFIRMED && confirmingSide === 'RESIDENT') {
      nextStatus = AppointmentStatus.CONFIRMED;
    } else {
      throw new ForbiddenException('This appointment is already waiting on the other party to confirm');
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.appointment.updateMany({
        where: { id: appointmentId, status: appointment.status },
        data: {
          status: nextStatus,
          confirmedAt: nextStatus === AppointmentStatus.CONFIRMED ? new Date() : undefined,
        },
      });
      if (result.count === 0) {
        throw new BadRequestException('This appointment was already updated by another action');
      }

      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          previousStatus: appointment.status,
          newStatus: nextStatus,
          changedByUserId: principal.userId,
        },
      });

      if (nextStatus === AppointmentStatus.CONFIRMED) {
        await this.requestsService.applyStatusTransition(
          tx,
          appointment.maintenanceRequestId,
          RequestStatus.VISIT_PROPOSED,
          RequestStatus.VISIT_SCHEDULED,
          { userId: principal.userId, role: principal.roles[0]?.roleKey ?? 'UNKNOWN', sourceApp, ipAddress },
        );

        // Auto-dispatch's last step: if this work order was auto-dispatched and still has no
        // technician, assign one now — no ops click needed. A no-op for every ordinary,
        // manually-dispatched work order.
        await this.workOrdersService.autoAssignTechnicianIfEligible(
          tx,
          appointment.maintenanceRequestId,
          { proposedStart: appointment.proposedStart, proposedEnd: appointment.proposedEnd },
          { userId: null, role: 'SYSTEM', sourceApp, ipAddress },
        );
      }
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'appointment.confirm',
      entityType: 'appointment',
      entityId: appointmentId,
      newValue: { status: nextStatus },
      ipAddress,
      sourceApp,
    });

    return this.prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  }

  async rescheduleAppointment(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: ProposeAppointmentDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const appointment = await this.loadAppointment(principal, appointmentId);
    if (!LIVE_PROPOSAL_STATUSES.includes(appointment.status)) {
      throw new BadRequestException(
        `Cannot reschedule an appointment that is ${appointment.status} — cancel it and propose a new one instead`,
      );
    }
    if (new Date(dto.proposedStart) >= new Date(dto.proposedEnd)) {
      throw new BadRequestException('proposedEnd must be after proposedStart');
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.appointment.updateMany({
        where: { id: appointmentId, status: appointment.status },
        data: {
          proposedStart: new Date(dto.proposedStart),
          proposedEnd: new Date(dto.proposedEnd),
          // Reschedule resets the handshake — both sides must re-confirm the new slot.
          status: AppointmentStatus.PROPOSED,
        },
      });
      if (result.count === 0) {
        throw new BadRequestException('This appointment was already updated by another action');
      }

      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          previousStatus: appointment.status,
          newStatus: 'RESCHEDULED',
          changedByUserId: principal.userId,
          reason: `New slot: ${dto.proposedStart}–${dto.proposedEnd}`,
        },
      });
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'appointment.reschedule',
      entityType: 'appointment',
      entityId: appointmentId,
      newValue: { proposedStart: dto.proposedStart, proposedEnd: dto.proposedEnd },
      ipAddress,
      sourceApp,
    });

    return this.prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  }

  async cancelAppointment(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: CancelAppointmentDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const appointment = await this.loadAppointment(principal, appointmentId);
    if (!LIVE_PROPOSAL_STATUSES.includes(appointment.status)) {
      throw new BadRequestException(`Cannot cancel an appointment that is ${appointment.status}`);
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.appointment.updateMany({
        where: { id: appointmentId, status: appointment.status },
        data: { status: AppointmentStatus.CANCELLED },
      });
      if (result.count === 0) {
        throw new BadRequestException('This appointment was already updated by another action');
      }

      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          previousStatus: appointment.status,
          newStatus: AppointmentStatus.CANCELLED,
          changedByUserId: principal.userId,
          reason: dto.reason,
        },
      });
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'appointment.cancel',
      entityType: 'appointment',
      entityId: appointmentId,
      newValue: { reason: dto.reason },
      ipAddress,
      sourceApp,
    });

    return this.prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  }
}
