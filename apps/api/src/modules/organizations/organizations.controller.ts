import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveSourceApp } from '../../common/utils/source-app.util';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  @RequirePermissions(Permission.ORG_MANAGE)
  @ApiOperation({ summary: 'List organizations (Belden Super Admin only)' })
  list() {
    return this.organizationsService.list();
  }

  @Get(':id')
  @RequirePermissions(Permission.ORG_MANAGE)
  @ApiOperation({ summary: 'Get an organization by id' })
  findOne(@Param('id') id: string) {
    return this.organizationsService.findOne(id);
  }

  @Post()
  @RequirePermissions(Permission.ORG_MANAGE)
  @ApiOperation({ summary: 'Create an organization' })
  create(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: CreateOrganizationDto, @Req() req: Request) {
    return this.organizationsService.create(principal, dto, resolveSourceApp(req));
  }
}
