import { Injectable, UnauthorizedException } from '@nestjs/common';
import { DEFAULT_ROLE_PERMISSIONS, type Permission, type SystemRoleKey } from '@belden/shared-types';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuthenticatedPrincipal, PrincipalRoleAssignment } from '../../../common/types/authenticated-principal';

/**
 * Resolves the full authorization context for a user id from the database — the single place
 * that turns "who is this" into "what can they touch." Used by JwtStrategy on every request
 * and by AuthService right after login. Deliberately re-reads the DB each call rather than
 * trusting anything in the JWT payload beyond the user id, so role/permission changes take
 * effect immediately without waiting for token expiry.
 */
@Injectable()
export class PrincipalResolverService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(userId: string): Promise<AuthenticatedPrincipal> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { userRoles: { include: { role: { include: { rolePermissions: { include: { permission: true } } } } } } },
    });

    if (!user || user.status !== 'ACTIVE' || user.deletedAt) {
      throw new UnauthorizedException('User is not active');
    }

    const roles: PrincipalRoleAssignment[] = user.userRoles.map((ur) => ({
      roleKey: ur.role.key,
      scopeType: ur.scopeType,
      scopeId: ur.scopeId,
    }));

    const permissionKeys = new Set<Permission>();
    for (const ur of user.userRoles) {
      // Explicit grants stored in role_permission take priority; fall back to the seeded
      // default matrix for the role key so a role row that hasn't been fully materialized
      // with rolePermission rows yet (e.g. right after a schema change) still behaves
      // correctly rather than silently granting nothing.
      if (ur.role.rolePermissions.length > 0) {
        for (const rp of ur.role.rolePermissions) {
          permissionKeys.add(rp.permission.key as Permission);
        }
      } else {
        const defaults = DEFAULT_ROLE_PERMISSIONS[ur.role.key as SystemRoleKey];
        defaults?.forEach((p) => permissionKeys.add(p));
      }
    }

    return {
      userId: user.id,
      organizationId: user.organizationId,
      roles,
      permissions: Array.from(permissionKeys),
    };
  }
}
