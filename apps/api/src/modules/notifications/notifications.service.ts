import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Locale, NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';

export interface NotifyInput {
  userId: string;
  eventType: string;
  channel?: NotificationChannel;
  locale?: Locale;
  placeholders: Record<string, string>;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

/**
 * Template-driven notification dispatch (brief §Phase 6). IN_APP is the only channel actually
 * surfaced anywhere in this codebase (the inbox endpoints below) — EMAIL/PUSH/SMS/WHATSAPP have
 * no real provider wired up in this environment (same as the WhatsApp intake module's own
 * one-way-only integration), so a non-IN_APP "send" is simulated: the Notification row is still
 * created and marked SENT (so it's visible in audits/tests), and the content is logged instead of
 * actually dispatched. Swapping in a real provider later only touches the one `logger.log` call.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private interpolate(text: string, placeholders: Record<string, string>): string {
    return text.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => placeholders[key] ?? '');
  }

  private async renderTemplate(
    client: Pick<Prisma.TransactionClient, 'notificationTemplate'>,
    eventType: string,
    locale: Locale,
    channel: NotificationChannel,
    placeholders: Record<string, string>,
  ): Promise<{ subject: string | null; body: string }> {
    const template = await client.notificationTemplate.findUnique({
      where: { eventType_locale_channel: { eventType, locale, channel } },
    });
    if (template) {
      return {
        subject: template.subject ? this.interpolate(template.subject, placeholders) : null,
        body: this.interpolate(template.body, placeholders),
      };
    }
    // No template configured for this (event, locale, channel) triple — fall back to a plain,
    // always-correct message rather than silently dropping the notification.
    return { subject: null, body: `${eventType}: ${JSON.stringify(placeholders)}` };
  }

  /** Writes inside the caller's already-open transaction — the hook path (status changes, SLA events). */
  async notifyInTx(tx: Prisma.TransactionClient, input: NotifyInput) {
    const channel = input.channel ?? NotificationChannel.IN_APP;
    const locale = input.locale ?? Locale.en;
    const { subject, body } = await this.renderTemplate(tx, input.eventType, locale, channel, input.placeholders);

    const notification = await tx.notification.create({
      data: {
        userId: input.userId,
        eventType: input.eventType,
        channel,
        payload: { subject, body, ...input.placeholders } as Prisma.InputJsonValue,
        status: NotificationStatus.SENT,
        sentAt: new Date(),
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
      },
    });

    if (channel !== NotificationChannel.IN_APP) {
      this.logger.log(`[simulated ${channel} send] to user ${input.userId}: ${subject ? subject + ' — ' : ''}${body}`);
    }

    return notification;
  }

  /** Standalone variant for callers with no open transaction of their own. */
  async notify(input: NotifyInput) {
    return this.prisma.runInTransaction((tx) => this.notifyInTx(tx, input));
  }

  async listMine(principal: AuthenticatedPrincipal, onlyUnread: boolean, page = 1, pageSize = 20) {
    const take = Math.min(pageSize, 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const where: Prisma.NotificationWhereInput = {
      userId: principal.userId,
      ...(onlyUnread ? { readAt: null } : {}),
    };
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId: principal.userId, readAt: null } }),
    ]);
    return { items, total, page, pageSize: take, unreadCount };
  }

  async markRead(principal: AuthenticatedPrincipal, id: string) {
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Notification not found');
    if (existing.userId !== principal.userId) throw new ForbiddenException('Not your notification');
    if (existing.readAt) return existing;
    return this.prisma.notification.update({
      where: { id },
      data: { status: NotificationStatus.READ, readAt: new Date() },
    });
  }

  // ---- Template management (config.manage — same governance as other system configuration) ----

  async listTemplates() {
    return this.prisma.notificationTemplate.findMany({ orderBy: [{ eventType: 'asc' }, { locale: 'asc' }, { channel: 'asc' }] });
  }

  async upsertTemplate(input: { eventType: string; locale: Locale; channel: NotificationChannel; subject?: string; body: string }) {
    return this.prisma.notificationTemplate.upsert({
      where: { eventType_locale_channel: { eventType: input.eventType, locale: input.locale, channel: input.channel } },
      update: { subject: input.subject, body: input.body },
      create: input,
    });
  }
}
