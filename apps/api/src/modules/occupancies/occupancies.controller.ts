import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Minimal read-only "my units" lookup so the resident-mobile new-request form can resolve its
 * own unitId without a resident ever supplying one (brief's own-data-only pattern — see
 * RequestsService.visibilityWhere for the equivalent on Requests). The full Occupancies CRUD
 * (docs/api/endpoint-catalogue.md's "Residents & Occupancies" section — linking/ending
 * occupancies) is a Buildings/Units/Residents management module, out of Phase 3's scope.
 */
@ApiTags('occupancies')
@ApiBearerAuth()
@Controller('occupancies')
export class OccupanciesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  @ApiOperation({ summary: "List the caller's own active occupancies (unit + building)" })
  async mine(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.prisma.occupancy.findMany({
      where: { residentUserId: principal.userId, status: 'ACTIVE' },
      orderBy: { startDate: 'desc' },
      include: { unit: { include: { floor: { include: { building: true } } } } },
    });
  }
}
