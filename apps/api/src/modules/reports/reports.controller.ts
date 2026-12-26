import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @RequirePermissions(Permission.REPORT_VIEW)
  @ApiOperation({ summary: 'Dashboard summary: requests by status, SLA compliance, contracts expiring soon, open invoices' })
  summary(@CurrentUser() principal: AuthenticatedPrincipal, @Query('sinceDays') sinceDays?: string) {
    return this.reports.summary(principal, sinceDays ? Number(sinceDays) : undefined);
  }

  @Get('export/requests.csv')
  @RequirePermissions(Permission.REPORT_EXPORT)
  @ApiOperation({ summary: 'CSV export of every request visible to the signed-in principal' })
  async exportRequestsCsv(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const csv = await this.reports.exportRequestsCsv(principal);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="requests.csv"',
    });
    return new StreamableFile(Buffer.from(csv, 'utf-8'));
  }
}
