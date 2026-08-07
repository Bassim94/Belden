import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

/**
 * Deliberately dependency-light (no Terminus) — three explicit checks are simple enough to
 * hand-roll and keeps the health surface easy to reason about for container orchestrator
 * probes (brief §3 "health checks").
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Liveness probe — process is up' })
  liveness(): { status: 'ok'; timestamp: string } {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('db')
  @Public()
  @ApiOperation({ summary: 'Readiness probe — database connectivity' })
  async checkDb(): Promise<{ status: 'ok'; database: 'up' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up' };
    } catch {
      throw new HttpException({ status: 'error', database: 'down' }, HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('redis')
  @Public()
  @ApiOperation({ summary: 'Readiness probe — Redis connectivity' })
  async checkRedis(): Promise<{ status: 'ok'; redis: 'up' }> {
    try {
      const pong = await this.redis.client.ping();
      if (pong !== 'PONG') throw new Error('unexpected ping response');
      return { status: 'ok', redis: 'up' };
    } catch {
      throw new HttpException({ status: 'error', redis: 'down' }, HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}
