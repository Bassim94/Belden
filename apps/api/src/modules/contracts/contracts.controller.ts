import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ContractStatus } from '@prisma/client';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { ContractsService } from './contracts.service';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractStatusDto } from './dto/update-contract-status.dto';

@ApiTags('contracts')
@ApiBearerAuth()
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  @RequirePermissions(Permission.CONTRACT_VIEW)
  @ApiOperation({ summary: 'List contracts visible to the signed-in principal' })
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Query('status') status?: ContractStatus) {
    return this.contracts.list(principal, { status });
  }

  @Get(':id')
  @RequirePermissions(Permission.CONTRACT_VIEW)
  @ApiOperation({ summary: 'Get a single contract' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.contracts.findOne(principal, id);
  }

  @Post()
  @RequirePermissions(Permission.CONTRACT_MANAGE)
  @ApiOperation({ summary: 'Create a contract, optionally linking buildings/service categories up front' })
  create(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: CreateContractDto, @Req() req: Request) {
    return this.contracts.create(principal, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Patch(':id/status')
  @RequirePermissions(Permission.CONTRACT_MANAGE)
  @ApiOperation({ summary: 'Transition a contract through DRAFT/ACTIVE/EXPIRING/EXPIRED/TERMINATED' })
  updateStatus(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateContractStatusDto,
    @Req() req: Request,
  ) {
    return this.contracts.updateStatus(principal, id, dto.status, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('expiry-sweep')
  @RequirePermissions(Permission.CONTRACT_MANAGE)
  @ApiOperation({ summary: 'Manually trigger the contract expiry sweep (also runs daily)' })
  sweep() {
    return this.contracts.sweepExpiring();
  }
}
