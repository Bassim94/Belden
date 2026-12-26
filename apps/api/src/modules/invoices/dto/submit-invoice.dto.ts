import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

export class SubmitInvoiceDto {
  @ApiProperty()
  @IsUUID()
  workOrderId!: string;

  @ApiProperty({ description: 'Minor units (halalas)' })
  @IsInt()
  @Min(0)
  labourAmount!: number;

  @ApiPropertyOptional({ description: 'Minor units (halalas)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  materialAmount?: number;

  @ApiPropertyOptional({ description: 'Minor units (halalas)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  otherCosts?: number;

  @ApiProperty()
  @IsDateString()
  dueDate!: string;
}
