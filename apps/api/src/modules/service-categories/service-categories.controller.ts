import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Read-only catalog lookup (docs/api/endpoint-catalogue.md's "Service Taxonomy" section) — no
 * @RequirePermissions here: any authenticated user may read the category list (needed by the
 * resident-mobile new-request form's category picker), same as any reference/lookup data.
 */
@ApiTags('service-categories')
@ApiBearerAuth()
@Controller('service-categories')
export class ServiceCategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List active service categories (for request-creation pickers)' })
  list() {
    return this.prisma.serviceCategory.findMany({
      where: { deletedAt: null },
      orderBy: { nameEn: 'asc' },
      select: { id: true, key: true, nameEn: true, nameAr: true, parentId: true },
    });
  }
}
