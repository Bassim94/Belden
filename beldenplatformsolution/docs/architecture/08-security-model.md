# 8. Security Model

## 8.1 Authentication
- Passwords hashed with **argon2id** (memory-hard, OWASP-recommended over bcrypt for new systems).
- JWT **access tokens** (15 min TTL) signed with an asymmetric key (RS256) so resource servers
  (background workers) can verify without holding the signing secret.
- **Refresh tokens** are opaque, random, stored hashed in DB, rotated on every use; reuse of a
  already-rotated refresh token revokes the entire token family (theft detection).
- OTP codes: 6-digit, hashed at rest, 5-minute TTL, single-use, rate-limited (max 5 requests /
  15 min / identifier), and attempts are capped (5 wrong tries → temporary lockout).
- Account lockout: 10 failed password attempts → 15-minute lockout, exponential on repeat.

## 8.2 Authorization
- RBAC (role → permissions) + explicit permission checks on every mutating endpoint via a
  `@RequirePermissions('resource.action')` decorator + guard.
- Tenant scope resolved server-side (`TenantContextGuard`) from the authenticated principal's
  memberships (org/PM/provider/unit associations) — **never** from a client-supplied org id.
  Any DTO field like `organizationId` is treated as a filter hint at most and is always
  intersected with the resolved scope, never substituted for it.
- Object-level checks (IDOR protection): every "get by id" / "update by id" handler re-verifies
  the resolved entity belongs to the caller's tenant scope before returning/mutating it — a
  guessable numeric/UUID id alone must never be sufficient.

## 8.3 Transport & headers
- HTTPS enforced at the edge (reverse proxy); HSTS in production.
- `helmet` for secure headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy).
- CORS allow-list per environment (explicit origins for admin-web/provider-web/pm-web; mobile
  app calls carry no browser-origin CORS concern but still authenticate via bearer token).
- CSRF: web apps use bearer-token auth (Authorization header) from JS, not cookies-for-auth, so
  classic CSRF does not apply to the API; any cookie-based session (if introduced later) would
  require SameSite=strict + CSRF tokens.

## 8.4 Input handling
- All DTOs validated with `class-validator`/`class-transformer` (whitelist + forbid unknown
  properties) — rejects unexpected fields instead of silently dropping or trusting them.
- Prisma parameterizes all queries (SQL-injection protection by construction); raw SQL is
  disallowed outside a reviewed `infrastructure` allowlist.
- Output encoding handled by the web frameworks (React escapes by default); rich text fields
  (notes, descriptions) are rendered as text, never `dangerouslySetInnerHTML`, to prevent XSS.

## 8.5 Rate limiting & abuse control
- Global rate limiter (`@nestjs/throttler` + Redis store) per IP and per authenticated user.
- Tighter limits on auth endpoints (`/auth/login`, `/auth/otp/*`).

## 8.6 File security
- Uploads validated by content-type + magic-byte sniffing (not just extension) and size caps.
- Stored in a private bucket; access only via short-lived signed URLs generated server-side
  after an authorization check on the owning entity.
- Virus-scan-adapter interface runs (or no-ops in dev) before a file is marked `AVAILABLE`;
  files pending/failed scan are not downloadable.

## 8.7 Secrets & configuration
- All secrets via environment variables / secret manager in production, never committed;
  `.env.example` documents required keys with placeholder values only.
- JWT signing keys, DB credentials, S3 keys, FCM server key all environment-scoped per
  dev/test/staging/production.

## 8.8 Error handling & information disclosure
- Centralized exception filter returns a standard error envelope (`code`, `message`,
  `correlationId`) — stack traces and internal exception details are logged server-side only,
  never returned to the client, in non-dev environments.
- 403 vs 404 policy: cross-tenant object access returns 404 (not 403) to avoid confirming the
  object's existence to an unauthorized caller.

## 8.9 Audit logging
- See FR-AUD-01. Audit writes happen in the same transaction as the action where feasible, or
  via a guaranteed-delivery outbox pattern for actions that must not block the main transaction.

## 8.10 Threats explicitly modeled (STRIDE-lite)

| Threat | Mitigation |
|---|---|
| Cross-tenant data leakage | Server-resolved tenant scope on every query; automated cross-tenant tests (brief §22 #20-22) |
| Broken object-level auth (IDOR) | Ownership check on every by-id handler; 404-not-403 |
| Privilege escalation via role/permission tampering | Roles/permissions writable only by `user.manage`-holding Belden roles; changes audited |
| Token theft/replay | Short-lived access tokens, rotating refresh tokens, reuse-detection revocation |
| Credential stuffing / brute force | Rate limiting + lockout on auth endpoints |
| Malicious file upload | Type/size/magic-byte validation, private storage, scan-adapter gate |
| Injection (SQL/NoSQL/command) | ORM parameterization, no raw SQL from user input, input validation |
| XSS via stored content | React auto-escaping, no raw HTML rendering of user content, CSP |
| Sensitive data exposure in logs/errors | Centralized filter strips secrets/PII from logs; structured logging redaction list |
| Notification/SLA spoofing (internal) | Domain events only triggered by authenticated module code, not client-controlled |
