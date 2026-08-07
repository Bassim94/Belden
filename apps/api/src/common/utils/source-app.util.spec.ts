import { SourceApp } from '@prisma/client';
import { resolveClientIp, resolveSourceApp } from './source-app.util';
import type { Request } from 'express';

function buildRequest(headers: Record<string, string | string[] | undefined>, ip = '10.0.0.1'): Request {
  return { headers, ip } as unknown as Request;
}

describe('resolveSourceApp', () => {
  it('returns the recognized source app from the header', () => {
    const req = buildRequest({ 'x-source-app': 'RESIDENT_MOBILE' });
    expect(resolveSourceApp(req)).toBe(SourceApp.RESIDENT_MOBILE);
  });

  it('falls back to SYSTEM for an unrecognized value', () => {
    const req = buildRequest({ 'x-source-app': 'not-a-real-app' });
    expect(resolveSourceApp(req)).toBe(SourceApp.SYSTEM);
  });

  it('falls back to SYSTEM when the header is missing', () => {
    const req = buildRequest({});
    expect(resolveSourceApp(req)).toBe(SourceApp.SYSTEM);
  });
});

describe('resolveClientIp', () => {
  it('prefers the first entry of X-Forwarded-For', () => {
    const req = buildRequest({ 'x-forwarded-for': '203.0.113.5, 70.41.3.18' });
    expect(resolveClientIp(req)).toBe('203.0.113.5');
  });

  it('falls back to req.ip when no forwarded header is present', () => {
    const req = buildRequest({}, '198.51.100.7');
    expect(resolveClientIp(req)).toBe('198.51.100.7');
  });
});
