import { Module } from '@nestjs/common';
import { NotificationsController, NotificationTemplatesController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController, NotificationTemplatesController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
