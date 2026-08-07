import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UpdateUserDto } from './dto/update-user.dto';
import type { AssignRoleDto } from './dto/assign-role.dto';
import { SourceApp } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * MVP tenant scoping: every list/read is confined to the caller's own organization. There is
   * no cross-organization listing yet (see docs/architecture/10-open-decisions.md #9) — a
   * user with organizationId=null (should not normally happen post-seed) sees nothing, which
   * is the safe default rather than accidentally seeing everything.
   */
  async list(principal: AuthenticatedPrincipal, page = 1, pageSize = 20) {
    const take = Math.min(pageSize, 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const where = { organizationId: principal.organizationId, deletedAt: null };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.user.count({ where }),
    ]);

    return { items: items.map(this.toSafeUser), total, page, pageSize: take };
  }

  async findByIdScoped(principal: AuthenticatedPrincipal, id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, organizationId: principal.organizationId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.toSafeUser(user);
  }

  async create(principal: AuthenticatedPrincipal, dto: CreateUserDto, sourceApp: SourceApp) {
    if (!dto.email && !dto.phone) {
      throw new ConflictException('At least one of email or phone is required');
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : null;

    const user = await this.prisma.user.create({
      data: {
        organizationId: principal.organizationId,
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
        preferredLocale: dto.preferredLocale ?? 'en',
      },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'user.created',
      entityType: 'User',
      entityId: user.id,
      newValue: { email: user.email, phone: user.phone, fullName: user.fullName },
      sourceApp,
    });

    return this.toSafeUser(user);
  }

  async update(principal: AuthenticatedPrincipal, id: string, dto: UpdateUserDto, sourceApp: SourceApp) {
    const existing = await this.prisma.user.findFirst({
      where: { id, organizationId: principal.organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({ where: { id }, data: dto });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'user.updated',
      entityType: 'User',
      entityId: id,
      previousValue: { fullName: existing.fullName, status: existing.status },
      newValue: dto,
      sourceApp,
    });

    return this.toSafeUser(updated);
  }

  async deactivate(principal: AuthenticatedPrincipal, id: string, sourceApp: SourceApp) {
    const existing = await this.prisma.user.findFirst({
      where: { id, organizationId: principal.organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id },
      data: { status: 'DEACTIVATED', deletedAt: new Date() },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'user.deactivated',
      entityType: 'User',
      entityId: id,
      sourceApp,
    });
  }

  async assignRole(principal: AuthenticatedPrincipal, userId: string, dto: AssignRoleDto, sourceApp: SourceApp) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: principal.organizationId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');

    const role = await this.prisma.role.findFirst({
      where: { id: dto.roleId, OR: [{ organizationId: principal.organizationId }, { organizationId: null }] },
    });
    if (!role) throw new NotFoundException('Role not found');

    const userRole = await this.prisma.userRole.create({
      data: { userId, roleId: dto.roleId, scopeType: dto.scopeType, scopeId: dto.scopeId },
    });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'user.role_assigned',
      entityType: 'User',
      entityId: userId,
      newValue: { roleKey: role.key, scopeType: dto.scopeType, scopeId: dto.scopeId },
      sourceApp,
    });

    return userRole;
  }

  async revokeRole(principal: AuthenticatedPrincipal, userId: string, userRoleId: string, sourceApp: SourceApp) {
    const userRole = await this.prisma.userRole.findFirst({
      where: { id: userRoleId, userId },
    });
    if (!userRole) throw new NotFoundException('Role assignment not found');

    await this.prisma.userRole.delete({ where: { id: userRoleId } });

    await this.audit.log({
      userId: principal.userId,
      organizationId: principal.organizationId,
      action: 'user.role_revoked',
      entityType: 'User',
      entityId: userId,
      previousValue: { userRoleId },
      sourceApp,
    });
  }

  /** Strips fields that must never leave the API (brief §19). */
  private toSafeUser<T extends { passwordHash: string | null }>(user: T): Omit<T, 'passwordHash'> {
    const { passwordHash: _passwordHash, ...safe } = user;
    return safe;
  }
}
