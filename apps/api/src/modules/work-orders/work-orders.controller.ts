import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { WorkOrderStatus } from '@prisma/client';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { WorkOrdersService } from './work-orders.service';
import { AssignTechnicianDto } from './dto/assign-technician.dto';
import { ChangeWorkOrderStatusDto } from './dto/change-work-order-status.dto';
import { AddMaterialDto } from './dto/add-material.dto';
import { RequestReworkDto } from './dto/request-rework.dto';
import { RateWorkOrderDto } from './dto/rate-work-order.dto';

@ApiTags('work-orders')
@ApiBearerAuth()
@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrders: WorkOrdersService) {}

  @Get()
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'List work orders visible to the signed-in principal' })
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('status') status?: WorkOrderStatus,
    @Query('serviceProviderId') serviceProviderId?: string,
  ) {
    return this.workOrders.list(principal, { status, serviceProviderId });
  }

  @Get(':id')
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'Get a single work order' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.workOrders.findOne(principal, id);
  }

  @Post(':id/assign-technician')
  @RequirePermissions(Permission.WORKORDER_ASSIGN)
  @ApiOperation({ summary: 'Assign a technician to this work order' })
  assignTechnician(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: AssignTechnicianDto,
    @Req() req: Request,
  ) {
    return this.workOrders.assignTechnician(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/status')
  @RequirePermissions(Permission.WORKORDER_UPDATE)
  @ApiOperation({ summary: 'Advance a work order through its lifecycle (dispatch, check in, start, complete, ...)' })
  changeStatus(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: ChangeWorkOrderStatusDto,
    @Req() req: Request,
  ) {
    return this.workOrders.changeStatus(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/materials')
  @RequirePermissions(Permission.WORKORDER_UPDATE)
  @ApiOperation({ summary: 'Add a material line item to a work order' })
  addMaterial(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Body() dto: AddMaterialDto) {
    return this.workOrders.addMaterial(principal, id, dto);
  }

  @Post(':id/confirm')
  @RequirePermissions(Permission.SCHEDULE_CONFIRM)
  @ApiOperation({ summary: 'Resident confirms the completed work' })
  confirm(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Req() req: Request) {
    return this.workOrders.confirmCompletion(principal, id, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/rework')
  @RequirePermissions(Permission.SCHEDULE_CONFIRM)
  @ApiOperation({ summary: 'Resident requests rework on the completed job' })
  requestRework(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RequestReworkDto,
    @Req() req: Request,
  ) {
    return this.workOrders.requestRework(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/ratings')
  @RequirePermissions(Permission.RATING_SUBMIT)
  @ApiOperation({ summary: 'Resident rates the closed work order' })
  rate(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Body() dto: RateWorkOrderDto) {
    return this.workOrders.rate(principal, id, dto);
  }
}
