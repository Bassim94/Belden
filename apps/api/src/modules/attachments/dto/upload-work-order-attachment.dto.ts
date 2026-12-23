import { ApiProperty } from '@nestjs/swagger';
import { AttachmentStage } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UploadWorkOrderAttachmentDto {
  @ApiProperty({ enum: AttachmentStage })
  @IsEnum(AttachmentStage)
  stage!: AttachmentStage;
}
