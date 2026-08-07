import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';

@ApiTags('roles')
@ApiBearerAuth()
@Controller()
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('roles')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'List system role templates + this organization\'s custom roles' })
  listRoles(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.rolesService.list(principal);
  }

  @Post('roles')
  @RequirePermissions(Permission.ROLE_MANAGE)
  @ApiOperation({ summary: 'Create a custom role scoped to the caller\'s organization' })
  createRole(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: CreateRoleDto) {
    return this.rolesService.create(principal, dto);
  }

  @Patch('roles/:id/permissions')
  @RequirePermissions(Permission.ROLE_MANAGE)
  @ApiOperation({ summary: 'Replace the permission set of a custom (non-system) role' })
  updatePermissions(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body('permissionKeys') permissionKeys: string[],
  ) {
    return this.rolesService.updatePermissions(principal, id, permissionKeys);
  }

  @Get('permissions')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'List all permission keys known to the system' })
  listPermissions() {
    return this.rolesService.listPermissions();
  }
}
