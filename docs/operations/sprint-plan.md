# Sprint / Phase Backlog

Mirrors the brief's Phase 0-8 structure, broken into 2-week sprints. Each phase gate requires
its acceptance criteria (see [acceptance-criteria.md](./acceptance-criteria.md)) met before the
next phase starts, per the brief's "do not move to next module with unresolved critical errors."

## Phase 0 — Analysis & Architecture (this document set)
Deliverables: business understanding, assumptions, scope, roles/journeys, FR/NFR, architecture
diagrams, ERD, table catalogue, role/permission matrix, status matrix, API catalogue, repo
structure, sprint plan, risk register, open decisions. **Status: complete.**

## Phase 1 — Foundation (Sprint 1)
- Monorepo scaffold, npm workspaces, shared configuration packages.
- `apps/api`: NestJS bootstrapped, config module (env validation), structured logging (pino),
  health checks, Swagger, Prisma connected to Postgres, Redis connection.
- `infrastructure/docker`: docker-compose (postgres, redis, minio, api).
- CI: lint + build + unit test job on PR.
- Prisma schema (full entity set from table catalogue) + initial migration + seed script
  (permissions, system roles, one demo organization).
- Flutter and Next.js app shells that build and run "hello world" screens.

## Phase 2 — Auth & Core Setup (Sprint 2)
- Auth module: password login, OTP request/verify, JWT access+refresh, rotation, revocation.
- Users, Roles, Permissions, RBAC guard, TenantContext guard.
- Organizations, Property Managers, Buildings, Floors, Units, Residents/Occupancies.
- Service Providers, Technicians, Service Categories.
- Admin-web: login screen + protected shell + user/role management screens.

## Phase 3 — Maintenance Requests (Sprint 3-4)
- Resident request creation (mobile) incl. attachment upload.
- Request listing/detail, Belden review/classification screens (admin-web).
- Status workflow engine + transition matrix enforcement + status history.
- Internal vs customer-visible notes.
- **WhatsApp intake** (added mid-phase, per stakeholder request): residents can also raise a
  ticket by messaging the Belden WhatsApp number directly — see
  [whatsapp-intake.md](../integrations/whatsapp-intake.md). **Status: core slice complete** —
  Requests CRUD + status engine + visibility scoping, the WhatsApp webhook + rule-based
  classifier, the Attachments module (photo/video/PDF upload, any point in the lifecycle),
  admin-web wired end-to-end (list, detail, status transitions, uploads — manually verified in
  a real browser), and resident-mobile wired best-effort (no Flutter SDK in this environment to
  verify). Deferred to later phases, same as the original plan: the transitions the matrix
  marks as driven by Quotations/Scheduling/Work Orders (not yet built), SLA timers, and
  notifications.

## Phase 4 — Quotations & Approvals (Sprint 5)
- Provider invitations (provider-web inbox), quotation submission/revision.
- Quotation comparison screen (admin-web + property-manager-web).
- Approval policy engine + approval audit trail.

## Phase 5 — Scheduling & Work Orders (Sprint 6-7)
- Appointment proposal/confirmation, technician conflict checking.
- Work order lifecycle, materials, before/after attachments, completion, resident confirmation,
  rework loop.

## Phase 6 — SLA & Notifications (Sprint 8)
- SLA policy resolution, timers, pauses, warnings, breaches, escalations.
- Notification module: in-app, email, push (FCM); template management.

## Phase 7 — Contracts, Invoices, Reports (Sprint 9)
- Contracts + expiry reminders.
- Invoices + manual payment tracking.
- Dashboards (Belden, PM, Provider) + CSV/Excel export.

## Phase 8 — Pilot Readiness (Sprint 10)
- Security review pass, performance smoke test, mobile/browser/RTL testing, backup/restore
  drill, monitoring wiring, deployment docs, production-readiness checklist.

## This session's delivery
Given the scope of a single working session, this session completes **Phase 0 in full** and
**Phase 1 foundation** plus a first vertical slice of **Phase 2** (Auth + Users + Roles +
Organizations, enough to prove the pattern end-to-end: guarded endpoint → tenant scope →
permission check → audit log → Swagger doc → test). Remaining Phase 2-8 modules follow the same
established pattern and are the next increments of work.

## Follow-on session's delivery (Phase 3 + WhatsApp intake)
A later session delivered the Phase 3 slice above in full, plus the WhatsApp-intake addition
and an attachments module the brief's Phase 3 scope already called for ("incl. attachment
upload") but that hadn't been built yet. In order: the `RequestsModule` (CRUD, the matrix-aware
status-transition engine in `packages/shared-types/src/request-actions.ts`, resident-vs-staff
visibility scoping and note redaction), the `AttachmentsModule` (disk-backed `StorageService`
behind an interface, swappable for S3/MinIO later), the `WhatsappIntakeModule` (Meta Cloud API
webhook, HMAC signature verification, rule-based classifier), 20 passing e2e tests across all
three, admin-web's requests list/detail pages wired to the real API (manually verified in a
real browser via Playwright — login, list, status transition, file upload all confirmed
working), and a best-effort resident-mobile wiring (unverified — no Flutter SDK in this
environment). An animated architecture diagram of the whole flow is at
[docs/diagrams/whatsapp-ticket-lifecycle](../diagrams/whatsapp-ticket-lifecycle/whatsapp-ticket-lifecycle.svg).

## Follow-on session's delivery (Phase 6 + Phase 7)
A later session delivered Phase 6 and Phase 7 in full against the data model Phase 1 had
already built (every `SlaPolicy`/`Escalation`/`Notification`/`Contract`/`Invoice` table from the
catalogue already existed — this was purely the service/controller/business-logic layer on top).

**Phase 6 — `SlaModule` + `NotificationsModule`.** SLA policies resolve by most-specific scope
match (contract > building > property manager > service category > org-wide default, with an
optional priority filter); `RequestsService.applyStatusTransition` and request creation call into
the SLA engine and a generic resident-facing notification, both best-effort/fail-open so a bug in
either can never block the core status-transition flow they hook into. The engine actively times
and enforces two stages — `response` (until the first status change) and `resolution` (until a
terminal status) — while the policy model and its DTO still carry every granular per-stage field
the brief lists (quotation request/received/approval, provider assignment, scheduling, arrival,
closure) for a future session to wire up; this is a deliberate, labeled scope cut, not an
oversight. A `@Cron`-scheduled sweep (also manually triggerable) raises warnings/breaches once per
stage, opens an `Escalation` and notifies Belden ops agents on breach. Notifications render from a
`NotificationTemplate` (falling back to a generic message when none is configured); only the
`IN_APP` channel is actually delivered (queryable via the inbox endpoints) — `EMAIL`/`PUSH`/`SMS`/
`WHATSAPP` are simulated with a log line, mirroring the WhatsApp-intake module's own existing
no-real-outbound-send precedent rather than inventing a new shortcut.

**Phase 7 — `ContractsModule`, `InvoicesModule`, `ReportsModule`.** Contracts carry a
DRAFT → ACTIVE → EXPIRING → EXPIRED/TERMINATED lifecycle (TERMINATED reachable from any
non-terminal state) and a daily expiry sweep that flags contracts nearing their renewal date and
notifies the contract owner. Invoices are submitted directly by a provider against a
COMPLETED/CLOSED work order (one invoice per work order, computed at a flat 15% VAT — the same
rate `QuotationsService` already uses), approved/rejected, paid via one or more recorded
`Payment` rows (recomputing `PARTIALLY_PAID`/`PAID`), and swept daily into `OVERDUE` past their due
date. Reports ships the backend only: `GET /reports/summary` (requests-by-status, a rolling-window
SLA compliance %, contracts expiring soon, open-invoice totals) and a CSV export of every visible
request — no admin-web/property-manager-web/provider-web dashboard screens were built against it
this round, the same way every other module's UI lagged its API by a session before this one.

Covered by two new e2e suites (`sla-notifications.e2e-spec.ts`,
`contracts-invoices-reports.e2e-spec.ts`), 17 tests, run clean twice in a row alongside the full
existing 65-test suite. A default org-wide `SlaPolicy` and four `NotificationTemplate` rows
(`REQUEST_STATUS_CHANGED`, `SLA_BREACH`, `CONTRACT_EXPIRING`, `INVOICE_OVERDUE`) were added to
`prisma/seed.ts`.
