import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * All cost fields are integer minor units (halalas; 100 = 1 SAR) — never floats, to avoid
 * rounding drift. The server computes subtotal/vatAmount/totalAmount itself (see
 * QuotationsService.computeTotals); none of those are accepted from the client.
 */
export class SubmitQuotationDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  labourCost!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  materialCost!: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  transportationCost?: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  additionalCost?: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100, default: 15, description: 'VAT %, e.g. 15' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  vatPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  estimatedDurationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  proposedAppointmentDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  scopeOfWork?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  exclusions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  warrantyPeriodDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validityDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  providerNotes?: string;
}
