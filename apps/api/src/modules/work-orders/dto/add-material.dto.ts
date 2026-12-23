import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsPositive, IsString, Min, MaxLength } from 'class-validator';

export class AddMaterialDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ minimum: 0.01 })
  @IsNumber()
  @IsPositive()
  quantity!: number;

  @ApiProperty({ maxLength: 50 })
  @IsString()
  @MaxLength(50)
  unit!: string;

  /** Minor units (halalas; 100 = 1 SAR), matching Quotation's cost fields. */
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  unitCost?: number;
}
