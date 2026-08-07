import { SourceApp } from '@prisma/client';
import type { Request } from 'express';

const VALID_SOURCE_APPS = new Set<string>(Object.values(SourceApp));

/**
 * Every client app (admin-web, provider-web, property-manager-web, resident-mobile) sets the
 * `X-Source-App` header on every request. Falls back to SYSTEM for anything unrecognized
 * (e.g. a direct curl during local dev) rather than rejecting the request outright — this
 * field is for audit/status-history provenance, not authorization.
 */
export function resolveSourceApp(request: Request): SourceApp {
  const header = request.headers['x-source-app'];
  const value = Array.isArray(header) ? header[0] : header;
  return value && VALID_SOURCE_APPS.has(value) ? (value as SourceApp) : SourceApp.SYSTEM;
}

export function resolveClientIp(request: Request): string | null {
  return (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? request.ip ?? null;
}
