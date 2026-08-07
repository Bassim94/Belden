# 5. Functional Requirements (FR)

Grouped by module. Each FR has an ID referenced from the sprint plan and test plan.

## FR-AUTH — Authentication
- FR-AUTH-01: Resident authenticates via mobile+OTP, email+OTP, or email+password.
- FR-AUTH-02: Web portal users authenticate via email+password; step-up OTP for sensitive
  actions (configurable per action, e.g. `quotation.approve` above threshold).
- FR-AUTH-03: JWT access token (short-lived) + refresh token (rotating, revocable) issued on
  login; refresh reuse detection revokes the whole token family.
- FR-AUTH-04: Account lockout after N consecutive failed attempts; OTP expires after configurable
  TTL (default 5 min) and is single-use.
- FR-AUTH-05: Logout revokes the current refresh token; "logout everywhere" revokes all.

## FR-ORG — Organizations, Users, Roles, Permissions
- FR-ORG-01: Every domain row belongs to exactly one `organization_id`; every authenticated
  request resolves org scope server-side from the user's memberships, never from client input.
- FR-ORG-02: Roles are assignable per user per organization-scope (a PM user's role is scoped to
  their PM org; a Belden user's role can span the operating org).
- FR-ORG-03: Permissions are granular strings (`resource.action`) grouped into roles; a
  permission guard evaluates on every protected endpoint.

## FR-BLD — Buildings, Floors, Units, Residents, Occupancies
- FR-BLD-01: PM Admin manages Buildings → Floors → Units under their org.
- FR-BLD-02: A Unit has one or more active Occupancies (resident ↔ unit ↔ time range ↔ role).
- FR-BLD-03: A Resident may hold occupancies in more than one unit/building simultaneously.

## FR-PRV — Service Providers & Technicians
- FR-PRV-01: Belden Contract Manager onboards providers, links them to service categories and an
  active Contract.
- FR-PRV-02: Provider Admin manages their own Technicians (CRUD, active/inactive).
- FR-PRV-03: A Technician belongs to exactly one Service Provider.

## FR-REQ — Maintenance Requests
- FR-REQ-01: Resident creates a request with category/subcategory, description, media (image/
  video), priority, preferred visit windows, access instructions, contact details.
- FR-REQ-02: Request number auto-generated as `BEL-YYYY-000001`, sequential per year, atomic
  (DB sequence, no gaps under concurrency within a transaction).
- FR-REQ-03: Every status change writes a `RequestStatusHistory` row (previous, new, actor,
  role, timestamp, notes, source app, IP) and is validated against the transition matrix
  server-side — invalid transitions are rejected with 409.
- FR-REQ-04: Belden ops can classify/reclassify, set priority, attach SLA policy, add internal
  notes (never resident-visible) and customer-visible notes.
- FR-REQ-05: Requests support Draft (resident-side, not yet submitted) as a real state.

## FR-QUO — Quotations
- FR-QUO-01: Belden sends a `QuotationRequest` to 1..N providers for a given Request.
- FR-QUO-02: Provider submits a `Quotation` (versioned); every revision creates a new version
  row, history is immutable.
- FR-QUO-03: Side-by-side comparison view aggregates all quotations for a request with provider
  rating and historical SLA performance joined in.
- FR-QUO-04: Quotation approval routes through `ApprovalPolicy` (amount-banded approver role);
  approval/rejection is recorded with approver, date, comments.

## FR-SCH — Scheduling
- FR-SCH-01: Provider proposes appointment slot(s) after quotation approval.
- FR-SCH-02: Resident (and PM, if policy requires) confirms; system prevents assigning a
  technician to two overlapping confirmed appointments.
- FR-SCH-03: Rescheduling/cancellation recorded in `AppointmentHistory` with reason.

## FR-WO — Work Orders
- FR-WO-01: Work Order auto-created on quotation approval, linked to the approved quotation
  version.
- FR-WO-02: Technician updates status (Checked In → In Progress → Pending Material → Suspended →
  Completed) with timestamps captured per transition.
- FR-WO-03: Completion requires diagnosis, work performed, at least one after-photo, and
  resident confirmation (or timeout-based auto-confirm after configurable N days).
- FR-WO-04: Resident can request Rework with a reason; reopens the Work Order.

## FR-SLA — SLA Management
- FR-SLA-01: SLA policy resolution picks the most specific match
  (contract > building > property manager > category/subcategory/priority > org default).
- FR-SLA-02: Timers pause/resume on defined pause reasons, logged with start/end/duration.
- FR-SLA-03: Warning event fires at configurable threshold (% of deadline elapsed); breach event
  fires at 100%; both trigger notifications and feed dashboards + provider metrics.

## FR-CTR — Contracts
- FR-CTR-01: Contract stores commercial terms (commission %, fixed fee, transaction fee,
  approval limits, payment terms) and coverage (buildings, units, categories, exclusions).
- FR-CTR-02: Expiry reminder notifications fire at configurable lead times (e.g., 90/30/7 days).

## FR-INV — Invoices & Payments
- FR-INV-01: Provider uploads invoice linked to Work Order + approved Quotation.
- FR-INV-02: Belden Finance reviews/approves/rejects; payment status tracked manually
  (Draft→...→Paid/Overdue/Cancelled per §15 statuses).

## FR-NOT — Notifications
- FR-NOT-01: Every event in the §16 list triggers an in-app notification; email and push are
  sent per user notification preference; SMS/WhatsApp adapters are stubbed no-ops in MVP.
- FR-NOT-02: Templates are keyed by (event type, locale) and stored in DB, editable by Belden
  Admin.

## FR-RPT — Dashboards & Reports
- FR-RPT-01: Role-scoped dashboards per §17 with filters (date range, org, building, unit,
  category, provider, technician, priority, status) and CSV/Excel export.

## FR-FILE — Attachments
- FR-FILE-01: Upload with size/type validation, private storage, signed time-limited download
  URLs, ownership + entity linkage, thumbnail generation for images, scan-status field.

## FR-AUD — Audit Logs
- FR-AUD-01: Every action in the §20 list writes an immutable `AuditLog` row (user, org, action,
  entity type/id, timestamp, IP, user agent, previous/new value diff, source app).

## FR-CFG — System Configuration
- FR-CFG-01: Categories, priorities, SLA policies, approval policies, and status-workflow rules
  are admin-configurable, not hardcoded in application code.
