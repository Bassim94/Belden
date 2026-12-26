import { randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Contract, ContractStatus, Prisma, SourceApp } from '@prisma/client';
import { SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateContractDto } from './dto/create-contract.dto';

export interface ListContractsFilters {
  status?: ContractStatus;
}

const BELDEN_STAFF_ROLES: string[] = [
  SystemRoleKey.BELDEN_SUPER_ADMIN,
  SystemRoleKey.BELDEN_ADMIN,
  SystemRoleKey.BELDEN_OPS_AGENT,
  SystemRoleKey.BELDEN_FINANCE,
  SystemRoleKey.BELDEN_CONTRACT_MANAGER,
  SystemRoleKey.AUDITOR,
];

/** DRAFT -> ACTIVE -> EXPIRING -> EXPIRED, with TERMINATED reachable from any non-terminal state and EXPIRING able to return to ACTIVE on renewal. */
const CONTRACT_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  [ContractStatus.DRAFT]: [ContractStatus.ACTIVE, ContractStatus.TERMINATED],
  [ContractStatus.ACTIVE]: [ContractStatus.EXPIRING, ContractStatus.EXPIRED, ContractStatus.TERMINATED],
  [ContractStatus.EXPIRING]: [ContractStatus.ACTIVE, ContractStatus.EXPIRED, ContractStatus.TERMINATED],
  [ContractStatus.EXPIRED]: [],
  [ContractStatus.TERMINATED]: [],
};

@Injectable()
export class ContractsService {
  private readonly logger = new Logger(ContractsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private isBeldenStaff(principal: AuthenticatedPrincipal): boolean {
    return principal.roles.some((r) => BELDEN_STAFF_ROLES.includes(r.roleKey));
  }

  /** Mirrors RequestsService's own visibilityWhere — Belden staff see every contract in their
   *  org; a PM/provider-scoped principal sees only contracts that name them as counterparty or
   *  (for a PM) cover one of their buildings. No recognized scope => see nothing. */
  private visibilityWhere(principal: AuthenticatedPrincipal): Prisma.ContractWhereInput {
    if (!principal.organizationId) return { id: '00000000-0000-0000-0000-000000000000' };
    const base: Prisma.ContractWhereInput = { organizationId: principal.organizationId };

    if (this.isBeldenStaff(principal)) return base;

    const pmScopeIds = principal.roles
      .filter((r) => r.scopeType === 'PROPERTY_MANAGER' && r.scopeId)
      .map((r) => r.scopeId as string);
    const buildingScopeIds = principal.roles
      .filter((r) => r.scopeType === 'BUILDING' && r.scopeId)
      .map((r) => r.scopeId as string);
    const providerScopeIds = principal.roles
      .filter((r) => r.scopeType === 'SERVICE_PROVIDER' && r.scopeId)
      .map((r) => r.scopeId as string);

    const or: Prisma.ContractWhereInput[] = [];
    if (pmScopeIds.length) or.push({ counterpartyType: 'PROPERTY_MANAGER', counterpartyId: { in: pmScopeIds } });
    if (buildingScopeIds.length) or.push({ buildings: { some: { buildingId: { in: buildingScopeIds } } } });
    if (providerScopeIds.length) or.push({ counterpartyType: 'SERVICE_PROVIDER', counterpartyId: { in: providerScopeIds } });

    if (!or.length) return { ...base, id: '00000000-0000-0000-0000-000000000000' };
    return { ...base, OR: or };
  }

  async list(principal: AuthenticatedPrincipal, filters: ListContractsFilters) {
    return this.prisma.contract.findMany({
      where: { ...this.visibilityWhere(principal), ...(filters.status ? { status: filters.status } : {}) },
      include: { buildings: true, serviceCategories: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(principal: AuthenticatedPrincipal, id: string) {
    const contract = await this.prisma.contract.findFirst({
      where: { id, ...this.visibilityWhere(principal) },
      include: { buildings: { include: { building: true } }, serviceCategories: { include: { serviceCategory: true } } },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    return contract;
  }

  /** No global sequence table for contract numbers (unlike request_number_seq) — contracts are
   *  created at a low, manual-admin-action frequency, so a random suffix with a unique-constraint
   *  retry is simpler and sufficiently collision-safe than adding a dedicated counter table. */
  private async generateContractNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getUTCFullYear();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `CTR-${year}-${randomBytes(4).toString('hex')}`;
      const existing = await tx.contract.findUnique({ where: { contractNumber: candidate } });
      if (!existing) return candidate;
    }
    throw new BadRequestException('Could not generate a unique contract number — please retry');
  }

  async create(
    principal: AuthenticatedPrincipal,
    dto: CreateContractDto,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ): Promise<Contract> {
    const organizationId = principal.organizationId as string;

    const contract = await this.prisma.runInTransaction(async (tx) => {
      const contractNumber = await this.generateContractNumber(tx);
      const created = await tx.contract.create({
        data: {
          contractNumber,
          contractType: dto.contractType,
          organizationId,
          counterpartyType: dto.counterpartyType,
          counterpartyId: dto.counterpartyId,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          renewalDate: dto.renewalDate ? new Date(dto.renewalDate) : null,
          excludedServices: dto.excludedServices ?? [],
          commissionPercentage: dto.commissionPercentage,
          fixedMonthlyFee: dto.fixedMonthlyFee,
          transactionFee: dto.transactionFee,
          paymentTerms: dto.paymentTerms,
          contractOwnerUserId: principal.userId,
          notes: dto.notes,
        },
      });

      if (dto.buildingIds?.length) {
        await tx.contractBuilding.createMany({
          data: dto.buildingIds.map((buildingId) => ({ contractId: created.id, buildingId })),
          skipDuplicates: true,
        });
      }
      if (dto.serviceCategoryIds?.length) {
        await tx.contractServiceCategory.createMany({
          data: dto.serviceCategoryIds.map((serviceCategoryId) => ({ contractId: created.id, serviceCategoryId })),
          skipDuplicates: true,
        });
      }

      return created;
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId,
      action: 'contract.create',
      entityType: 'contract',
      entityId: contract.id,
      newValue: { contractNumber: contract.contractNumber, status: contract.status },
      ipAddress,
      sourceApp,
    });

    return contract;
  }

  async updateStatus(
    principal: AuthenticatedPrincipal,
    id: string,
    status: ContractStatus,
    sourceApp: SourceApp,
    ipAddress: string | null,
  ): Promise<Contract> {
    const existing = await this.prisma.contract.findFirst({ where: { id, organizationId: principal.organizationId as string } });
    if (!existing) throw new NotFoundException('Contract not found');

    if (!CONTRACT_TRANSITIONS[existing.status].includes(status)) {
      throw new BadRequestException(`Cannot transition contract from ${existing.status} to ${status}`);
    }

    const updated = await this.prisma.contract.update({ where: { id }, data: { status } });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'contract.status_change',
      entityType: 'contract',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: { status },
      ipAddress,
      sourceApp,
    });

    return updated;
  }

  // ---- Expiry sweep: cron (daily) + manual trigger ----

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scheduledExpirySweep(): Promise<void> {
    try {
      await this.sweepExpiring();
    } catch (error) {
      this.logger.error(`Contract expiry sweep failed: ${(error as Error).message}`);
    }
  }

  async sweepExpiring(withinDays = 30): Promise<{ flaggedExpiring: number; flaggedExpired: number }> {
    const now = new Date();
    const threshold = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);

    const nearingRenewal = await this.prisma.contract.findMany({
      where: { status: ContractStatus.ACTIVE, renewalDate: { not: null, lte: threshold } },
    });
    for (const contract of nearingRenewal) {
      await this.prisma.contract.update({ where: { id: contract.id }, data: { status: ContractStatus.EXPIRING } });
      try {
        await this.notifications.notify({
          userId: contract.contractOwnerUserId,
          eventType: 'CONTRACT_EXPIRING',
          placeholders: {
            contractNumber: contract.contractNumber,
            renewalDate: contract.renewalDate?.toISOString().slice(0, 10) ?? '',
          },
          relatedEntityType: 'contract',
          relatedEntityId: contract.id,
        });
      } catch (error) {
        this.logger.warn(`Failed to notify contract owner for ${contract.contractNumber}: ${(error as Error).message}`);
      }
    }

    const expired = await this.prisma.contract.updateMany({
      where: { status: { in: [ContractStatus.ACTIVE, ContractStatus.EXPIRING] }, endDate: { lt: now } },
      data: { status: ContractStatus.EXPIRED },
    });

    return { flaggedExpiring: nearingRenewal.length, flaggedExpired: expired.count };
  }
}
