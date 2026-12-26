import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { EscalationStatus } from '@prisma/client';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { SlaService } from './sla.service';
import { CreateSlaPolicyDto } from './dto/create-sla-policy.dto';
import { ResolveEscalationDto } from './dto/resolve-escalation.dto';

@ApiTags('sla')
@ApiBearerAuth()
@Controller('sla')
export class SlaController {
  constructor(private readonly sla: SlaService) {}

  @Get('policies')
  @RequirePermissions(Permission.SLA_MANAGE)
  @ApiOperation({ summary: 'List SLA policies for my organization' })
  listPolicies(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.sla.listPolicies(principal);
  }

  @Post('policies')
  @RequirePermissions(Permission.SLA_MANAGE)
  @ApiOperation({ summary: 'Create an SLA policy (org-wide default, or scoped to a contract/building/PM/category/priority)' })
  createPolicy(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: CreateSlaPolicyDto, @Req() req: Request) {
    return this.sla.createPolicy(principal, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('sweep')
  @RequirePermissions(Permission.SLA_MANAGE)
  @ApiOperation({ summary: 'Manually trigger the SLA warning/breach sweep (also runs on a 5-minute cron)' })
  sweep() {
    return this.sla.sweepBreaches();
  }

  @Get('escalations')
  @RequirePermissions(Permission.SLA_MANAGE)
  @ApiOperation({ summary: 'List escalations for my organization' })
  listEscalations(@CurrentUser() principal: AuthenticatedPrincipal, @Query('status') status?: EscalationStatus) {
    return this.sla.listEscalations(principal, status);
  }

  @Patch('escalations/:id/resolve')
  @RequirePermissions(Permission.SLA_MANAGE)
  @ApiOperation({ summary: 'Resolve an escalation' })
  resolveEscalation(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: ResolveEscalationDto,
    @Req() req: Request,
  ) {
    return this.sla.resolveEscalation(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }
}
