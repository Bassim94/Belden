import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'crypto';

interface ErrorEnvelope {
  code: string;
  message: string;
  correlationId: string;
}

/**
 * Centralized exception handling (brief §19/§21 — "standard error responses",
 * "never expose internal exception details"). Every unhandled error becomes a stable,
 * client-safe envelope; the full error (including stack) is logged server-side only.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = (request.headers['x-correlation-id'] as string) ?? randomUUID();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      code = HttpStatus[status] ?? 'ERROR';
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message as string) ?? exception.message;
      if (Array.isArray(message)) {
        message = message.join('; ');
      }
    }

    const envelope: ErrorEnvelope = { code, message, correlationId };

    if (status >= 500) {
      this.logger.error(
        `[${correlationId}] ${request.method} ${request.url} -> ${status}: ${
          exception instanceof Error ? exception.stack : String(exception)
        }`,
      );
    } else {
      this.logger.warn(`[${correlationId}] ${request.method} ${request.url} -> ${status}: ${message}`);
    }

    response.status(status).json(envelope);
  }
}
