import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class ProposeAppointmentDto {
  @ApiProperty()
  @IsDateString()
  proposedStart!: string;

  @ApiProperty()
  @IsDateString()
  proposedEnd!: string;
}
