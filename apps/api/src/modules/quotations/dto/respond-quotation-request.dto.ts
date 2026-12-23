import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class RespondQuotationRequestDto {
  @ApiProperty({ description: 'true = provider accepts the invitation, false = declines' })
  @IsBoolean()
  accept!: boolean;
}
