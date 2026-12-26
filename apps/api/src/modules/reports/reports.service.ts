import { Injectable } from '@nestjs/common';
import { ContractStatus, InvoiceStatus, Prisma, RequestStatus, SlaEventType } from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';

const BELDEN_STAFF_ROLES: string[] = [
  SystemRoleKey.BELDEN_SUPER_ADMIN,
  SystemRoleKey.BELDEN_ADMIN,
  SystemRoleKey.BELDEN_OPS_AGENT,
  SystemRoleKey.BELDEN_FINANCE,
  SystemRoleKey.BELDEN_CONTRACT_MANAGER,
  SystemRoleKey.AUDITOR,
];

const TERMINAL_STATUSES: RequestStatus[] = [
  RequestStatus.COMPLETED,
  RequestStatus.CLOSED,
  RequestStatus.CANCELLED,
  RequestStatus.REJECTED,
];

/**
 * report.view / report.export (brief Phase 7 "Dashboards + CSV/Excel export"). This is the
 * aggregate/export backend only — no admin-web/property-manager-web/provider-web dashboard
 * screens were built against it this round; every number here is reachable today via Swagger
 * or a direct API call, same as every other module before its own UI landed.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private isBeldenStaff(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.some((r) => BELDEN_STAFF_ROLES.includes(r.roleKey));
  }

  /** Same shape as RequestsService's own visibilityWhere, minus the resident branch — residents
   *  have no report.view grant per docs/workflows/role-permission-matrix.md. */
  private requestsVisibilityWhere(principal: AuthenticatedPrincipal): Prisma.MaintenanceRequestWhereInput {
    if (!principal.organizationId) return { id: '00000000-0000-0000-0000-000000000000' };
    const base: Prisma.MaintenanceRequestWhereInput = { organizationId: principal.organizationId, deletedAt: null };

    if (this.isBeldenStaff(principal)) return base;

    const pmScopeIds = principal.roles.filter((r) => r.scopeType === 'PROPERTY_MANAGER' && r.scopeId).map((r) => r.scopeId as string);
    const buildingScopeIds = principal.roles.filter((r) => r.scopeType === 'BUILDING' && r.scopeId).map((r) => r.scopeId as string);
    const providerScopeIds = principal.roles.filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId).map((r) => r.scopeId as string);

    const or: Prisma.MaintenanceRequestWhereInput[] = [];
    if (pmScopeIds.length) or.push({ propertyManagerId: { in: pmScopeIds } });
    if (buildingScopeIds.length) or.push({ buildingId: { in: buildingScopeIds } });
    if (providerScopeIds.length) or.push({ assignedServiceProviderId: { in: providerScopeIds } });

    if (!or.length) return { ...base, id: '00000000-0000-0000-0000-000000000000' };
    return { ...base, OR: or };
  }

  async summary(principal: AuthenticatedPrincipal, sinceDays = 30) {
    const where = this.requestsVisibilityWhere(principal);
    const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

    const [byStatusRaw, closedRecently, breachedRecently, contractsExpiringSoon, openInvoices] = await Promise.all([
      this.prisma.maintenanceRequest.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.maintenanceRequest.count({
        where: { ...where, status: { in: TERMINAL_STATUSES }, updatedAt: { gte: since } },
      }),
      this.prisma.maintenanceRequest.count({
        where: {
          ...where,
          status: { in: TERMINAL_STATUSES },
          updatedAt: { gte: since },
          slaEvents: { some: { type: SlaEventType.BREACH } },
        },
      }),
      this.prisma.contract.count({
        where: {
          organizationId: principal.organizationId as string,
          OR: [
            { status: ContractStatus.EXPIRING },
            { status: ContractStatus.ACTIVE, renewalDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } },
          ],
        },
      }),
      this.prisma.invoice.aggregate({
        where: {
          request: this.requestsVisibilityWhere(principal),
          status: { notIn: [InvoiceStatus.PAID, InvoiceStatus.REJECTED, InvoiceStatus.CANCELLED] },
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
    ]);

    const byStatus = Object.fromEntries(byStatusRaw.map((row) => [row.status, row._count._all]));

    return {
      requestsByStatus: byStatus,
      slaCompliance: {
        windowDays: sinceDays,
        closed: closedRecently,
        breached: breachedRecently,
        compliancePct: closedRecently > 0 ? Math.round(((closedRecently - breachedRecently) / closedRecently) * 100) : null,
      },
      contractsExpiringSoon,
      openInvoices: { count: openInvoices._count._all, totalAmount: openInvoices._sum.totalAmount ?? 0 },
    };
  }

  async exportRequestsCsv(principal: AuthenticatedPrincipal): Promise<string> {
    const requests = await this.prisma.maintenanceRequest.findMany({
      where: this.requestsVisibilityWhere(principal),
      include: { building: true, serviceCategory: true },
      orderBy: { createdAt: 'desc' },
    });

    const header = ['requestNumber', 'title', 'status', 'priority', 'building', 'serviceCategory', 'createdAt', 'closedAt'];
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = requests.map((r) =>
      [
        r.requestNumber,
        r.title,
        r.status,
        r.priority,
        r.building.name,
        r.serviceCategory.key,
        r.createdAt.toISOString(),
        r.closedAt?.toISOString() ?? '',
      ]
        .map((value) => escape(String(value)))
        .join(','),
    );

    return [header.join(','), ...rows].join('\n');
  }
}
