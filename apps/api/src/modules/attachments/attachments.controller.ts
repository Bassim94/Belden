import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveSourceApp } from '../../common/utils/source-app.util';
import { AttachmentsService } from './attachments.service';

// Mirrors STORAGE_MAX_UPLOAD_BYTES's default (apps/api/.env.example) — Multer needs this at
// decoration time, so it can't read ConfigService; AttachmentsService re-checks it from config
// for the single source of truth to matter at runtime.
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

@ApiTags('attachments')
@ApiBearerAuth()
@Controller('requests/:requestId/attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post()
  @RequirePermissions(Permission.REQUEST_UPDATE)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a photo, video or PDF to a request (residents may upload to their own)' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async upload(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    if (!file) throw new BadRequestException('No file provided (field name must be "file")');
    return this.attachmentsService.uploadForRequest(
      principal,
      requestId,
      { originalName: file.originalname, mimeType: file.mimetype, buffer: file.buffer, sizeBytes: file.size },
      resolveSourceApp(req),
    );
  }

  @Get()
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'List attachments on a request' })
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Param('requestId') requestId: string) {
    return this.attachmentsService.listForRequest(principal, requestId);
  }

  @Get(':attachmentId')
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'Download an attachment' })
  async download(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { attachment, buffer } = await this.attachmentsService.downloadForRequest(
      principal,
      requestId,
      attachmentId,
    );
    res.set({
      'Content-Type': attachment.mimeType,
      'Content-Disposition': `inline; filename="${encodeURIComponent(attachment.fileName)}"`,
    });
    return new StreamableFile(buffer);
  }
}
