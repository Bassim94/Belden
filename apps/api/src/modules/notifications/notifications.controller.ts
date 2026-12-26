import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { NotificationsService } from './notifications.service';
import { UpsertNotificationTemplateDto } from './dto/upsert-template.dto';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "The signed-in principal's own notification inbox" })
  listMine(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('unread') unread?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.notifications.listMine(
      principal,
      unread === 'true',
      page ? Number(page) : undefined,
      pageSize ? Number(pageSize) : undefined,
    );
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one of my own notifications as read' })
  markRead(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.notifications.markRead(principal, id);
  }
}

@ApiTags('notification-templates')
@ApiBearerAuth()
@Controller('notification-templates')
export class NotificationTemplatesController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @RequirePermissions(Permission.CONFIG_MANAGE)
  @ApiOperation({ summary: 'List notification templates' })
  list() {
    return this.notifications.listTemplates();
  }

  @Post()
  @RequirePermissions(Permission.CONFIG_MANAGE)
  @ApiOperation({ summary: 'Create or update a notification template (eventType, locale, channel triple)' })
  upsert(@Body() dto: UpsertNotificationTemplateDto) {
    return this.notifications.upsertTemplate(dto);
  }
}
