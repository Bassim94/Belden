import type { Permission } from '@belden/shared-types';

export interface PrincipalRoleAssignment {
  roleKey: string;
  scopeType: 'ORGANIZATION' | 'PROPERTY_MANAGER' | 'SERVICE_PROVIDER' | 'BUILDING' | 'GLOBAL';
  scopeId: string | null;
}

/**
 * The server-resolved identity + authorization context for the current request, produced by
 * JwtStrategy.validate() from the DB (never trusted from the token payload beyond the user id).
 * Every guard and every module's tenant-scoping logic reads from this object exclusively.
 */
export interface AuthenticatedPrincipal {
  userId: string;
  organizationId: string | null;
  roles: PrincipalRoleAssignment[];
  permissions: Permission[];
}
