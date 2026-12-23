# API Endpoint Catalogue (v1)

Base path: `/api/v1`. All endpoints (except `/auth/*` and `/health*`) require a Bearer JWT.
Full request/response schemas are generated into Swagger/OpenAPI at `/api/docs` from the NestJS
decorators — this catalogue is the human-readable index. Pagination: `?page=&pageSize=`
(default 1/20, max 100). Sorting: `?sortBy=&sortDir=asc|desc`. Filtering: resource-specific
query params documented per-module in Swagger.

## Auth
| Method | Path | Description |
|---|---|---|
| POST | /auth/login/password | Email/password login |
| POST | /auth/otp/request | Request OTP (email or phone) |
| POST | /auth/otp/verify | Verify OTP, issue tokens |
| POST | /auth/refresh | Rotate refresh token → new access token |
| POST | /auth/logout | Revoke current refresh token |
| POST | /auth/logout-all | Revoke all refresh tokens for user |
| GET | /auth/me | Current principal + resolved roles/permissions |

## Users, Roles, Permissions
| Method | Path | Description |
|---|---|---|
| GET/POST | /users | List / create users (scoped) |
| GET/PATCH/DELETE | /users/:id | Read/update/deactivate (soft) |
| GET | /roles | List roles (system + org-custom) |
| POST/PATCH | /roles | Create/update custom role |
| GET | /permissions | List all permission keys |
| POST | /users/:id/roles | Assign role (with scope) |
| DELETE | /users/:id/roles/:userRoleId | Revoke role assignment |

## Organizations / Property Managers / Buildings
| Method | Path | Description |
|---|---|---|
| GET/POST | /organizations | (Super Admin only in MVP) |
| GET/POST | /property-managers | |
| GET/PATCH | /property-managers/:id | |
| GET/POST | /buildings | Scoped to caller's PM unless Belden staff |
| GET/PATCH/DELETE | /buildings/:id | |
| GET/POST | /buildings/:id/floors | |
| GET/POST | /floors/:id/units | |
| GET/PATCH | /units/:id | |

## Residents & Occupancies
| Method | Path | Description |
|---|---|---|
| GET/POST | /residents | |
| GET | /residents/:id/occupancies | |
| GET | /occupancies/me | **Implemented** — caller's own active occupancies (unit + building); lets a resident client resolve "my unit" without a Buildings/Units management module |
| POST | /units/:id/occupancies | Link resident to unit |
| PATCH | /occupancies/:id | End/modify occupancy |

## Service Providers & Technicians
| Method | Path | Description |
|---|---|---|
| GET/POST | /service-providers | Belden manages onboarding |
| GET/PATCH | /service-providers/:id | |
| POST | /service-providers/:id/categories | Assign supported categories |
| GET/POST | /service-providers/:id/technicians | Provider Admin manages own |
| GET/PATCH | /technicians/:id | |

## Service Categories
| Method | Path | Description |
|---|---|---|
| GET | /service-categories | **Implemented** — flat list (no tree yet), any authenticated caller, for request-creation pickers |
| GET/POST | /service-categories | Tree (parent/child), management CRUD — not yet built |
| GET/PATCH | /service-categories/:id | |

## Maintenance Requests
*Legend: **Implemented** = real, tested code in `apps/api/src/modules/requests`; unmarked rows
are later-phase plans (Quotations/Scheduling/Work Orders/SLA) not yet built.*

| Method | Path | Description |
|---|---|---|
| POST | /requests | **Implemented** — resident/ops creates; server derives org/building/unit from the caller (or `residentUserId` for staff-on-behalf-of) |
| GET | /requests | **Implemented** — filterable by status/priority/building/category/search; resident-scoped to own, staff org-wide |
| GET | /requests/:id | **Implemented** — full detail incl. status history; `internalNotes` redacted for residents |
| PATCH | /requests/:id | **Implemented** — metadata only (priority, notes, contact info); residents may only edit a narrow allowlisted subset of fields |
| PATCH | /requests/:id/status | **Implemented** — matrix-enforced transition engine (`packages/shared-types/src/request-actions.ts`); replaces the originally-planned `POST /requests/:id/transition` path/verb |
| POST | /requests/:id/attachments | **Implemented** — multipart upload (photo/video/PDF), disk-backed `StorageService` today, swappable for S3/MinIO |
| GET | /requests/:id/attachments | **Implemented** — list |
| GET | /requests/:id/attachments/:attachmentId | **Implemented** — download/stream |
| POST | /requests/:id/escalations | Raise escalation — not yet built as its own resource (today: `PATCH .../status` with `toStatus: ESCALATED`) |
| POST | /requests/:id/complaints | Raise complaint — not yet built |

## WhatsApp Intake
See [whatsapp-intake.md](../integrations/whatsapp-intake.md) for the full design.

| Method | Path | Description |
|---|---|---|
| GET | /integrations/whatsapp/webhook | **Implemented** — Meta's verification handshake (`hub.mode`/`hub.verify_token`/`hub.challenge`); unauthenticated |
| POST | /integrations/whatsapp/webhook | **Implemented** — inbound message delivery, HMAC-signature-verified, rule-based classifier, creates a ticket via the same `RequestsService` as the authenticated path |

## Quotations
| Method | Path | Description |
|---|---|---|
| GET | /requests/:id/eligible-providers | **Implemented** (not in the original catalogue) — approved ServiceProviders covering the request's service category, for the invite picker |
| POST | /requests/:id/quotation-requests | **Implemented** — invite one or more ServiceProviders; auto-transitions QUOTATION_REQUIRED → QUOTATION_REQUESTED on first invite |
| GET | /requests/:id/quotation-requests | **Implemented** — list invitations + their quotations for a request (reviewer-scoped) |
| GET | /quotation-requests | **Implemented** (not in the original catalogue) — the signed-in provider's own inbox of invitations across every request |
| POST | /quotation-requests/:id/respond | **Implemented** — provider accepts/declines; provider-scoped (own invitation only) |
| POST | /quotation-requests/:id/quotations | **Implemented** — provider submits quotation (new version if one already exists); totals (subtotal/VAT/total) computed server-side, never trusted from the client; auto-transitions QUOTATION_REQUESTED → QUOTATION_RECEIVED on first submission |
| GET | /requests/:id/quotations/compare | **Implemented** — latest version per invited provider, sorted by total amount |
| GET | /quotations/:id | **Implemented** — single quotation |
| POST | /quotations/:id/request-revision | **Implemented** — reviewer asks for changes; quotation → REVISION_REQUESTED, request → QUOTATION_REQUESTED so the provider can resubmit |
| POST | /quotations/:id/submit-for-approval | **Implemented** (not in the original catalogue — added to match status-transition-matrix.md's distinct "Quotation Received → Awaiting Approval" step) — routes to the `ApprovalPolicy` band covering the total amount; auto-approves immediately if the band says so, else creates a PENDING `QuotationApproval` |
| POST | /quotations/:id/approve | **Implemented** — band-gated: SSA/ADM unconditionally, others only if their role matches the policy's `approverRoleKey`; approving rejects every other in-play quotation on the same request |
| POST | /quotations/:id/reject | **Implemented** — same band gating as approve; terminally rejects the request with the given reason |

## Scheduling
| Method | Path | Description |
|---|---|---|
| POST | /requests/:id/appointments | Provider proposes slot(s) |
| POST | /appointments/:id/confirm | Resident/PM confirms |
| POST | /appointments/:id/reschedule | |
| POST | /appointments/:id/cancel | |
| GET | /technicians/:id/schedule | Conflict-check source of truth |

## Work Orders
| Method | Path | Description |
|---|---|---|
| GET | /work-orders | Filterable list |
| GET | /work-orders/:id | |
| POST | /work-orders/:id/assign-technician | |
| POST | /work-orders/:id/status | Transition (Checked In → ... → Completed) |
| POST | /work-orders/:id/materials | |
| POST | /work-orders/:id/attachments | Before/after photos |
| POST | /work-orders/:id/confirm | Resident confirms completion |
| POST | /work-orders/:id/rework | Resident requests rework |
| POST | /work-orders/:id/ratings | Resident rates |

## SLA
| Method | Path | Description |
|---|---|---|
| GET/POST | /sla-policies | |
| GET/PATCH | /sla-policies/:id | |
| GET | /requests/:id/sla | Timer state, pauses, warnings/breaches |
| GET | /sla/dashboard | Aggregated warnings/breaches for dashboard |

## Contracts
| Method | Path | Description |
|---|---|---|
| GET/POST | /contracts | |
| GET/PATCH | /contracts/:id | |
| POST | /contracts/:id/attachments | |
| GET | /contracts/expiring | Upcoming expiry reminders |

## Invoices & Payments
| Method | Path | Description |
|---|---|---|
| GET/POST | /invoices | |
| GET/PATCH | /invoices/:id | |
| POST | /invoices/:id/approve | |
| POST | /invoices/:id/reject | |
| POST | /invoices/:id/payments | Record manual payment |

## Notifications
| Method | Path | Description |
|---|---|---|
| GET | /notifications | Current user's inbox |
| POST | /notifications/:id/read | |
| GET/PATCH | /notification-templates | Admin edits copy |

## Reports & Dashboards
| Method | Path | Description |
|---|---|---|
| GET | /dashboards/belden | |
| GET | /dashboards/property-manager | |
| GET | /dashboards/service-provider | |
| GET | /reports/:reportKey/export | CSV/Excel, async via worker + signed download link for large exports |

## Audit
| Method | Path | Description |
|---|---|---|
| GET | /audit-logs | Filterable, Auditor/Admin only |

## System Configuration
| Method | Path | Description |
|---|---|---|
| GET/PATCH | /system-configuration | Key-value, Admin only |

## Health
| Method | Path | Description |
|---|---|---|
| GET | /health | Liveness |
| GET | /health/db | DB connectivity |
| GET | /health/redis | Redis connectivity |
