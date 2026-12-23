import { Body, Controller, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { AppointmentsService } from './appointments.service';
import { ProposeAppointmentDto } from './dto/propose-appointment.dto';
import { CancelAppointmentDto } from './dto/cancel-appointment.dto';

@ApiTags('scheduling')
@ApiBearerAuth()
@Controller('requests/:requestId/appointments')
export class RequestAppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post()
  @RequirePermissions(Permission.SCHEDULE_PROPOSE)
  @ApiOperation({ summary: 'Provider proposes a visit slot' })
  propose(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @Body() dto: ProposeAppointmentDto,
    @Req() req: Request,
  ) {
    return this.appointments.proposeAppointment(principal, requestId, dto, resolveSourceApp(req), resolveClientIp(req));
  }
}

@ApiTags('scheduling')
@ApiBearerAuth()
@Controller('appointments/:id')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post('confirm')
  @RequirePermissions(Permission.SCHEDULE_CONFIRM)
  @ApiOperation({ summary: 'Resident or PM confirms a proposed visit slot' })
  confirm(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Req() req: Request) {
    return this.appointments.confirmAppointment(principal, id, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('reschedule')
  @RequirePermissions(Permission.SCHEDULE_PROPOSE)
  @ApiOperation({ summary: 'Provider proposes a new slot for a not-yet-fully-confirmed appointment' })
  reschedule(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: ProposeAppointmentDto,
    @Req() req: Request,
  ) {
    return this.appointments.rescheduleAppointment(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('cancel')
  @RequirePermissions(Permission.SCHEDULE_PROPOSE)
  @ApiOperation({ summary: 'Provider withdraws a not-yet-fully-confirmed appointment' })
  cancel(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: CancelAppointmentDto,
    @Req() req: Request,
  ) {
    return this.appointments.cancelAppointment(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }
}
