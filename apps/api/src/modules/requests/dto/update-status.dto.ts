import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { RequestStatus } from '@prisma/client';

export class UpdateStatusDto {
  @ApiProperty({ enum: RequestStatus })
  @IsIn(Object.values(RequestStatus))
  toStatus!: RequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ description: 'Required when toStatus=REJECTED' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  rejectionReason?: string;

  @ApiPropertyOptional({ description: 'Required when toStatus=ESCALATED' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  escalationReason?: string;

  @ApiPropertyOptional({ description: 'Required when toStatus=CANCELLED' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cancellationReason?: string;
}
