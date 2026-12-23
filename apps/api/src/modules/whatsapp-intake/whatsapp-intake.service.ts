import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RequestSource, SourceApp } from '@prisma/client';
import { normalizeSaudiMobile } from '@belden/validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestsService } from '../requests/requests.service';
import { classifyMessage, FALLBACK_CATEGORY_KEY } from './classification-rules';
import type { AppConfig } from '../../config/configuration';
import type { WhatsappWebhookPayload } from './whatsapp-webhook-payload.interface';

@Injectable()
export class WhatsappIntakeService {
  private readonly logger = new Logger(WhatsappIntakeService.name);

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly requestsService: RequestsService,
  ) {}

  /** GET /webhook verification handshake — see Meta's Cloud API webhook setup docs. */
  verifyHandshake(mode: string | undefined, token: string | undefined): boolean {
    const expected = this.config.get('whatsapp.verifyToken', { infer: true });
    if (!expected) {
      this.logger.warn('WHATSAPP_VERIFY_TOKEN not set — rejecting handshake (configure it to go live)');
      return false;
    }
    return mode === 'subscribe' && token === expected;
  }

  /**
   * Verifies X-Hub-Signature-256 over the *raw* body bytes (main.ts enables `rawBody: true` for
   * exactly this). With no app secret configured, logs a warning and allows the request through
   * — matches the product decision to build the pipeline now and attach real credentials later.
   */
  verifySignature(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
    const secret = this.config.get('whatsapp.appSecret', { infer: true });
    if (!secret) {
      this.logger.warn('WHATSAPP_APP_SECRET not set — skipping signature verification (dev mode)');
      return true;
    }
    if (!rawBody || !signatureHeader?.startsWith('sha256=')) return false;

    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const provided = signatureHeader.slice('sha256='.length);
    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (expectedBuf.length !== providedBuf.length) return false;
    return timingSafeEqual(expectedBuf, providedBuf);
  }

  async handlePayload(payload: WhatsappWebhookPayload, ipAddress: string | null): Promise<void> {
    const messages = (payload.entry ?? []).flatMap((entry) =>
      (entry.changes ?? []).flatMap((change) => change.value?.messages ?? []),
    );

    for (const message of messages) {
      if (message.type !== 'text' || !message.text?.body || !message.from) continue;
      await this.handleTextMessage(message.from, message.text.body, ipAddress);
    }
  }

  private async handleTextMessage(fromPhone: string, body: string, ipAddress: string | null): Promise<void> {
    const phone = normalizeSaudiMobile(fromPhone);

    const resident = await this.prisma.user.findFirst({ where: { phone, deletedAt: null } });
    const occupancy = resident
      ? await this.prisma.occupancy.findFirst({
          where: { residentUserId: resident.id, status: 'ACTIVE' },
          orderBy: { startDate: 'desc' },
        })
      : null;

    if (!resident || !occupancy || !resident.organizationId) {
      await this.audit.log({
        userId: null,
        organizationId: null,
        action: 'whatsapp.unrecognized_sender',
        entityType: 'whatsapp_message',
        entityId: phone,
        newValue: { phone, bodyPreview: body.slice(0, 120) },
        ipAddress,
        sourceApp: SourceApp.WHATSAPP,
      });
      this.logger.log(`Ignoring WhatsApp message from unrecognized/inactive sender ${phone}`);
      return;
    }

    const classification = classifyMessage(body);
    const category =
      (await this.prisma.serviceCategory.findUnique({ where: { key: classification.categoryKey } })) ??
      (await this.prisma.serviceCategory.findUnique({ where: { key: FALLBACK_CATEGORY_KEY } }));
    if (!category) {
      this.logger.error('No service categories seeded — cannot create request from WhatsApp message');
      return;
    }

    await this.requestsService.createRequestRecord({
      organizationId: resident.organizationId,
      unitId: occupancy.unitId,
      residentUserId: resident.id,
      serviceCategoryId: category.id,
      title: body.slice(0, 80),
      description: body,
      priority: classification.priority,
      source: RequestSource.WHATSAPP,
      contactPhone: phone,
      internalNotes: classification.matchedKeyword
        ? `Auto-classified via WhatsApp keyword rule: matched "${classification.matchedKeyword}" → ${category.key}`
        : `Auto-classified via WhatsApp: no keyword matched, defaulted to ${category.key}`,
      sourceApp: SourceApp.WHATSAPP,
      actorUserId: null,
      ipAddress,
    });
  }
}
