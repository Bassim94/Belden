# 9. Technical Risk Register

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|------------|
| R1 | Tenant-isolation bug leaks data across organizations | Medium | Critical | Central `TenantContextGuard` + repository-level scoping helper used by every module; dedicated automated tests (§22 #20-22); code review checklist item |
| R2 | Scope creep — 30 modules × 5 apps is large for MVP timeline | High | High | Phased backlog (Phase 1-8), module-by-module delivery with acceptance criteria gating progression, defer non-critical modules (e.g., full reporting) to later phases within MVP |
| R3 | SLA timer/pause logic complexity leads to incorrect breach calculations | Medium | Medium | Isolate SLA calculation in a pure, unit-testable domain service; store raw timer events (start/pause/resume/stop) and compute elapsed time functionally rather than mutating a single counter |
| R4 | Status transition matrix drifts between backend validation and frontend UI | Medium | Medium | Single source of truth: transition matrix defined once in backend (`packages/shared-types` enum + matrix), consumed by frontend for UI disabling, but backend always re-validates |
| R5 | File storage cost/complexity (videos) | Low | Medium | Size caps, S3-compatible storage with lifecycle rules (documented, not enforced in MVP code) |
| R6 | Flutter app scope (parity across iOS/Android) slips timeline | Medium | Medium | MVP mobile app ships core flows first (auth, create request, track, approve quote, confirm completion, rate); polish/edge cases follow |
| R7 | Multi-app monorepo build/CI complexity | Medium | Low | Use npm workspaces (not a heavier tool) for MVP simplicity; per-app CI jobs; Flutter build kept independent (different toolchain) |
| R8 | No payment gateway — invoice "Paid" status becomes manual and can be inconsistent | Medium | Low | Finance-role-only transition to Paid, audited; architecture leaves a clean seam (`PaymentProvider` interface) for future gateway |
| R9 | Notification delivery reliability (email/push) | Medium | Medium | BullMQ retries with backoff, dead-letter queue, delivery status stored per notification |
| R10 | Approval-policy misconfiguration lets a large quotation bypass required approval | Low | Critical | Default-deny policy resolution (no matching policy = requires highest configured approver), policy changes audited and require `contract.manage`/`user.manage` permission |
| R11 | Seed/demo data drifting from schema across migrations | Medium | Low | Seed script versioned alongside schema, run in CI against a fresh DB on every PR |
| R12 | RTL layout regressions on web/mobile | Medium | Low | Logical CSS properties (`margin-inline-start` etc.) via Tailwind's RTL-aware utilities; visual smoke test per locale in Phase 8 |
| R13 | Background worker and API drift (duplicate business logic) | Medium | Medium | Shared domain services live in the Nest module and are invoked by both HTTP controllers and BullMQ processors — no logic duplicated in job handlers |
