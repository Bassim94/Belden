# Acceptance Criteria (per phase gate)

## Phase 1 — Foundation
- [ ] `docker compose up` brings up Postgres, Redis, MinIO, and the API with no manual steps.
- [ ] `GET /api/v1/health` returns 200 with db/redis sub-checks.
- [ ] `npx prisma migrate deploy` applies cleanly to a fresh database.
- [ ] `npm run seed` populates permissions, system roles, and a demo organization idempotently.
- [ ] Swagger UI reachable at `/api/docs`.
- [ ] CI pipeline runs lint + build + unit tests on every push/PR and fails the build on error.
- [ ] All 4 web/mobile app shells build without errors.

## Phase 2 — Auth & Core Setup
- [ ] A user can register/be seeded, log in with email+password, and receive access+refresh
      tokens.
- [ ] OTP request/verify flow works against the dev (log-based) channel.
- [ ] Expired/invalid refresh tokens are rejected; reused rotated tokens revoke the family.
- [ ] A request without a valid JWT to a protected endpoint returns 401.
- [ ] A request with a valid JWT but missing permission returns 403.
- [ ] A request for another organization's resource returns 404, not the resource.
- [ ] CRUD on Users/Roles/Permissions/Organizations/Buildings/Units/Residents/Providers/
      Technicians/Categories all validated (DTO), authorized, and audited.

## Phase 3 — Maintenance Requests
- [ ] Resident can create a request with attachments; request number generated correctly
      (`BEL-YYYY-000001`, sequential, no collisions under concurrent creation).
- [ ] Every status change produces exactly one `request_status_history` row with correct actor/
      role/timestamp/source.
- [ ] Attempting an invalid transition returns 409 and does not alter status.
- [ ] Internal notes never appear in any resident-facing API response.

## Phase 4 — Quotations & Approvals
- [ ] Multiple providers can submit competing quotations against one request.
- [ ] A quotation revision creates a new version and preserves prior versions unmodified.
- [ ] Comparison endpoint returns all quotations with provider rating and SLA performance.
- [ ] A quotation above the configured approval band cannot be approved by a role below that
      band (verified by test, not just UI hiding the button).

## Phase 5 — Scheduling & Work Orders
- [ ] Work order is created automatically and only upon quotation approval, linked to the exact
      approved quotation version.
- [ ] Assigning a technician to an overlapping confirmed appointment is rejected.
- [ ] Completion requires diagnosis + ≥1 after-photo before the status can move to Completed.
- [ ] Resident rework request reopens the work order and is reflected in status history.

## Phase 6 — SLA & Notifications
- [ ] SLA timer pauses/resumes are logged with reason and correctly excluded from elapsed-time
      calculations.
- [ ] Warning fires at the configured threshold; breach fires at 100%; both create dashboard-
      visible events and a notification.
- [ ] Every event in the brief's §16 list produces an in-app notification; email/push fire when
      the adapter is configured.

## Phase 7 — Contracts, Invoices, Reports
- [ ] Contract expiry reminders fire at the configured lead times.
- [ ] Invoice status machine matches the brief's 9 statuses; payment recording updates status
      correctly (Paid only reachable via Finance-permitted action).
- [ ] Dashboards render with the specified filters and export to CSV/Excel with matching data.

## Phase 8 — Pilot Readiness
- [ ] Security review checklist (OWASP-aligned) passed with no criticals open.
- [ ] RTL layout verified on every screen in Arabic.
- [ ] Backup taken and successfully restored to a clean environment.
- [ ] Production-readiness checklist signed off.
