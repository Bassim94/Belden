import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveSourceApp } from '../../common/utils/source-app.util';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AssignRoleDto } from './dto/assign-role.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'List users in the caller\'s organization' })
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
  ) {
    return this.usersService.list(principal, parseInt(page, 10), parseInt(pageSize, 10));
  }

  @Get(':id')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Get a single user by id (tenant-scoped)' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.usersService.findByIdScoped(principal, id);
  }

  @Post()
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Create a user in the caller\'s organization' })
  create(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: CreateUserDto, @Req() req: Request) {
    return this.usersService.create(principal, dto, resolveSourceApp(req));
  }

  @Patch(':id')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Update a user' })
  update(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: Request,
  ) {
    return this.usersService.update(principal, id, dto, resolveSourceApp(req));
  }

  @Delete(':id')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Deactivate (soft-delete) a user' })
  deactivate(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Req() req: Request) {
    return this.usersService.deactivate(principal, id, resolveSourceApp(req));
  }

  @Post(':id/roles')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Assign a role (with scope) to a user' })
  assignRole(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: AssignRoleDto,
    @Req() req: Request,
  ) {
    return this.usersService.assignRole(principal, id, dto, resolveSourceApp(req));
  }

  @Delete(':id/roles/:userRoleId')
  @RequirePermissions(Permission.USER_MANAGE)
  @ApiOperation({ summary: 'Revoke a role assignment from a user' })
  revokeRole(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Param('userRoleId') userRoleId: string,
    @Req() req: Request,
  ) {
    return this.usersService.revokeRole(principal, id, userRoleId, resolveSourceApp(req));
  }
}
