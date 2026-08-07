import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@belden/shared-types';

export const PERMISSIONS_KEY = 'requiredPermissions';

/**
 * Declares the permission(s) needed to call this handler. Enforced by PermissionsGuard.
 * All listed permissions are required (AND semantics) — compose multiple decorators or use
 * an OR-capable guard if a future endpoint needs "any of" semantics.
 */
export const RequirePermissions = (...permissions: Permission[]): MethodDecorator =>
  SetMetadata(PERMISSIONS_KEY, permissions);
