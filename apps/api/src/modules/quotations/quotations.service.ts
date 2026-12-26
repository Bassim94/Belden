import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  QuotationApprovalStatus,
  QuotationRequestStatus,
  QuotationStatus,
  RequestStatus,
  SourceApp,
} from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestsService } from '../requests/requests.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { InviteProvidersDto } from './dto/invite-providers.dto';
import type { RespondQuotationRequestDto } from './dto/respond-quotation-request.dto';
import type { SubmitQuotationDto } from './dto/submit-quotation.dto';
import type { RequestRevisionDto } from './dto/request-revision.dto';
import type { ApproveQuotationDto } from './dto/approve-quotation.dto';
import type { RejectQuotationDto } from './dto/reject-quotation.dto';

const UNCONDITIONAL_APPROVER_ROLES: string[] = [SystemRoleKey.BELDEN_SUPER_ADMIN, SystemRoleKey.BELDEN_ADMIN];

// Quotation statuses that still represent "in play" for a request — superseded once one
// quotation on the request is approved or the request itself is rejected.
const NON_TERMINAL_QUOTATION_STATUSES: QuotationStatus[] = [
  QuotationStatus.DRAFT,
  QuotationStatus.SUBMITTED,
  QuotationStatus.UNDER_REVIEW,
  QuotationStatus.REVISION_REQUESTED,
  QuotationStatus.REVISED,
];

@Injectable()
export class QuotationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly requestsService: RequestsService,
    private readonly workOrdersService: WorkOrdersService,
  ) {}

  private providerScopeIds(principal: AuthenticatedPrincipal): string[] {
    return principal.roles
      .filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId)
      .map((r) => r.scopeId as string);
  }

  private isUnconditionalApprover(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.some((r) => UNCONDITIONAL_APPROVER_ROLES.includes(r.roleKey));
  }

  /** Computes subtotal/vatAmount/totalAmount server-side — the client's numbers are never trusted. */
  private computeTotals(dto: SubmitQuotationDto) {
    const labourCost = dto.labourCost;
    const materialCost = dto.materialCost;
    const transportationCost = dto.transportationCost ?? 0;
    const additionalCost = dto.additionalCost ?? 0;
    const discount = dto.discount ?? 0;
    const vatPercentage = dto.vatPercentage ?? 15;

    const subtotal = Math.max(0, labourCost + materialCost + transportationCost + additionalCost - discount);
    const vatAmount = Math.round((subtotal * vatPercentage) / 100);
    const totalAmount = subtotal + vatAmount;

    return { transportationCost, additionalCost, discount, vatPercentage, subtotal, vatAmount, totalAmount };
  }

  /**
   * Finds the ApprovalPolicy band covering `amount` for this organization. Contract-specific
   * policies aren't wired yet (Contracts land in Phase 6), so only org-wide (contractId: null)
   * bands are considered. Seed guarantees a catch-all band (maxAmount: null) at the top.
   */
  private async resolvePolicy(
    tx: Prisma.TransactionClient,
    organizationId: string,
    amount: number,
  ) {
    return tx.approvalPolicy.findFirst({
      where: {
        organizationId,
        contractId: null,
        AND: [
          { OR: [{ minAmount: null }, { minAmount: { lte: amount } }] },
          { OR: [{ maxAmount: null }, { maxAmount: { gte: amount } }] },
        ],
      },
      orderBy: { minAmount: 'asc' },
    });
  }

  private async loadVisibleRequest(principal: AuthenticatedPrincipal, requestId: string) {
    const request = await this.requestsService.findByIdScoped(principal, requestId);
    return request;
  }

  /** Providers eligible to be invited: approved, org-scoped, covering the request's service category. */
  async eligibleProviders(principal: AuthenticatedPrincipal, requestId: string) {
    const request = await this.loadVisibleRequest(principal, requestId);
    return this.prisma.serviceProvider.findMany({
      where: {
        organizationId: principal.organizationId as string,
        status: 'APPROVED',
        deletedAt: null,
        categories: { some: { serviceCategoryId: request.serviceCategoryId } },
      },
      orderBy: { legalName: 'asc' },
    });
  }

  async inviteProviders(
    principal: AuthenticatedPrincipal,
    requestId: string,
    dto: InviteProvidersDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const request = await this.loadVisibleRequest(principal, requestId);
    if (
      request.status !== RequestStatus.QUOTATION_REQUIRED &&
      request.status !== RequestStatus.QUOTATION_REQUESTED
    ) {
      throw new BadRequestException(
        `Cannot invite providers while request is ${request.status} — it must be QUOTATION_REQUIRED or QUOTATION_REQUESTED`,
      );
    }

    // Same eligibility the admin-web picker is built from (APPROVED status + covers this
    // request's service category) — enforced here too, since this endpoint is reachable
    // directly and wasn't actually checking either before.
    const providers = await this.prisma.serviceProvider.findMany({
      where: {
        id: { in: dto.serviceProviderIds },
        organizationId: principal.organizationId as string,
        status: 'APPROVED',
        deletedAt: null,
        categories: { some: { serviceCategoryId: request.serviceCategoryId } },
      },
    });
    if (providers.length !== dto.serviceProviderIds.length) {
      throw new BadRequestException(
        'One or more service providers were not found, not approved, or do not cover this service category',
      );
    }

    const alreadyInvited = await this.prisma.quotationRequest.findFirst({
      where: { maintenanceRequestId: requestId, serviceProviderId: { in: dto.serviceProviderIds } },
    });
    if (alreadyInvited) {
      throw new BadRequestException('One or more of these providers have already been invited to this request');
    }

    const quotationRequests = await this.prisma.runInTransaction(async (tx) => {
      const created = await Promise.all(
        dto.serviceProviderIds.map((serviceProviderId) =>
          tx.quotationRequest.create({
            data: {
              maintenanceRequestId: requestId,
              serviceProviderId,
              status: QuotationRequestStatus.SENT,
              invitedByUserId: principal.userId,
            },
          }),
        ),
      );

      if (request.status === RequestStatus.QUOTATION_REQUIRED) {
        await this.requestsService.applyStatusTransition(
          tx,
          requestId,
          RequestStatus.QUOTATION_REQUIRED,
          RequestStatus.QUOTATION_REQUESTED,
          {
            userId: principal.userId,
            role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
            sourceApp,
            ipAddress,
            notes: `Invited ${created.length} provider(s) for quotation`,
          },
        );
      }

      return created;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation_request.invite',
      entityType: 'maintenance_request',
      entityId: requestId,
      newValue: { serviceProviderIds: dto.serviceProviderIds },
      ipAddress,
      sourceApp,
    });

    return quotationRequests;
  }

  /** Quotations awaiting this principal's decision: unconditional approvers see every pending
   *  band in the org, everyone else only the bands matching one of their own role keys. */
  async listPendingApprovals(principal: AuthenticatedPrincipal) {
    const unconditional = this.isUnconditionalApprover(principal);
    const myRoleKeys = principal.roles.map((r) => r.roleKey);
    const approvals = await this.prisma.quotationApproval.findMany({
      where: {
        status: QuotationApprovalStatus.PENDING,
        approvalPolicy: unconditional
          ? { organizationId: principal.organizationId ?? '' }
          : { organizationId: principal.organizationId ?? '', approverRoleKey: { in: myRoleKeys } },
      },
      include: { quotation: { include: { serviceProvider: { select: { legalName: true } } } } },
      orderBy: { createdAt: 'asc' },
    });

    const requestIds = [...new Set(approvals.map((a) => a.quotation.maintenanceRequestId))];
    const requests = await this.prisma.maintenanceRequest.findMany({
      where: { id: { in: requestIds } },
      select: { id: true, requestNumber: true, title: true, priority: true },
    });
    const requestById = new Map(requests.map((r) => [r.id, r]));

    return approvals.map((a) => ({
      ...a,
      request: requestById.get(a.quotation.maintenanceRequestId) ?? null,
    }));
  }

  /** A provider's own inbox: every invitation addressed to any ServiceProvider it's scoped to. */
  async listMine(principal: AuthenticatedPrincipal) {
    const scopeIds = this.providerScopeIds(principal);
    if (scopeIds.length === 0) return [];
    return this.prisma.quotationRequest.findMany({
      where: { serviceProviderId: { in: scopeIds } },
      include: {
        request: { select: { id: true, requestNumber: true, title: true, status: true, priority: true } },
        quotations: { orderBy: { version: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listForRequest(principal: AuthenticatedPrincipal, requestId: string) {
    await this.loadVisibleRequest(principal, requestId);
    return this.prisma.quotationRequest.findMany({
      where: { maintenanceRequestId: requestId },
      include: { serviceProvider: true, quotations: { orderBy: { version: 'desc' } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async loadOwnQuotationRequest(principal: AuthenticatedPrincipal, quotationRequestId: string) {
    const scopeIds = this.providerScopeIds(principal);
    const quotationRequest = await this.prisma.quotationRequest.findFirst({
      where: { id: quotationRequestId, serviceProviderId: { in: scopeIds } },
      include: { request: true },
    });
    if (!quotationRequest || quotationRequest.request.organizationId !== principal.organizationId) {
      throw new NotFoundException('Quotation request not found');
    }
    return quotationRequest;
  }

  async respond(
    principal: AuthenticatedPrincipal,
    quotationRequestId: string,
    dto: RespondQuotationRequestDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotationRequest = await this.loadOwnQuotationRequest(principal, quotationRequestId);
    if (quotationRequest.status !== QuotationRequestStatus.SENT) {
      throw new BadRequestException(`Cannot respond — invitation is already ${quotationRequest.status}`);
    }

    const updated = await this.prisma.quotationRequest.update({
      where: { id: quotationRequestId },
      data: {
        status: dto.accept ? QuotationRequestStatus.ACCEPTED : QuotationRequestStatus.DECLINED,
        respondedAt: new Date(),
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: dto.accept ? 'quotation_request.accept' : 'quotation_request.decline',
      entityType: 'quotation_request',
      entityId: quotationRequestId,
      ipAddress,
      sourceApp,
    });

    return updated;
  }

  async submit(
    principal: AuthenticatedPrincipal,
    quotationRequestId: string,
    dto: SubmitQuotationDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotationRequest = await this.loadOwnQuotationRequest(principal, quotationRequestId);
    if (quotationRequest.status !== QuotationRequestStatus.ACCEPTED) {
      throw new BadRequestException('Must accept the invitation before submitting a quotation');
    }

    const totals = this.computeTotals(dto);

    const quotation = await this.prisma.runInTransaction(async (tx) => {
      // The request may have moved on (e.g. another quotation already approved) since this
      // provider accepted its invitation — re-check inside the transaction, not just the
      // invitation's own status, so a late submission can't resurrect a decided request.
      const request = await tx.maintenanceRequest.findUniqueOrThrow({
        where: { id: quotationRequest.maintenanceRequestId },
      });
      if (
        request.status !== RequestStatus.QUOTATION_REQUESTED &&
        request.status !== RequestStatus.QUOTATION_RECEIVED
      ) {
        throw new BadRequestException(
          `Cannot submit a quotation while the request is ${request.status} — quoting is no longer open`,
        );
      }

      const maxVersion = await tx.quotation.aggregate({
        where: { quotationRequestId },
        _max: { version: true },
      });
      const version = (maxVersion._max.version ?? 0) + 1;
      const quotationNumber = `${quotationRequest.request.requestNumber}-Q${version}-${quotationRequestId.slice(0, 8)}`;

      const created = await tx.quotation.create({
        data: {
          quotationNumber,
          quotationRequestId,
          maintenanceRequestId: quotationRequest.maintenanceRequestId,
          serviceProviderId: quotationRequest.serviceProviderId,
          version,
          labourCost: dto.labourCost,
          materialCost: dto.materialCost,
          transportationCost: totals.transportationCost,
          additionalCost: totals.additionalCost,
          discount: totals.discount,
          subtotal: totals.subtotal,
          vatPercentage: totals.vatPercentage,
          vatAmount: totals.vatAmount,
          totalAmount: totals.totalAmount,
          estimatedDurationMinutes: dto.estimatedDurationMinutes,
          proposedAppointmentDate: dto.proposedAppointmentDate ? new Date(dto.proposedAppointmentDate) : undefined,
          scopeOfWork: dto.scopeOfWork,
          exclusions: dto.exclusions,
          warrantyPeriodDays: dto.warrantyPeriodDays,
          validityDate: dto.validityDate ? new Date(dto.validityDate) : undefined,
          providerNotes: dto.providerNotes,
          status: QuotationStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      });

      if (request.status === RequestStatus.QUOTATION_REQUESTED) {
        await this.requestsService.applyStatusTransition(
          tx,
          quotationRequest.maintenanceRequestId,
          RequestStatus.QUOTATION_REQUESTED,
          RequestStatus.QUOTATION_RECEIVED,
          {
            userId: principal.userId,
            role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
            sourceApp,
            ipAddress,
            notes: `Quotation ${quotationNumber} submitted`,
          },
        );
      }

      return created;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation.submit',
      entityType: 'quotation',
      entityId: quotation.id,
      newValue: { quotationNumber: quotation.quotationNumber, totalAmount: quotation.totalAmount },
      ipAddress,
      sourceApp,
    });

    return quotation;
  }

  private async loadReviewableQuotation(principal: AuthenticatedPrincipal, quotationId: string) {
    const quotation = await this.prisma.quotation.findFirst({
      where: { id: quotationId },
      include: { quotationRequest: { include: { request: true } } },
    });
    if (!quotation || quotation.quotationRequest.request.organizationId !== principal.organizationId) {
      throw new NotFoundException('Quotation not found');
    }
    // Re-use the requests visibility rule so a PM/building-scoped reviewer only reaches
    // quotations on requests they can already see.
    await this.loadVisibleRequest(principal, quotation.maintenanceRequestId);
    return quotation;
  }

  async compareForRequest(principal: AuthenticatedPrincipal, requestId: string) {
    await this.loadVisibleRequest(principal, requestId);
    const quotations = await this.prisma.quotation.findMany({
      where: { maintenanceRequestId: requestId },
      include: { serviceProvider: true },
      orderBy: [{ quotationRequestId: 'asc' }, { version: 'desc' }],
    });

    // Keep only the latest version per quotationRequestId — earlier versions are superseded.
    const latestByQuotationRequest = new Map<string, (typeof quotations)[number]>();
    for (const q of quotations) {
      if (!latestByQuotationRequest.has(q.quotationRequestId)) {
        latestByQuotationRequest.set(q.quotationRequestId, q);
      }
    }
    return [...latestByQuotationRequest.values()].sort((a, b) => a.totalAmount - b.totalAmount);
  }

  async findOne(principal: AuthenticatedPrincipal, quotationId: string) {
    return this.loadReviewableQuotation(principal, quotationId);
  }

  async requestRevision(
    principal: AuthenticatedPrincipal,
    quotationId: string,
    dto: RequestRevisionDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotation = await this.loadReviewableQuotation(principal, quotationId);
    if (
      quotation.status !== QuotationStatus.SUBMITTED &&
      quotation.status !== QuotationStatus.UNDER_REVIEW
    ) {
      throw new BadRequestException(`Cannot request revision on a ${quotation.status} quotation`);
    }

    const updated = await this.prisma.runInTransaction(async (tx) => {
      const result = await tx.quotation.update({
        where: { id: quotationId },
        data: { status: QuotationStatus.REVISION_REQUESTED },
      });

      await this.requestsService.applyStatusTransition(
        tx,
        quotation.maintenanceRequestId,
        RequestStatus.QUOTATION_RECEIVED,
        RequestStatus.QUOTATION_REQUESTED,
        {
          userId: principal.userId,
          role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
          sourceApp,
          ipAddress,
          notes: dto.reason,
        },
      );

      return result;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation.request_revision',
      entityType: 'quotation',
      entityId: quotationId,
      newValue: { reason: dto.reason },
      ipAddress,
      sourceApp,
    });

    return updated;
  }

  async submitForApproval(
    principal: AuthenticatedPrincipal,
    quotationId: string,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotation = await this.loadReviewableQuotation(principal, quotationId);
    if (quotation.status !== QuotationStatus.SUBMITTED) {
      throw new BadRequestException(`Cannot submit for approval a ${quotation.status} quotation`);
    }

    const result = await this.prisma.runInTransaction(async (tx) => {
      const policy = await this.resolvePolicy(
        tx,
        principal.organizationId as string,
        quotation.totalAmount,
      );
      if (!policy) {
        throw new BadRequestException(
          'No ApprovalPolicy band covers this amount — ask an admin to configure one',
        );
      }

      await this.conditionalQuotationUpdate(tx, quotationId, [QuotationStatus.SUBMITTED], {
        status: QuotationStatus.UNDER_REVIEW,
      });

      const approval = await tx.quotationApproval.create({
        data: {
          quotationId,
          approvalPolicyId: policy.id,
          level: 1,
          status: policy.autoApprove ? QuotationApprovalStatus.APPROVED : QuotationApprovalStatus.PENDING,
          decidedAt: policy.autoApprove ? new Date() : null,
          comments: policy.autoApprove ? 'Auto-approved (within policy band)' : null,
        },
      });

      await this.requestsService.applyStatusTransition(
        tx,
        quotation.maintenanceRequestId,
        RequestStatus.QUOTATION_RECEIVED,
        RequestStatus.AWAITING_APPROVAL,
        {
          userId: principal.userId,
          role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
          sourceApp,
          ipAddress,
          notes: `Routed to ${policy.approverRoleKey} (band ${policy.minAmount ?? 0}-${policy.maxAmount ?? '∞'})`,
        },
      );

      if (policy.autoApprove) {
        await this.finalizeApproval(
          tx,
          { id: quotation.id, maintenanceRequestId: quotation.maintenanceRequestId, serviceProviderId: quotation.serviceProviderId },
          { requestNumber: quotation.quotationRequest.request.requestNumber },
          { userId: null, role: 'SYSTEM', sourceApp, ipAddress },
        );
      }

      return { approval, autoApproved: policy.autoApprove };
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation.submit_for_approval',
      entityType: 'quotation',
      entityId: quotationId,
      newValue: { autoApproved: result.autoApproved },
      ipAddress,
      sourceApp,
    });

    return result;
  }

  /**
   * Updates a quotation only if it's still in one of `fromStatuses` — guards against the same
   * TOCTOU window as applyStatusTransition: the status checks earlier in each caller run on the
   * plain client, before this transaction opens, so a concurrent decision on the same quotation
   * could otherwise overwrite a result that's already been decided.
   */
  private async conditionalQuotationUpdate(
    tx: Prisma.TransactionClient,
    quotationId: string,
    fromStatuses: QuotationStatus[],
    data: Prisma.QuotationUpdateInput,
  ) {
    const result = await tx.quotation.updateMany({
      where: { id: quotationId, status: { in: fromStatuses } },
      data,
    });
    if (result.count === 0) {
      throw new ConflictException(
        `Quotation ${quotationId} was already decided by another action`,
      );
    }
  }

  /** Rejects every other still-in-play quotation on the same request (only one can win). */
  private async rejectSiblingQuotations(
    tx: Prisma.TransactionClient,
    maintenanceRequestId: string,
    winningQuotationId: string,
    reason: string,
  ) {
    await tx.quotation.updateMany({
      where: {
        maintenanceRequestId,
        id: { not: winningQuotationId },
        status: { in: NON_TERMINAL_QUOTATION_STATUSES },
      },
      data: { status: QuotationStatus.REJECTED, rejectionReason: reason },
    });
  }

  /** Shared terminal write path once a quotation is decided APPROVED — also used by auto-approve. */
  private async finalizeApproval(
    tx: Prisma.TransactionClient,
    quotation: { id: string; maintenanceRequestId: string; serviceProviderId: string },
    request: { requestNumber: string },
    actor: { userId: string | null; role: string; sourceApp: SourceApp; ipAddress?: string | null },
    autoDispatched = false,
  ) {
    await this.conditionalQuotationUpdate(tx, quotation.id, [QuotationStatus.UNDER_REVIEW], {
      status: QuotationStatus.APPROVED,
      approvedAt: new Date(),
      approvedByUserId: actor.userId,
    });

    await this.rejectSiblingQuotations(
      tx,
      quotation.maintenanceRequestId,
      quotation.id,
      'Another quotation was approved for this request',
    );

    await this.requestsService.applyStatusTransition(
      tx,
      quotation.maintenanceRequestId,
      RequestStatus.AWAITING_APPROVAL,
      RequestStatus.APPROVED,
      actor,
    );

    // Phase 5: a work order is created automatically and only upon quotation approval, linked
    // to this exact approved quotation version, and drives the request APPROVED -> PROVIDER_ASSIGNED.
    await this.workOrdersService.createForApprovedQuotation(
      tx,
      { id: quotation.id, serviceProviderId: quotation.serviceProviderId },
      { id: quotation.maintenanceRequestId, requestNumber: request.requestNumber },
      actor,
      autoDispatched,
    );
  }

  private assertCanDecide(
    principal: AuthenticatedPrincipal,
    approverRoleKey: string,
  ): void {
    if (this.isUnconditionalApprover(principal)) return;
    const hasRole = principal.roles.some((r) => r.roleKey === approverRoleKey);
    if (!hasRole) {
      throw new ForbiddenException(
        `This quotation is routed to ${approverRoleKey} — you are not authorized to decide it`,
      );
    }
  }

  async approve(
    principal: AuthenticatedPrincipal,
    quotationId: string,
    dto: ApproveQuotationDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotation = await this.loadReviewableQuotation(principal, quotationId);
    if (quotation.status !== QuotationStatus.UNDER_REVIEW) {
      throw new BadRequestException(`Cannot approve a ${quotation.status} quotation`);
    }

    const pendingApproval = await this.prisma.quotationApproval.findFirst({
      where: { quotationId, status: QuotationApprovalStatus.PENDING },
      include: { approvalPolicy: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!pendingApproval || !pendingApproval.approvalPolicy) {
      throw new BadRequestException('No pending approval found for this quotation');
    }
    this.assertCanDecide(principal, pendingApproval.approvalPolicy.approverRoleKey);

    await this.prisma.runInTransaction(async (tx) => {
      // Re-check status inside the transaction: the reads above happened on the plain client,
      // so a concurrent approve/reject on the same approval could otherwise both "win".
      const decided = await tx.quotationApproval.updateMany({
        where: { id: pendingApproval.id, status: QuotationApprovalStatus.PENDING },
        data: { status: QuotationApprovalStatus.APPROVED, decidedAt: new Date(), comments: dto.comments },
      });
      if (decided.count === 0) {
        throw new ConflictException('This approval was already decided by another action');
      }

      await this.finalizeApproval(
        tx,
        { id: quotationId, maintenanceRequestId: quotation.maintenanceRequestId, serviceProviderId: quotation.serviceProviderId },
        { requestNumber: quotation.quotationRequest.request.requestNumber },
        { userId: principal.userId, role: principal.roles[0]?.roleKey ?? 'UNKNOWN', sourceApp, ipAddress },
      );
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation.approve',
      entityType: 'quotation',
      entityId: quotationId,
      ipAddress,
      sourceApp,
    });

    return this.prisma.quotation.findUniqueOrThrow({ where: { id: quotationId } });
  }

  async reject(
    principal: AuthenticatedPrincipal,
    quotationId: string,
    dto: RejectQuotationDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const quotation = await this.loadReviewableQuotation(principal, quotationId);
    if (quotation.status !== QuotationStatus.UNDER_REVIEW) {
      throw new BadRequestException(`Cannot reject a ${quotation.status} quotation`);
    }

    const pendingApproval = await this.prisma.quotationApproval.findFirst({
      where: { quotationId, status: QuotationApprovalStatus.PENDING },
      include: { approvalPolicy: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!pendingApproval || !pendingApproval.approvalPolicy) {
      throw new BadRequestException('No pending approval found for this quotation');
    }
    this.assertCanDecide(principal, pendingApproval.approvalPolicy.approverRoleKey);

    await this.prisma.runInTransaction(async (tx) => {
      const decided = await tx.quotationApproval.updateMany({
        where: { id: pendingApproval.id, status: QuotationApprovalStatus.PENDING },
        data: {
          status: QuotationApprovalStatus.REJECTED,
          decidedAt: new Date(),
          rejectionReason: dto.reason,
        },
      });
      if (decided.count === 0) {
        throw new ConflictException('This approval was already decided by another action');
      }

      await this.conditionalQuotationUpdate(tx, quotationId, [QuotationStatus.UNDER_REVIEW], {
        status: QuotationStatus.REJECTED,
        rejectionReason: dto.reason,
      });

      await this.rejectSiblingQuotations(tx, quotation.maintenanceRequestId, quotationId, dto.reason);

      await this.requestsService.applyStatusTransition(
        tx,
        quotation.maintenanceRequestId,
        RequestStatus.AWAITING_APPROVAL,
        RequestStatus.REJECTED,
        {
          userId: principal.userId,
          role: principal.roles[0]?.roleKey ?? 'UNKNOWN',
          sourceApp,
          ipAddress,
          notes: dto.reason,
        },
        { rejectionReason: dto.reason },
      );
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'quotation.reject',
      entityType: 'quotation',
      entityId: quotationId,
      newValue: { reason: dto.reason },
      ipAddress,
      sourceApp,
    });

    return this.prisma.quotation.findUniqueOrThrow({ where: { id: quotationId } });
  }

  /** Same subtotal/vatAmount/totalAmount formula as computeTotals, for a single flat rate. */
  private standardRateTotals(standardRateAmount: number) {
    const vatPercentage = 15;
    const subtotal = standardRateAmount;
    const vatAmount = Math.round((subtotal * vatPercentage) / 100);
    return { subtotal, vatPercentage, vatAmount, totalAmount: subtotal + vatAmount };
  }

  /**
   * Auto-dispatch for a confidently-classified ("clear") WhatsApp request: generates and
   * auto-approves a quotation at the provider's pre-agreed standard rate for this category,
   * without a human inviting a provider or deciding on a price. Every status this request
   * passes through, and every record (QuotationRequest, Quotation, QuotationApproval), is the
   * same one a manual flow would leave behind — only the timing and the actor (SYSTEM) differ.
   *
   * Only proceeds if a real ApprovalPolicy band with `autoApprove: true` covers the standard
   * rate's total; otherwise returns null and makes no writes at all, leaving the request at
   * SUBMITTED for Belden ops to triage normally, exactly as if auto-dispatch had never been
   * attempted.
   */
  async autoDispatchQuotation(
    request: { id: string; requestNumber: string; organizationId: string; propertyManagerId: string },
    serviceProviderId: string,
    standardRateAmount: number,
  ): Promise<{ workOrderId: string; quotationId: string } | null> {
    const totals = this.standardRateTotals(standardRateAmount);
    const policy = await this.resolvePolicy(this.prisma as Prisma.TransactionClient, request.organizationId, totals.totalAmount);
    if (!policy || !policy.autoApprove) return null;

    const actor = { userId: null, role: 'SYSTEM', sourceApp: SourceApp.WHATSAPP, ipAddress: null };

    const result = await this.prisma.runInTransaction(async (tx) => {
      const fresh = await tx.maintenanceRequest.findUniqueOrThrow({ where: { id: request.id } });
      if (fresh.status !== RequestStatus.SUBMITTED) return null;

      await this.requestsService.applyStatusTransition(tx, request.id, RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW, {
        ...actor,
        notes: 'Auto-dispatch: confidently classified by the WhatsApp keyword rules',
      });
      await this.requestsService.applyStatusTransition(tx, request.id, RequestStatus.UNDER_REVIEW, RequestStatus.QUOTATION_REQUIRED, actor);

      const quotationRequest = await tx.quotationRequest.create({
        data: {
          maintenanceRequestId: request.id,
          serviceProviderId,
          status: QuotationRequestStatus.ACCEPTED,
          invitedByUserId: request.propertyManagerId,
          respondedAt: new Date(),
        },
      });

      await this.requestsService.applyStatusTransition(tx, request.id, RequestStatus.QUOTATION_REQUIRED, RequestStatus.QUOTATION_REQUESTED, {
        ...actor,
        notes: 'Auto-invited the provider at its standard rate for this category',
      });

      const quotationNumber = `${request.requestNumber}-Q1-AUTO`;
      const quotation = await tx.quotation.create({
        data: {
          quotationNumber,
          quotationRequestId: quotationRequest.id,
          maintenanceRequestId: request.id,
          serviceProviderId,
          version: 1,
          labourCost: standardRateAmount,
          subtotal: totals.subtotal,
          vatPercentage: totals.vatPercentage,
          vatAmount: totals.vatAmount,
          totalAmount: totals.totalAmount,
          providerNotes: "Auto-generated at the provider's pre-agreed standard rate for this category",
          status: QuotationStatus.UNDER_REVIEW,
          submittedAt: new Date(),
        },
      });

      await this.requestsService.applyStatusTransition(tx, request.id, RequestStatus.QUOTATION_REQUESTED, RequestStatus.QUOTATION_RECEIVED, {
        ...actor,
        notes: `Quotation ${quotationNumber} auto-generated at standard rate`,
      });
      await this.requestsService.applyStatusTransition(tx, request.id, RequestStatus.QUOTATION_RECEIVED, RequestStatus.AWAITING_APPROVAL, {
        ...actor,
        notes: `Routed to ${policy.approverRoleKey} (band ${policy.minAmount ?? 0}-${policy.maxAmount ?? '∞'})`,
      });

      await tx.quotationApproval.create({
        data: {
          quotationId: quotation.id,
          approvalPolicyId: policy.id,
          level: 1,
          status: QuotationApprovalStatus.APPROVED,
          decidedAt: new Date(),
          comments: 'Auto-approved (within policy band, auto-dispatched)',
        },
      });

      await this.finalizeApproval(
        tx,
        { id: quotation.id, maintenanceRequestId: request.id, serviceProviderId },
        { requestNumber: request.requestNumber },
        actor,
        true,
      );

      return { workOrderId: '', quotationId: quotation.id };
    });
    if (!result) return null;

    const workOrder = await this.prisma.workOrder.findUniqueOrThrow({ where: { maintenanceRequestId: request.id } });

    await this.audit.log({
      userId: null,
      organizationId: request.organizationId,
      action: 'quotation.auto_dispatch',
      entityType: 'maintenance_request',
      entityId: request.id,
      newValue: { quotationId: result.quotationId, serviceProviderId, standardRateAmount },
      ipAddress: null,
      sourceApp: SourceApp.WHATSAPP,
    });

    return { workOrderId: workOrder.id, quotationId: result.quotationId };
  }
}
