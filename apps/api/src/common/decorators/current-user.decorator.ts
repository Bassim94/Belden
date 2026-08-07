import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../types/authenticated-principal';

/**
 * Extracts the resolved principal attached by JwtStrategy.validate(). This is the ONLY
 * source of truth for "who is calling and what can they touch" — handlers must never trust
 * an organizationId/userId supplied in the request body/query for authorization decisions.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthenticatedPrincipal;
  },
);
