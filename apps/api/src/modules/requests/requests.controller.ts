import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequestPriority, RequestStatus } from '@prisma/client';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { RequestsService } from './requests.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { UpdateStatusDto } from './dto/update-status.dto';

@ApiTags('requests')
@ApiBearerAuth()
@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Get()
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'List maintenance requests (tenant + role scoped)' })
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
    @Query('status') status?: RequestStatus,
    @Query('priority') priority?: RequestPriority,
    @Query('buildingId') buildingId?: string,
    @Query('serviceCategoryId') serviceCategoryId?: string,
    @Query('search') search?: string,
  ) {
    return this.requestsService.list(
      principal,
      { status, priority, buildingId, serviceCategoryId, search },
      parseInt(page, 10),
      parseInt(pageSize, 10),
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'Get a single request, incl. its status history' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.requestsService.findByIdScoped(principal, id);
  }

  @Post()
  @RequirePermissions(Permission.REQUEST_CREATE)
  @ApiOperation({ summary: 'Create a maintenance request' })
  create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: CreateRequestDto,
    @Req() req: Request,
  ) {
    return this.requestsService.create(principal, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Patch(':id')
  @RequirePermissions(Permission.REQUEST_UPDATE)
  @ApiOperation({ summary: 'Update request metadata (not status — see /status)' })
  update(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateRequestDto,
    @Req() req: Request,
  ) {
    return this.requestsService.update(principal, id, dto, resolveSourceApp(req));
  }

  // Floor permission only — the real, transition-specific permission (which may be
  // REQUEST_CANCEL rather than REQUEST_UPDATE) is enforced inside the service via
  // getManualTransitionRule(). Every role in the current matrix that holds REQUEST_CANCEL also
  // holds REQUEST_UPDATE, so this floor never over-admits; if a future role breaks that
  // assumption, drop this decorator and rely solely on the service-level check.
  @Patch(':id/status')
  @RequirePermissions(Permission.REQUEST_UPDATE)
  @ApiOperation({ summary: 'Transition a request to a new status (matrix-enforced)' })
  updateStatus(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @Req() req: Request,
  ) {
    return this.requestsService.updateStatus(
      principal,
      id,
      dto,
      resolveSourceApp(req),
      resolveClientIp(req),
    );
  }
}
