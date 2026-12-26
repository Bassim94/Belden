import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Min, MaxLength } from 'class-validator';

export class RecordPaymentDto {
  @ApiProperty({ description: 'Minor units (halalas)' })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiProperty()
  @IsDateString()
  paidAt!: string;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.BANK_TRANSFER })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;
}
