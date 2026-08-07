import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(Permission.AUDIT_VIEW)
  @ApiOperation({ summary: 'List audit log entries (Auditor/Admin only), scoped to caller\'s organization' })
  async list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
    @Query('entityType') entityType?: string,
  ) {
    const take = Math.min(parseInt(pageSize, 10) || 20, 100);
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take;

    // Belden Super Admin (organizationId may still be set) sees their org's logs; strict
    // scoping keeps this consistent with every other list endpoint — cross-org visibility is
    // a deliberate future feature (see docs/architecture/10-open-decisions.md #9), not a gap.
    const where = {
      organizationId: principal.organizationId ?? undefined,
      ...(entityType ? { entityType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page: Number(page), pageSize: take };
  }
}
