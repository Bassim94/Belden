import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContractCounterpartyType, ContractType } from '@prisma/client';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateContractDto {
  @ApiProperty({ enum: ContractType })
  @IsEnum(ContractType)
  contractType!: ContractType;

  @ApiProperty({ enum: ContractCounterpartyType })
  @IsEnum(ContractCounterpartyType)
  counterpartyType!: ContractCounterpartyType;

  @ApiProperty({ description: 'PropertyManager.id or ServiceProvider.id, per counterpartyType' })
  @IsUUID()
  counterpartyId!: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  renewalDate?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedServices?: string[];

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionPercentage?: number;

  @ApiPropertyOptional({ description: 'Minor units (halalas)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  fixedMonthlyFee?: number;

  @ApiPropertyOptional({ description: 'Minor units (halalas)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  transactionFee?: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  paymentTerms?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ type: [String], description: 'Buildings this contract covers' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  buildingIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Service categories this contract covers' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceCategoryIds?: string[];
}
