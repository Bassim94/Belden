# 4. User Roles & Journeys

## 4.1 Roles (13, per brief §6)

| # | Role | App(s) |
|---|------|--------|
| 1 | Belden Super Administrator | admin-web |
| 2 | Belden Administrator | admin-web |
| 3 | Belden Operations Agent | admin-web |
| 4 | Belden Finance User | admin-web |
| 5 | Belden Contract Manager | admin-web |
| 6 | Property Manager Administrator | property-manager-web |
| 7 | Property Manager User | property-manager-web |
| 8 | Building Owner | property-manager-web (read-mostly) |
| 9 | Service Provider Administrator | provider-web |
| 10 | Service Provider Coordinator | provider-web |
| 11 | Technician | provider-web (limited views) |
| 12 | Resident | resident-mobile |
| 13 | Auditor | admin-web (read-only, cross-cutting) |

Full permission grants are in [../workflows/role-permission-matrix.md](../workflows/role-permission-matrix.md).

## 4.2 Primary user journeys

### J1 — Resident submits and tracks a request
1. Resident signs in (mobile/OTP or email/password).
2. Sees assigned building/unit(s) (via Occupancy).
3. Creates request: category → subcategory → title/description → media → priority → preferred
   visit times → access instructions.
4. Tracks status in real time (poll on open, push notification on change).
5. Views/approves quotation if `resident_approval_required` is set on the category/contract.
6. Confirms proposed appointment.
7. Receives technician-dispatched / arrived notifications.
8. Confirms completion or requests rework (with reason + evidence).
9. Rates the service (1-5 + comment) once Closed.

### J2 — Belden operations triages and drives a request to close
1. Sees new request in review queue, opens it.
2. Classifies (confirms/changes category), sets priority, applies SLA policy.
3. Requests more info from resident if needed (status → More Information Required, SLA paused).
4. Selects eligible providers (by category + active contract + rating) and sends quotation
   requests.
5. Reviews submitted quotations side-by-side; approves directly (within their approval limit) or
   forwards to PM/Owner per `ApprovalPolicy`.
6. Once approved, work order auto-generates; ops monitors scheduling and technician assignment.
7. Ops monitors SLA dashboard for warnings/breaches, handles escalations/complaints.
8. Verifies completion evidence, and closes the request after resident confirmation (or after
   the confirmation window elapses).

### J3 — Service provider quotes and executes work
1. Coordinator receives quotation invitation (in-app + email/push).
2. Accepts/declines invitation; if accepted, submits a quotation (costs, scope, duration,
   proposed date, warranty, attachment).
3. Revises quotation if Belden/PM requests changes (new version, history preserved).
4. On approval, proposes appointment slot(s); confirms after resident/PM accepts.
5. Assigns a technician (conflict-checked against the technician's schedule).
6. Technician (via provider-web) checks in, updates status, logs diagnosis/materials/notes,
   uploads before/after photos, marks complete.
7. Coordinator uploads the invoice; tracks payment status and ratings.

### J4 — Property manager oversees their portfolio
1. Signs in; sees only buildings assigned to their organization/scope.
2. Reviews pending quotation approvals within their authority band.
3. Monitors active/completed work orders, SLA compliance, cost, and provider performance for
   their buildings.
4. Reviews recurring-problem reports (e.g., same unit, same category, N times in 90 days).
5. Reviews building-level contracts/invoices.

## 4.3 Cross-cutting journey — SLA governance
Belden ops configures SLA policies per (org, PM, building, contract, category, subcategory,
priority). The system timers advance automatically per stage; pauses are logged with reason;
warnings fire at a configurable % of the deadline (e.g., 80%), breaches fire at 100%+, both
raise notifications and dashboard indicators, and feed provider/agent performance metrics.
