import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RequestSource, SourceApp } from '@prisma/client';
import { normalizeSaudiMobile } from '@belden/validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestsService } from '../requests/requests.service';
import { QuotationsService } from '../quotations/quotations.service';
import { AppointmentsService } from '../scheduling/appointments.service';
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
    private readonly quotationsService: QuotationsService,
    private readonly appointmentsService: AppointmentsService,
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

    const request = await this.requestsService.createRequestRecord({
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

    // "Clear" request = confidently classified (a real keyword matched, not the GENERAL
    // fallback). Only then do we even look for a provider willing to auto-dispatch it.
    if (classification.matchedKeyword) {
      await this.tryAutoDispatch(request, category.id);
    }
  }

  /**
   * Best-effort: finds a provider that has opted into auto-dispatch for this category (a
   * configured ProviderCategory.standardRateAmount) and, if one exists, auto-quotes, auto-
   * approves and auto-proposes a visit time for it. Any failure here must never break WhatsApp
   * intake itself — the ticket is already created and that's the part that must always succeed;
   * worst case, it just sits for ops to triage manually, exactly as it would without this.
   */
  private async tryAutoDispatch(
    request: { id: string; requestNumber: string; organizationId: string; propertyManagerId: string },
    serviceCategoryId: string,
  ): Promise<void> {
    try {
      const providerCategory = await this.prisma.providerCategory.findFirst({
        where: {
          serviceCategoryId,
          standardRateAmount: { not: null },
          serviceProvider: { organizationId: request.organizationId, status: 'APPROVED', deletedAt: null },
        },
        orderBy: { id: 'asc' },
      });
      if (!providerCategory || providerCategory.standardRateAmount == null) return;

      const dispatched = await this.quotationsService.autoDispatchQuotation(
        request,
        providerCategory.serviceProviderId,
        providerCategory.standardRateAmount,
      );
      if (!dispatched) return;

      await this.appointmentsService.autoProposeAndPmConfirm(request.id);
    } catch (error) {
      this.logger.warn(
        `Auto-dispatch failed for request ${request.id} — falling back to manual triage: ${(error as Error).message}`,
      );
    }
  }
}
