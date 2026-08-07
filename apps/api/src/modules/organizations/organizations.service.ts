import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateOrganizationDto } from './dto/create-organization.dto';
import { SourceApp } from '@prisma/client';

/**
 * Belden Super Admin only (org.manage) — see docs/architecture/02-assumptions.md #1: the MVP
 * pilot runs a single operating Organization, so this module exists mainly to prove the
 * pattern and to make the "many organizations" data model real, not aspirational.
 */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.prisma.organization.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'asc' } });
  }

  async findOne(id: string) {
    const org = await this.prisma.organization.findFirst({ where: { id, deletedAt: null } });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async create(principal: AuthenticatedPrincipal, dto: CreateOrganizationDto, sourceApp: SourceApp) {
    const org = await this.prisma.organization.create({ data: dto });
    await this.audit.log({
      userId: principal.userId,
      organizationId: org.id,
      action: 'org.created',
      entityType: 'Organization',
      entityId: org.id,
      newValue: dto,
      sourceApp,
    });
    return org;
  }
}
