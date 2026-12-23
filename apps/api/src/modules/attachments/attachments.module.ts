import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RequestsModule } from '../requests/requests.module';
import { WorkOrdersModule } from '../work-orders/work-orders.module';
import { StorageModule } from './storage/storage.module';
import { AttachmentsController } from './attachments.controller';
import { WorkOrderAttachmentsController } from './work-order-attachments.controller';
import { AttachmentsService } from './attachments.service';

@Module({
  imports: [AuditModule, RequestsModule, WorkOrdersModule, StorageModule],
  controllers: [AttachmentsController, WorkOrderAttachmentsController],
  providers: [AttachmentsService],
  exports: [AttachmentsService],
})
export class AttachmentsModule {}
