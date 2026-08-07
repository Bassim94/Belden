import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateRoleDto } from './dto/create-role.dto';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /** System roles (org-independent templates) plus this organization's custom roles. */
  list(principal: AuthenticatedPrincipal) {
    return this.prisma.role.findMany({
      where: { OR: [{ organizationId: null }, { organizationId: principal.organizationId }] },
      include: { rolePermissions: { include: { permission: true } } },
      orderBy: { isSystem: 'desc' },
    });
  }

  listPermissions() {
    return this.prisma.permission.findMany({ orderBy: { group: 'asc' } });
  }

  async create(principal: AuthenticatedPrincipal, dto: CreateRoleDto) {
    const existing = await this.prisma.role.findFirst({
      where: { key: dto.key, organizationId: principal.organizationId },
    });
    if (existing) throw new ConflictException('A role with this key already exists');

    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: dto.permissionKeys } },
    });

    return this.prisma.role.create({
      data: {
        organizationId: principal.organizationId,
        key: dto.key,
        nameEn: dto.nameEn,
        nameAr: dto.nameAr,
        isSystem: false,
        rolePermissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
      },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }

  async updatePermissions(principal: AuthenticatedPrincipal, roleId: string, permissionKeys: string[]) {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, organizationId: principal.organizationId, isSystem: false },
    });
    if (!role) throw new NotFoundException('Custom role not found (system roles are not editable)');

    const permissions = await this.prisma.permission.findMany({ where: { key: { in: permissionKeys } } });

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId, permissionId: p.id })),
      }),
    ]);

    return this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }
}
