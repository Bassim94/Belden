import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { AttachmentKind, AttachmentOwnerType, AttachmentStage } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from './storage/storage.service';
import { RequestsService } from '../requests/requests.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { SourceApp } from '@prisma/client';

const ALLOWED_MIME_KINDS: Record<string, AttachmentKind> = {
  'image/jpeg': AttachmentKind.IMAGE,
  'image/png': AttachmentKind.IMAGE,
  'image/webp': AttachmentKind.IMAGE,
  'image/heic': AttachmentKind.IMAGE,
  'video/mp4': AttachmentKind.VIDEO,
  'video/quicktime': AttachmentKind.VIDEO,
  'video/webm': AttachmentKind.VIDEO,
  'application/pdf': AttachmentKind.DOCUMENT,
};

export interface UploadedFileInput {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  sizeBytes: number;
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly requestsService: RequestsService,
    private readonly workOrdersService: WorkOrdersService,
  ) {}

  private resolveKind(mimeType: string): AttachmentKind {
    const kind = ALLOWED_MIME_KINDS[mimeType];
    if (!kind) {
      throw new BadRequestException(
        `Unsupported file type: ${mimeType}. Allowed: photos (jpeg/png/webp/heic), video (mp4/mov/webm), or PDF.`,
      );
    }
    return kind;
  }

  /** Confirms the caller can see this request before touching its attachments. */
  private async assertRequestVisible(principal: AuthenticatedPrincipal, requestId: string): Promise<void> {
    await this.requestsService.findByIdScoped(principal, requestId);
  }

  async uploadForRequest(
    principal: AuthenticatedPrincipal,
    requestId: string,
    file: UploadedFileInput,
    sourceApp: SourceApp,
  ) {
    await this.assertRequestVisible(principal, requestId);

    const kind = this.resolveKind(file.mimeType);
    const ext = extname(file.originalName) || '';
    const fileKey = `requests/${requestId}/${randomUUID()}${ext}`;

    await this.storage.save(fileKey, file.buffer);

    const attachment = await this.prisma.attachment.create({
      data: {
        ownerType: AttachmentOwnerType.REQUEST,
        ownerId: requestId,
        fileKey,
        fileName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: BigInt(file.sizeBytes),
        kind,
        uploadedByUserId: principal.userId,
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'attachment.upload',
      entityType: 'attachment',
      entityId: attachment.id,
      newValue: { requestId, fileName: file.originalName, kind },
      sourceApp,
    });

    return { ...attachment, sizeBytes: attachment.sizeBytes.toString() };
  }

  async listForRequest(principal: AuthenticatedPrincipal, requestId: string) {
    await this.assertRequestVisible(principal, requestId);
    const items = await this.prisma.attachment.findMany({
      where: { ownerType: AttachmentOwnerType.REQUEST, ownerId: requestId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return items.map((a) => ({ ...a, sizeBytes: a.sizeBytes.toString() }));
  }

  async downloadForRequest(principal: AuthenticatedPrincipal, requestId: string, attachmentId: string) {
    await this.assertRequestVisible(principal, requestId);
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, ownerType: AttachmentOwnerType.REQUEST, ownerId: requestId, deletedAt: null },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    const buffer = await this.storage.read(attachment.fileKey);
    return { attachment, buffer };
  }

  async uploadForWorkOrder(
    principal: AuthenticatedPrincipal,
    workOrderId: string,
    file: UploadedFileInput,
    stage: AttachmentStage,
    sourceApp: SourceApp,
  ) {
    await this.workOrdersService.findOne(principal, workOrderId);

    const kind = this.resolveKind(file.mimeType);
    const ext = extname(file.originalName) || '';
    const fileKey = `work-orders/${workOrderId}/${stage.toLowerCase()}/${randomUUID()}${ext}`;

    await this.storage.save(fileKey, file.buffer);

    const attachment = await this.prisma.attachment.create({
      data: {
        ownerType: AttachmentOwnerType.WORK_ORDER,
        ownerId: workOrderId,
        fileKey,
        fileName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: BigInt(file.sizeBytes),
        kind,
        stage,
        uploadedByUserId: principal.userId,
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'attachment.upload',
      entityType: 'attachment',
      entityId: attachment.id,
      newValue: { workOrderId, fileName: file.originalName, kind, stage },
      sourceApp,
    });

    return { ...attachment, sizeBytes: attachment.sizeBytes.toString() };
  }

  async listForWorkOrder(principal: AuthenticatedPrincipal, workOrderId: string) {
    await this.workOrdersService.findOne(principal, workOrderId);
    const items = await this.prisma.attachment.findMany({
      where: { ownerType: AttachmentOwnerType.WORK_ORDER, ownerId: workOrderId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return items.map((a) => ({ ...a, sizeBytes: a.sizeBytes.toString() }));
  }

  async downloadForWorkOrder(principal: AuthenticatedPrincipal, workOrderId: string, attachmentId: string) {
    await this.workOrdersService.findOne(principal, workOrderId);
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, ownerType: AttachmentOwnerType.WORK_ORDER, ownerId: workOrderId, deletedAt: null },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    const buffer = await this.storage.read(attachment.fileKey);
    return { attachment, buffer };
  }
}
