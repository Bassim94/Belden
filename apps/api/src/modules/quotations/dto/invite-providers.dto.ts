import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsUUID } from 'class-validator';

export class InviteProvidersDto {
  @ApiProperty({ type: [String], description: 'ServiceProvider ids to invite for a quotation' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  serviceProviderIds!: string[];
}
