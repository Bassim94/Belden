import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RequestsModule } from '../requests/requests.module';
import { WorkOrdersModule } from '../work-orders/work-orders.module';
import {
  QuotationApprovalsController,
  QuotationRequestsController,
  QuotationsController,
  RequestQuotationsController,
} from './quotations.controller';
import { QuotationsService } from './quotations.service';

@Module({
  imports: [AuditModule, RequestsModule, WorkOrdersModule],
  // QuotationApprovalsController's static `quotations/pending-approvals` route must be
  // registered before QuotationsController's `quotations/:id` so it isn't swallowed as an id.
  controllers: [
    RequestQuotationsController,
    QuotationRequestsController,
    QuotationApprovalsController,
    QuotationsController,
  ],
  providers: [QuotationsService],
  exports: [QuotationsService],
})
export class QuotationsModule {}
