import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { AppConfig } from '../config/configuration';

/**
 * Thin owner of the single ioredis connection used for health checks now, and for
 * BullMQ queues / OTP rate-limit counters / cache in later phases — kept as one shared
 * connection rather than one-per-consumer to match "Redis for caching, queues, and
 * temporary data" (brief §3) without over-provisioning connections.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  public client!: Redis;

  constructor(private readonly configService: ConfigService<AppConfig, true>) {}

  onModuleInit(): void {
    this.client = new Redis(this.configService.get('redis.url', { infer: true }), {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
