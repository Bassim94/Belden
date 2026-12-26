import { ApiPropertyOptional } from '@nestjs/swagger';
import { RequestPriority } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateSlaPolicyDto {
  @ApiPropertyOptional({ description: 'Most specific scope — a contract this policy governs' })
  @IsOptional()
  @IsUUID()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  propertyManagerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  buildingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  serviceCategoryId?: string;

  @ApiPropertyOptional({ enum: RequestPriority })
  @IsOptional()
  @IsEnum(RequestPriority)
  priority?: RequestPriority;

  @ApiPropertyOptional({ description: 'Minutes to first staff response, from submission' })
  @IsOptional()
  @IsInt()
  @Min(1)
  firstResponseMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  responseMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quotationRequestMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quotationReceivedMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quotationApprovalMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  providerAssignmentMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  schedulingMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  arrivalMinutes?: number;

  @ApiPropertyOptional({ description: 'Minutes to overall resolution, from submission' })
  @IsOptional()
  @IsInt()
  @Min(1)
  resolutionMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  closureMinutes?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 80 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  warningThresholdPct?: number;
}
