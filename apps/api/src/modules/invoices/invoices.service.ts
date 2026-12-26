import { randomBytes } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InvoiceStatus, Prisma, SourceApp, WorkOrderStatus } from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { SubmitInvoiceDto } from './dto/submit-invoice.dto';
import type { RecordPaymentDto } from './dto/record-payment.dto';

export interface ListInvoicesFilters {
  status?: InvoiceStatus;
}

const BELDEN_STAFF_ROLES: string[] = [
  SystemRoleKey.BELDEN_SUPER_ADMIN,
  SystemRoleKey.BELDEN_ADMIN,
  SystemRoleKey.BELDEN_FINANCE,
  SystemRoleKey.BELDEN_CONTRACT_MANAGER,
  SystemRoleKey.AUDITOR,
];
const VAT_PERCENTAGE = 15;

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private isBeldenStaff(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.some((r) => BELDEN_STAFF_ROLES.includes(r.roleKey));
  }

  private providerScopeIds(principal: AuthenticatedPrincipal): string[] {
    return principal.roles.filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId).map((r) => r.scopeId as string);
  }

  /** Belden finance/contract-manager staff see every invoice in their org; a provider sees only
   *  its own; a PM/building-scoped principal sees invoices for requests in its buildings. */
  private visibilityWhere(principal: AuthenticatedPrincipal): Prisma.InvoiceWhereInput {
    if (!principal.organizationId) return { id: '00000000-0000-0000-0000-000000000000' };
    const base: Prisma.InvoiceWhereInput = { request: { organizationId: principal.organizationId } };

    if (this.isBeldenStaff(principal)) return base;

    const providerScopeIds = this.providerScopeIds(principal);
    const pmScopeIds = principal.roles.filter((r) => r.scopeType === 'PROPERTY_MANAGER' && r.scopeId).map((r) => r.scopeId as string);
    const buildingScopeIds = principal.roles.filter((r) => r.scopeType === 'BUILDING' && r.scopeId).map((r) => r.scopeId as string);

    const or: Prisma.InvoiceWhereInput[] = [];
    if (providerScopeIds.length) or.push({ serviceProviderId: { in: providerScopeIds } });
    if (pmScopeIds.length) or.push({ request: { propertyManagerId: { in: pmScopeIds } } });
    if (buildingScopeIds.length) or.push({ request: { buildingId: { in: buildingScopeIds } } });

    if (!or.length) return { ...base, id: '00000000-0000-0000-0000-000000000000' };
    return { ...base, OR: or };
  }

  async list(principal: AuthenticatedPrincipal, filters: ListInvoicesFilters) {
    return this.prisma.invoice.findMany({
      where: { ...this.visibilityWhere(principal), ...(filters.status ? { status: filters.status } : {}) },
      include: { payments: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(principal: AuthenticatedPrincipal, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, ...this.visibilityWhere(principal) },
      include: { payments: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async submit(principal: AuthenticatedPrincipal, dto: SubmitInvoiceDto, sourceApp: SourceApp, ipAddress: string | null) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: dto.workOrderId },
      include: { request: true },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');

    const providerScopeIds = this.providerScopeIds(principal);
    if (!providerScopeIds.includes(workOrder.serviceProviderId)) {
      throw new ForbiddenException('This work order does not belong to your provider');
    }
    const invoiceableStatuses: WorkOrderStatus[] = [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED];
    if (!invoiceableStatuses.includes(workOrder.status)) {
      throw new BadRequestException('Work order must be completed before it can be invoiced');
    }

    const existing = await this.prisma.invoice.findFirst({
      where: { workOrderId: workOrder.id, status: { notIn: [InvoiceStatus.REJECTED, InvoiceStatus.CANCELLED] } },
    });
    if (existing) throw new BadRequestException('An invoice already exists for this work order');

    const labourAmount = dto.labourAmount;
    const materialAmount = dto.materialAmount ?? 0;
    const otherCosts = dto.otherCosts ?? 0;
    const subtotal = labourAmount + materialAmount + otherCosts;
    const vatAmount = Math.round((subtotal * VAT_PERCENTAGE) / 100);
    const totalAmount = subtotal + vatAmount;

    const contractBuilding = await this.prisma.contractBuilding.findFirst({
      where: { buildingId: workOrder.request.buildingId, contract: { status: { in: ['ACTIVE', 'EXPIRING'] } } },
      select: { contractId: true },
    });

    const invoiceNumber = `${workOrder.workOrderNumber}-INV-${randomBytes(2).toString('hex')}`;
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        serviceProviderId: workOrder.serviceProviderId,
        contractId: contractBuilding?.contractId,
        maintenanceRequestId: workOrder.maintenanceRequestId,
        workOrderId: workOrder.id,
        quotationId: workOrder.quotationId,
        labourAmount,
        materialAmount,
        otherCosts,
        vatAmount,
        totalAmount,
        invoiceDate: new Date(),
        dueDate: new Date(dto.dueDate),
        status: InvoiceStatus.SUBMITTED,
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'invoice.submit',
      entityType: 'invoice',
      entityId: invoice.id,
      newValue: { invoiceNumber, totalAmount },
      ipAddress,
      sourceApp,
    });

    return invoice;
  }

  async approve(principal: AuthenticatedPrincipal, id: string, sourceApp: SourceApp, ipAddress: string | null) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, ...this.visibilityWhere(principal) } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status !== InvoiceStatus.SUBMITTED) {
      throw new BadRequestException(`Cannot approve an invoice in status ${invoice.status}`);
    }

    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.APPROVED, approvalStatus: 'APPROVED' },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'invoice.approve',
      entityType: 'invoice',
      entityId: id,
      previousValue: { status: invoice.status },
      newValue: { status: updated.status },
      ipAddress,
      sourceApp,
    });

    return updated;
  }

  async reject(principal: AuthenticatedPrincipal, id: string, reason: string, sourceApp: SourceApp, ipAddress: string | null) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, ...this.visibilityWhere(principal) } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status !== InvoiceStatus.SUBMITTED) {
      throw new BadRequestException(`Cannot reject an invoice in status ${invoice.status}`);
    }

    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.REJECTED, approvalStatus: 'REJECTED', rejectionReason: reason },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'invoice.reject',
      entityType: 'invoice',
      entityId: id,
      previousValue: { status: invoice.status },
      newValue: { status: updated.status, reason },
      ipAddress,
      sourceApp,
    });

    return updated;
  }

  async recordPayment(
    principal: AuthenticatedPrincipal,
    invoiceId: string,
    dto: RecordPaymentDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id: invoiceId, ...this.visibilityWhere(principal) } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const payableStatuses: InvoiceStatus[] = [InvoiceStatus.APPROVED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE];
    if (!payableStatuses.includes(invoice.status)) {
      throw new BadRequestException(`Cannot record a payment against an invoice in status ${invoice.status}`);
    }

    const payment = await this.prisma.runInTransaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          invoiceId,
          amount: dto.amount,
          paidAt: new Date(dto.paidAt),
          method: dto.method,
          reference: dto.reference,
          recordedByUserId: principal.userId,
        },
      });

      const paidSum = await tx.payment.aggregate({ where: { invoiceId }, _sum: { amount: true } });
      const totalPaid = paidSum._sum.amount ?? 0;
      const newStatus = totalPaid >= invoice.totalAmount ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: newStatus,
          paymentDate: newStatus === InvoiceStatus.PAID ? created.paidAt : invoice.paymentDate,
          paymentReference: dto.reference ?? invoice.paymentReference,
        },
      });

      return created;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'invoice.payment_recorded',
      entityType: 'invoice',
      entityId: invoiceId,
      newValue: { amount: dto.amount, method: dto.method },
      ipAddress,
      sourceApp,
    });

    return payment;
  }

  // ---- Overdue sweep: cron (daily) + manual trigger ----

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scheduledOverdueSweep(): Promise<void> {
    try {
      await this.sweepOverdue();
    } catch (error) {
      this.logger.error(`Invoice overdue sweep failed: ${(error as Error).message}`);
    }
  }

  async sweepOverdue(): Promise<{ flagged: number }> {
    const overdue = await this.prisma.invoice.findMany({
      where: { status: { in: [InvoiceStatus.APPROVED, InvoiceStatus.PARTIALLY_PAID] }, dueDate: { lt: new Date() } },
    });
    if (!overdue.length) return { flagged: 0 };

    await this.prisma.invoice.updateMany({
      where: { id: { in: overdue.map((i) => i.id) } },
      data: { status: InvoiceStatus.OVERDUE },
    });

    for (const invoice of overdue) {
      const providerAdmins = await this.prisma.userRole.findMany({
        where: { scopeType: 'SERVICE_PROVIDER', scopeId: invoice.serviceProviderId, role: { key: SystemRoleKey.SERVICE_PROVIDER_ADMIN } },
        select: { userId: true },
        distinct: ['userId'],
      });
      for (const { userId } of providerAdmins) {
        try {
          await this.notifications.notify({
            userId,
            eventType: 'INVOICE_OVERDUE',
            placeholders: { invoiceNumber: invoice.invoiceNumber },
            relatedEntityType: 'invoice',
            relatedEntityId: invoice.id,
          });
        } catch (error) {
          this.logger.warn(`Failed to notify provider admin ${userId} of overdue invoice ${invoice.invoiceNumber}: ${(error as Error).message}`);
        }
      }
    }

    return { flagged: overdue.length };
  }
}
