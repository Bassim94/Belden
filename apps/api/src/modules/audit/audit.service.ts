import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { SourceApp } from '@prisma/client';

export interface AuditLogInput {
  userId?: string | null;
  organizationId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  previousValue?: unknown;
  newValue?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  sourceApp: SourceApp;
}

/**
 * Append-only audit trail (brief §20). Writes are best-effort-durable: a failure to write an
 * audit row is logged loudly but never thrown back into the caller's transaction, so a
 * logging outage cannot block a legitimate business action. For actions where the audit write
 * MUST be atomic with the business write (e.g. financial approvals), call `log()` with an
 * explicit `tx` client from within the same `runInTransaction` block instead.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: input.userId ?? null,
          organizationId: input.organizationId ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          previousValue: input.previousValue as never,
          newValue: input.newValue as never,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          sourceApp: input.sourceApp,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to write audit log for ${input.action} on ${input.entityType}:${input.entityId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
