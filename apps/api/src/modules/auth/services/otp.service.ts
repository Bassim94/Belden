import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OtpPurpose } from '@prisma/client';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AppConfig } from '../../../config/configuration';

/**
 * OTP generation/verification. Delivery is behind a `NotificationChannel`-shaped interface
 * (brief §16 "prepared for later integration") — the `console` implementation here logs the
 * code so local/dev/pilot testing works without a contracted SMS provider (see
 * docs/architecture/02-assumptions.md #3). Swapping in a real SMS/WhatsApp adapter later is a
 * one-file change (`send()` below), not a schema or API-contract change.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  private hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  async requestOtp(identifier: string, purpose: OtpPurpose = OtpPurpose.LOGIN): Promise<void> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const ttlMinutes = this.config.get('otp.ttlMinutes', { infer: true });

    await this.prisma.otpCode.create({
      data: {
        identifier,
        codeHash: this.hashCode(code),
        purpose,
        expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
      },
    });

    await this.send(identifier, code);
  }

  async verifyOtp(identifier: string, code: string, purpose: OtpPurpose = OtpPurpose.LOGIN): Promise<void> {
    const maxAttempts = this.config.get('otp.maxAttempts', { infer: true });

    const record = await this.prisma.otpCode.findFirst({
      where: { identifier, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw new UnauthorizedException('No pending verification code for this identifier');
    }

    if (record.attemptCount >= maxAttempts) {
      throw new UnauthorizedException('Too many attempts; request a new code');
    }

    if (record.expiresAt < new Date()) {
      throw new UnauthorizedException('Verification code expired');
    }

    if (record.codeHash !== this.hashCode(code)) {
      await this.prisma.otpCode.update({
        where: { id: record.id },
        data: { attemptCount: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid verification code');
    }

    await this.prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }

  /**
   * Dev/pilot channel: logs the code instead of calling a live SMS/WhatsApp/email provider.
   * Gated to non-production so a code is never written to logs in a deployed environment —
   * production requires a real adapter to be wired in before go-live (see assumption #3).
   */
  private async send(identifier: string, code: string): Promise<void> {
    if (this.config.get('env', { infer: true }) !== 'production') {
      this.logger.log(`[DEV OTP CHANNEL] code for ${identifier}: ${code}`);
    }
    await Promise.resolve();
  }
}
