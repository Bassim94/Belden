import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AppConfig } from '../../../config/configuration';

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

/**
 * Owns the access/refresh token lifecycle: issuance, hashed-at-rest storage, rotation on
 * every refresh, and reuse-detection (a rotated-away token being presented again revokes its
 * whole family — see docs/architecture/08-security-model.md §8.1).
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async issueTokenPair(userId: string, meta: RequestMeta, familyId: string = randomUUID()): Promise<IssuedTokens> {
    const accessTtl = this.config.get('jwt.accessTtl', { infer: true });
    const refreshTtl = this.config.get('jwt.refreshTtl', { infer: true });
    const refreshSecret = this.config.get('jwt.refreshSecret', { infer: true });

    const accessToken = await this.jwt.signAsync(
      { sub: userId },
      { secret: this.config.get('jwt.accessSecret', { infer: true }), expiresIn: accessTtl },
    );

    const refreshTokenPlain = randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + this.parseTtlMs(refreshTtl));

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshTokenPlain),
        familyId,
        expiresAt,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
      },
    });

    // refreshSecret is validated at boot (env.validation.ts) even though the refresh token
    // itself is an opaque random value, not a JWT — kept reserved for a future switch to
    // signed refresh tokens without an env-shape change.
    void refreshSecret;

    return { accessToken, refreshToken: refreshTokenPlain, expiresIn: accessTtl };
  }

  /**
   * Validates and rotates a refresh token. Throws on: not found, expired, or already-revoked
   * (which additionally revokes the entire token family — theft/replay defense).
   */
  async rotateRefreshToken(refreshTokenPlain: string, meta: RequestMeta): Promise<IssuedTokens> {
    const tokenHash = this.hashToken(refreshTokenPlain);
    const existing = await this.prisma.refreshToken.findFirst({ where: { tokenHash } });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revokedAt) {
      // Reuse of an already-rotated token: revoke the whole family and force re-login.
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected; session revoked');
    }

    if (existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokenPair(existing.userId, meta, existing.familyId);
  }

  async revokeRefreshToken(refreshTokenPlain: string): Promise<void> {
    const tokenHash = this.hashToken(refreshTokenPlain);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private parseTtlMs(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl.trim());
    if (!match) return 30 * 24 * 60 * 60 * 1000; // default 30d
    const value = parseInt(match[1], 10);
    const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]] ?? 86_400_000;
    return value * unitMs;
  }
}
