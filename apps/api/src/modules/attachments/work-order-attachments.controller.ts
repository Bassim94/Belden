import {
  BadRequestException,
  Body,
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
import { UploadWorkOrderAttachmentDto } from './dto/upload-work-order-attachment.dto';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

@ApiTags('attachments')
@ApiBearerAuth()
@Controller('work-orders/:workOrderId/attachments')
export class WorkOrderAttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post()
  @RequirePermissions(Permission.WORKORDER_UPDATE)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a before/after photo (or other evidence) to a work order' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async upload(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('workOrderId') workOrderId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadWorkOrderAttachmentDto,
    @Req() req: Request,
  ) {
    if (!file) throw new BadRequestException('No file provided (field name must be "file")');
    return this.attachmentsService.uploadForWorkOrder(
      principal,
      workOrderId,
      { originalName: file.originalname, mimeType: file.mimetype, buffer: file.buffer, sizeBytes: file.size },
      dto.stage,
      resolveSourceApp(req),
    );
  }

  @Get()
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'List attachments on a work order' })
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Param('workOrderId') workOrderId: string) {
    return this.attachmentsService.listForWorkOrder(principal, workOrderId);
  }

  @Get(':attachmentId')
  @RequirePermissions(Permission.REQUEST_READ)
  @ApiOperation({ summary: 'Download a work order attachment' })
  async download(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('workOrderId') workOrderId: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { attachment, buffer } = await this.attachmentsService.downloadForWorkOrder(
      principal,
      workOrderId,
      attachmentId,
    );
    res.set({
      'Content-Type': attachment.mimeType,
      'Content-Disposition': `inline; filename="${encodeURIComponent(attachment.fileName)}"`,
    });
    return new StreamableFile(buffer);
  }
}
