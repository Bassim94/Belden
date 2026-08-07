import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { Permission } from '@belden/shared-types';
import { PermissionsGuard } from './permissions.guard';
import type { AuthenticatedPrincipal } from '../types/authenticated-principal';

function buildContext(user: AuthenticatedPrincipal | undefined): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function buildPrincipal(permissions: Permission[]): AuthenticatedPrincipal {
  return { userId: 'u1', organizationId: 'org1', roles: [], permissions };
}

describe('PermissionsGuard', () => {
  it('allows the request when no permissions are required', () => {
    const reflector = { getAllAndOverride: () => undefined } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(buildContext(undefined))).toBe(true);
  });

  it('allows the request when the principal holds every required permission', () => {
    const reflector = {
      getAllAndOverride: () => [Permission.REQUEST_READ, Permission.REQUEST_UPDATE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const principal = buildPrincipal([Permission.REQUEST_READ, Permission.REQUEST_UPDATE, Permission.REQUEST_CLOSE]);
    expect(guard.canActivate(buildContext(principal))).toBe(true);
  });

  it('throws ForbiddenException when a required permission is missing', () => {
    const reflector = {
      getAllAndOverride: () => [Permission.USER_MANAGE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const principal = buildPrincipal([Permission.REQUEST_READ]);
    expect(() => guard.canActivate(buildContext(principal))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when no principal was resolved at all', () => {
    const reflector = {
      getAllAndOverride: () => [Permission.USER_MANAGE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(() => guard.canActivate(buildContext(undefined))).toThrow(ForbiddenException);
  });
});
