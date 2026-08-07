import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RequestOtpDto {
  @ApiProperty({ description: 'Email or mobile number to send the OTP to', example: '+966501234567' })
  @IsString()
  @MinLength(3)
  identifier!: string;
}
