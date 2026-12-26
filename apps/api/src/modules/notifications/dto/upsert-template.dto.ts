import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Locale, NotificationChannel } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpsertNotificationTemplateDto {
  @ApiProperty({ example: 'REQUEST_STATUS_CHANGED' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  eventType!: string;

  @ApiProperty({ enum: Locale })
  @IsEnum(Locale)
  locale!: Locale;

  @ApiProperty({ enum: NotificationChannel })
  @IsEnum(NotificationChannel)
  channel!: NotificationChannel;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @ApiProperty({ maxLength: 2000, description: 'Supports {{placeholder}} interpolation' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}
