import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RequestsModule } from '../requests/requests.module';
import { QuotationsModule } from '../quotations/quotations.module';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { WhatsappIntakeController } from './whatsapp-intake.controller';
import { WhatsappIntakeService } from './whatsapp-intake.service';

@Module({
  imports: [AuditModule, RequestsModule, QuotationsModule, SchedulingModule],
  controllers: [WhatsappIntakeController],
  providers: [WhatsappIntakeService],
})
export class WhatsappIntakeModule {}
