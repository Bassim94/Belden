import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RequestsModule } from '../requests/requests.module';
import { WorkOrdersModule } from '../work-orders/work-orders.module';
import { AppointmentsController, RequestAppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';

@Module({
  imports: [AuditModule, RequestsModule, WorkOrdersModule],
  controllers: [RequestAppointmentsController, AppointmentsController],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class SchedulingModule {}
