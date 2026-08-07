import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { UserRoleScopeType } from '@prisma/client';

export class AssignRoleDto {
  @ApiProperty({ description: 'role.id to assign' })
  @IsUUID()
  roleId!: string;

  @ApiProperty({ enum: UserRoleScopeType })
  @IsIn(Object.values(UserRoleScopeType))
  scopeType!: UserRoleScopeType;

  @ApiPropertyOptional({ description: 'id of the scope_type entity, e.g. a Building id' })
  @IsOptional()
  @IsString()
  scopeId?: string;
}
