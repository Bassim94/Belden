import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginPasswordDto {
  @ApiProperty({ example: 'ops.agent@belden.example' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Str0ngPassw0rd!' })
  @IsString()
  @MinLength(8)
  password!: string;
}
