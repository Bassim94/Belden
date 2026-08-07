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
| GET/POST | /service-categories | Tree (parent/child) |
| GET/PATCH | /service-categories/:id | |

## Maintenance Requests
| Method | Path | Description |
|---|---|---|
| POST | /requests | Resident/Ops creates |
| GET | /requests | List, heavily filterable (status, priority, building, category, provider, dateRange) |
| GET | /requests/:id | Full detail incl. current SLA state |
| PATCH | /requests/:id | Update classification/priority/notes |
| POST | /requests/:id/transition | `{ toStatus, notes }` — validated server-side |
| GET | /requests/:id/history | Status history |
| POST | /requests/:id/attachments | Upload (multipart → signed S3 upload) |
| GET | /requests/:id/attachments | |
| POST | /requests/:id/escalations | Raise escalation |
| POST | /requests/:id/complaints | Raise complaint |

## Quotations
| Method | Path | Description |
|---|---|---|
| POST | /requests/:id/quotation-requests | Invite provider(s) |
| POST | /quotation-requests/:id/respond | Provider accepts/declines |
| POST | /quotation-requests/:id/quotations | Provider submits quotation (new version if exists) |
| GET | /requests/:id/quotations/compare | Side-by-side comparison payload |
| GET | /quotations/:id | Single quotation + version history |
| POST | /quotations/:id/request-revision | Ops/PM requests changes |
| POST | /quotations/:id/approve | Approve (permission + band checked) |
| POST | /quotations/:id/reject | Reject with reason |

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
