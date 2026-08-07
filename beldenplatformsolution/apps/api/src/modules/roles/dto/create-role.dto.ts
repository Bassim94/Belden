import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString, MinLength } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'BUILDING_CONCIERGE' })
  @IsString()
  @MinLength(2)
  key!: string;

  @ApiProperty()
  @IsString()
  nameEn!: string;

  @ApiProperty()
  @IsString()
  nameAr!: string;

  @ApiProperty({ type: [String], description: 'permission.key values to grant' })
  @IsArray()
  @ArrayMinSize(0)
  permissionKeys!: string[];
}
