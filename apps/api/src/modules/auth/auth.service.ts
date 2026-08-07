import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { OtpPurpose, SourceApp } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TokenService, type IssuedTokens, type RequestMeta } from './services/token.service';
import { OtpService } from './services/otp.service';
import { PrincipalResolverService } from './services/principal-resolver.service';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly principalResolver: PrincipalResolverService,
    private readonly audit: AuditService,
  ) {}

  async loginWithPassword(
    email: string,
    password: string,
    meta: RequestMeta & { sourceApp: SourceApp },
  ): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Constant-shape failure path: same error whether the user doesn't exist or the password
    // is wrong, so login cannot be used to enumerate registered emails.
    if (!user || !user.passwordHash || user.status !== 'ACTIVE' || user.deletedAt) {
      await this.audit.log({
        action: 'auth.login_failed',
        entityType: 'User',
        entityId: user?.id ?? 'unknown',
        newValue: { email },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sourceApp: meta.sourceApp,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      await this.audit.log({
        userId: user.id,
        organizationId: user.organizationId,
        action: 'auth.login_failed',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sourceApp: meta.sourceApp,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({
      userId: user.id,
      organizationId: user.organizationId,
      action: 'auth.login_succeeded',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      sourceApp: meta.sourceApp,
    });

    return this.tokens.issueTokenPair(user.id, meta);
  }

  async requestOtp(identifier: string): Promise<void> {
    // Always returns success shape regardless of whether the identifier is registered, to
    // avoid leaking which emails/phones exist in the system.
    await this.otp.requestOtp(identifier, OtpPurpose.LOGIN);
  }

  async verifyOtpAndLogin(
    identifier: string,
    code: string,
    meta: RequestMeta & { sourceApp: SourceApp },
  ): Promise<IssuedTokens> {
    await this.otp.verifyOtp(identifier, code, OtpPurpose.LOGIN);

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }] },
    });

    if (!user || user.status !== 'ACTIVE' || user.deletedAt) {
      throw new UnauthorizedException('No active account for this identifier');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({
      userId: user.id,
      organizationId: user.organizationId,
      action: 'auth.login_succeeded',
      entityType: 'User',
      entityId: user.id,
      newValue: { method: 'otp' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      sourceApp: meta.sourceApp,
    });

    return this.tokens.issueTokenPair(user.id, meta);
  }

  refresh(refreshToken: string, meta: RequestMeta): Promise<IssuedTokens> {
    return this.tokens.rotateRefreshToken(refreshToken, meta);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeRefreshToken(refreshToken);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.tokens.revokeAllForUser(userId);
    await this.audit.log({
      userId,
      action: 'auth.logout_all',
      entityType: 'User',
      entityId: userId,
      sourceApp: SourceApp.SYSTEM,
    });
  }

  me(userId: string): Promise<AuthenticatedPrincipal> {
    return this.principalResolver.resolve(userId);
  }
}
