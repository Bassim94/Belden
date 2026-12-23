# Database Table Catalogue

Conventions: every table has `id UUID PK default gen_random_uuid()`, `created_at`,
`updated_at` (auto), and `deleted_at NULL` (soft delete) unless marked **[append-only]** (no
soft delete, no update — audit/history tables) or **[system]** (singleton/reference data).
Monetary columns are `INTEGER` minor units (halalas) unless noted. This catalogue is the basis
for the Prisma schema in `apps/api/prisma/schema.prisma`.

## Core / Platform

### organization
| Column | Type | Notes |
|---|---|---|
| name | text | |
| legal_name | text | nullable |
| status | enum(active, suspended) | |

### user
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK→organization | nullable — resident/provider/PM users are scoped via membership tables below, not directly to one org |
| email | citext | unique, nullable (mobile-only residents) |
| phone | text | unique, nullable |
| password_hash | text | nullable (OTP-only accounts) |
| full_name | text | |
| preferred_locale | enum(ar, en) | default en |
| status | enum(active, invited, suspended, deactivated) | |
| last_login_at | timestamptz | nullable |

### role
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK, nullable | null = global system role template |
| key | text | e.g. `BELDEN_SUPER_ADMIN`, unique per org |
| name_en / name_ar | text | |
| is_system | boolean | seeded roles are not deletable |

### permission **[system]**
| Column | Type | Notes |
|---|---|---|
| key | text unique | e.g. `request.create` |
| description | text | |
| group | text | e.g. `Requests`, for UI grouping |

### role_permission
| Column | Type | Notes |
|---|---|---|
| role_id | uuid FK→role | |
| permission_id | uuid FK→permission | unique(role_id, permission_id) |

### user_role
| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK→user | |
| role_id | uuid FK→role | |
| scope_type | enum(ORGANIZATION, PROPERTY_MANAGER, SERVICE_PROVIDER, BUILDING, GLOBAL) | resolves tenant context |
| scope_id | uuid nullable | id of the scope_type entity |

### refresh_token **[append-only-ish]**
| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK | |
| token_hash | text | |
| family_id | uuid | for rotation/reuse detection |
| revoked_at | timestamptz nullable | |
| expires_at | timestamptz | |
| user_agent / ip | text | |

### otp_code
| Column | Type | Notes |
|---|---|---|
| identifier | text | email or phone |
| code_hash | text | |
| purpose | enum(LOGIN, STEP_UP, VERIFY_CONTACT) | |
| expires_at | timestamptz | |
| consumed_at | timestamptz nullable | |
| attempt_count | int default 0 | |

### attachment
| Column | Type | Notes |
|---|---|---|
| owner_type | enum(REQUEST, WORK_ORDER, QUOTATION, CONTRACT, INVOICE, COMPLAINT) | |
| owner_id | uuid | |
| file_key | text | storage object key, never the public URL |
| file_name | text | |
| mime_type | text | |
| size_bytes | bigint | |
| kind | enum(IMAGE, VIDEO, DOCUMENT) | |
| scan_status | enum(PENDING, CLEAN, INFECTED, SKIPPED) | default PENDING |
| thumbnail_key | text nullable | |
| uploaded_by_user_id | uuid FK→user | |

### notification_template **[system]**
| Column | Type | Notes |
|---|---|---|
| event_type | text | e.g. `REQUEST_SUBMITTED` |
| locale | enum(ar, en) | |
| channel | enum(IN_APP, EMAIL, PUSH, SMS, WHATSAPP) | |
| subject | text nullable | |
| body | text | supports `{{placeholders}}` |
| unique(event_type, locale, channel) | | |

### notification
| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK→user | |
| event_type | text | |
| channel | enum(IN_APP, EMAIL, PUSH, SMS, WHATSAPP) | |
| payload | jsonb | |
| status | enum(PENDING, SENT, FAILED, READ) | |
| sent_at / read_at | timestamptz nullable | |
| related_entity_type / related_entity_id | text / uuid nullable | |

### audit_log **[append-only]**
| Column | Type | Notes |
|---|---|---|
| user_id | uuid nullable (system actions) | |
| organization_id | uuid nullable | |
| action | text | e.g. `request.status_change` |
| entity_type | text | |
| entity_id | uuid | |
| previous_value | jsonb nullable | |
| new_value | jsonb nullable | |
| ip_address | inet nullable | |
| user_agent | text nullable | |
| source_app | enum(ADMIN_WEB, PROVIDER_WEB, PM_WEB, RESIDENT_MOBILE, SYSTEM) | |
| occurred_at | timestamptz | indexed |

### system_configuration **[system]**
| Column | Type | Notes |
|---|---|---|
| key | text unique | e.g. `vat.percentage`, `sla.warning_threshold_pct` |
| value | jsonb | |
| description | text | |

## Directory

### property_manager
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK | |
| name | text | |
| status | enum(active, inactive) | |

### building
| Column | Type | Notes |
|---|---|---|
| property_manager_id | uuid FK | |
| name | text | |
| address | text | |
| city | text | |
| owner_user_id | uuid FK→user nullable | Building Owner role holder |

### floor
| Column | Type | Notes |
|---|---|---|
| building_id | uuid FK | |
| label | text | e.g. "Ground", "3" |
| sort_order | int | |

### unit
| Column | Type | Notes |
|---|---|---|
| floor_id | uuid FK | |
| unit_number | text | |
| unit_type | enum(RESIDENTIAL, COMMERCIAL) | |

### resident_profile
| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK unique | 1:1 with user where role=Resident |
| national_id | text nullable | |
| emergency_contact | text nullable | |

### occupancy
| Column | Type | Notes |
|---|---|---|
| unit_id | uuid FK | |
| resident_user_id | uuid FK→user | |
| role | enum(PRIMARY, SECONDARY) | |
| start_date | date | |
| end_date | date nullable | |
| status | enum(ACTIVE, ENDED) | |

### service_provider
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK | approving org |
| legal_name | text | |
| status | enum(PENDING_APPROVAL, APPROVED, SUSPENDED, REJECTED) | |
| average_rating | numeric(3,2) | denormalized, recomputed on new rating |

### provider_category
| Column | Type | Notes |
|---|---|---|
| service_provider_id | uuid FK | |
| service_category_id | uuid FK | unique(service_provider_id, service_category_id) |

### technician
| Column | Type | Notes |
|---|---|---|
| service_provider_id | uuid FK | |
| user_id | uuid FK unique | technician login identity |
| skill_tags | text[] | |
| status | enum(ACTIVE, INACTIVE) | |

### service_category
| Column | Type | Notes |
|---|---|---|
| key | text unique | stable slug (e.g. `HVAC`, `GENERAL`); used by classifiers/seeds, never the display name |
| parent_id | uuid FK→service_category nullable | null = top-level category |
| name_en / name_ar | text | |
| default_sla_policy_id | uuid FK→sla_policy nullable | |

### request_number_sequence
| Column | Type | Notes |
|---|---|---|
| year | int PK | calendar year |
| last_value | int | atomically incremented to mint `request_number` |

## Maintenance Operations

### maintenance_request
| Column | Type | Notes |
|---|---|---|
| request_number | text unique | `BEL-YYYY-000001`, generated from `request_number_seq` |
| organization_id | uuid FK | |
| property_manager_id | uuid FK | |
| building_id | uuid FK | |
| floor_id | uuid FK nullable | |
| unit_id | uuid FK | |
| resident_user_id | uuid FK→user | |
| service_category_id | uuid FK | |
| service_subcategory_id | uuid FK nullable | |
| title | text | |
| description | text | |
| priority | enum(LOW, MEDIUM, HIGH, URGENT) | |
| source | enum(RESIDENT_APP, ADMIN_WEB, PHONE, EMAIL, WHATSAPP) | |
| status | enum(...23 statuses, see status-transition-matrix) | |
| preferred_visit_windows | jsonb | array of {date, from, to} |
| access_instructions | text nullable | |
| contact_phone / contact_name | text | |
| assigned_service_provider_id | uuid FK nullable | |
| assigned_technician_id | uuid FK nullable | |
| sla_policy_id | uuid FK nullable | |
| response_deadline / resolution_deadline | timestamptz nullable | |
| completed_at / closed_at | timestamptz nullable | |
| cancellation_reason / rejection_reason / escalation_reason | text nullable | |
| internal_notes | text nullable | never resident-visible |
| customer_visible_notes | text nullable | |

### request_status_history **[append-only]**
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| previous_status / new_status | text | |
| changed_by_user_id | uuid FK | |
| changed_by_role | text | snapshot, in case role changes later |
| notes | text nullable | |
| source_app | enum(...) | |
| ip_address | inet nullable | |
| occurred_at | timestamptz | |

### sla_policy
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK | |
| contract_id / property_manager_id / building_id / service_category_id / priority | nullable FKs/enum | most-specific-match resolution |
| response_minutes, first_response_minutes, quotation_request_minutes, quotation_received_minutes, quotation_approval_minutes, provider_assignment_minutes, scheduling_minutes, arrival_minutes, resolution_minutes, closure_minutes | int | per-stage target durations |
| warning_threshold_pct | int default 80 | |

### sla_timer_event **[append-only]**
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| stage | text | which SLA stage this timer covers |
| event_type | enum(START, PAUSE, RESUME, STOP) | |
| pause_reason | enum(RESIDENT_INFO, CUSTOMER_APPROVAL, BUILDING_ACCESS, MATERIAL_APPROVAL, EXTERNAL_APPROVAL) nullable | |
| occurred_at | timestamptz | |
| recorded_by_user_id | uuid nullable | null = system |

### sla_event **[append-only]**
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| stage | text | |
| type | enum(WARNING, BREACH) | |
| occurred_at | timestamptz | |

### escalation
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| reason | text | |
| raised_by_user_id | uuid FK | |
| assigned_to_user_id | uuid nullable | |
| status | enum(OPEN, IN_PROGRESS, RESOLVED) | |
| resolved_at | timestamptz nullable | |

### complaint
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK nullable | |
| raised_by_user_id | uuid FK | |
| category | text | |
| description | text | |
| status | enum(OPEN, IN_PROGRESS, RESOLVED, REJECTED) | |

### rating
| Column | Type | Notes |
|---|---|---|
| work_order_id | uuid FK unique | one rating per completed work order |
| rated_by_user_id | uuid FK | |
| service_provider_id | uuid FK | denormalized for fast aggregation |
| score | int | 1-5 |
| comment | text nullable | |

## Quotation & Approval

### quotation_request
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| service_provider_id | uuid FK | |
| status | enum(SENT, ACCEPTED, DECLINED, EXPIRED) | invitation-level status |
| invited_by_user_id | uuid FK | |
| responded_at | timestamptz nullable | |

### quotation
| Column | Type | Notes |
|---|---|---|
| quotation_number | text unique | |
| quotation_request_id | uuid FK | |
| maintenance_request_id | uuid FK | denormalized for query speed |
| service_provider_id | uuid FK | |
| version | int | |
| labour_cost, material_cost, transportation_cost, additional_cost, discount | int (minor units) | |
| subtotal, vat_percentage, vat_amount, total_amount | int/numeric | vat_percentage numeric(5,2) |
| estimated_duration_minutes | int | |
| proposed_appointment_date | timestamptz nullable | |
| scope_of_work / exclusions | text | |
| warranty_period_days | int nullable | |
| validity_date | date | |
| provider_notes | text nullable | |
| status | enum(DRAFT, SUBMITTED, UNDER_REVIEW, REVISION_REQUESTED, REVISED, APPROVED, REJECTED, EXPIRED, WITHDRAWN) | |
| submitted_at, approved_at | timestamptz nullable | |
| approved_by_user_id | uuid nullable | |
| rejection_reason | text nullable | |
| unique(quotation_request_id, version) | | |

### approval_policy
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid FK | |
| contract_id | uuid FK nullable | |
| min_amount / max_amount | int nullable | band boundaries, minor units |
| approver_role_key | text | e.g. `BELDEN_OPERATIONS_AGENT` |
| auto_approve | boolean default false | |

### quotation_approval
| Column | Type | Notes |
|---|---|---|
| quotation_id | uuid FK | |
| approval_policy_id | uuid FK nullable | |
| level | int | 1 = first approver, 2 = escalated approver, etc. |
| assigned_approver_user_id | uuid nullable | |
| status | enum(PENDING, APPROVED, REJECTED, DELEGATED) | |
| decided_at | timestamptz nullable | |
| comments / rejection_reason | text nullable | |
| delegated_to_user_id | uuid nullable | |

## Scheduling & Work Orders

### appointment
| Column | Type | Notes |
|---|---|---|
| maintenance_request_id | uuid FK | |
| quotation_id | uuid FK nullable | |
| proposed_by_user_id | uuid FK | |
| proposed_start / proposed_end | timestamptz | |
| status | enum(PROPOSED, RESIDENT_CONFIRMED, PM_CONFIRMED, CONFIRMED, RESCHEDULED, CANCELLED, MISSED) | |
| confirmed_at | timestamptz nullable | |

### appointment_history **[append-only]**
| Column | Type | Notes |
|---|---|---|
| appointment_id | uuid FK | |
| previous_status / new_status | text | |
| changed_by_user_id | uuid FK | |
| reason | text nullable | |
| occurred_at | timestamptz | |

### work_order
| Column | Type | Notes |
|---|---|---|
| work_order_number | text unique | |
| maintenance_request_id | uuid FK | |
| quotation_id | uuid FK | the approved quotation version |
| service_provider_id | uuid FK | |
| technician_id | uuid FK nullable | |
| scheduled_at | timestamptz nullable | |
| checked_in_at, work_started_at, work_completed_at | timestamptz nullable | |
| diagnosis / work_performed / technician_notes / internal_notes | text nullable | |
| status | enum(CREATED, SCHEDULED, TECHNICIAN_ASSIGNED, TECHNICIAN_DISPATCHED, CHECKED_IN, IN_PROGRESS, PENDING_MATERIAL, SUSPENDED, COMPLETED, AWAITING_CONFIRMATION, REWORK_REQUIRED, CLOSED, CANCELLED) | |
| resident_confirmed_at | timestamptz nullable | |
| resident_signature_key | text nullable | storage key for signature image |
| rework_status | enum(NONE, REQUESTED, IN_PROGRESS, RESOLVED) default NONE | |
| rework_reason | text nullable | |

### work_order_material
| Column | Type | Notes |
|---|---|---|
| work_order_id | uuid FK | |
| name | text | |
| quantity | numeric | |
| unit | text | e.g. "pcs", "m" |
| unit_cost | int nullable | |

## Commercial

### contract
| Column | Type | Notes |
|---|---|---|
| contract_number | text unique | |
| contract_type | enum(PROPERTY_MANAGEMENT, BUILDING_SERVICE, SERVICE_PROVIDER, FRAMEWORK) | |
| organization_id | uuid FK | |
| counterparty_type | enum(PROPERTY_MANAGER, SERVICE_PROVIDER) | |
| counterparty_id | uuid | polymorphic per counterparty_type |
| start_date / end_date / renewal_date | date | |
| status | enum(DRAFT, ACTIVE, EXPIRING, EXPIRED, TERMINATED) | |
| excluded_services | text[] | |
| commission_percentage | numeric(5,2) nullable | |
| fixed_monthly_fee | int nullable | |
| transaction_fee | int nullable | |
| payment_terms | text nullable | |
| contract_owner_user_id | uuid FK | |
| notes | text nullable | |

### contract_building (join)
| Column | Type | Notes |
|---|---|---|
| contract_id | uuid FK | |
| building_id | uuid FK | |

### contract_unit (join, optional coverage)
| Column | Type | Notes |
|---|---|---|
| contract_id | uuid FK | |
| unit_id | uuid FK | |

### contract_service_category (join)
| Column | Type | Notes |
|---|---|---|
| contract_id | uuid FK | |
| service_category_id | uuid FK | |

### invoice
| Column | Type | Notes |
|---|---|---|
| invoice_number | text unique | |
| service_provider_id | uuid FK | |
| property_manager_id | uuid FK | |
| building_id | uuid FK | |
| maintenance_request_id | uuid FK | |
| work_order_id | uuid FK | |
| quotation_id | uuid FK | |
| labour_amount, material_amount, other_costs, vat_amount, total_amount | int | minor units |
| invoice_date / due_date | date | |
| status | enum(DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, PARTIALLY_PAID, PAID, OVERDUE, CANCELLED) | |
| payment_date | date nullable | |
| payment_reference | text nullable | |
| approval_status | enum(PENDING, APPROVED, REJECTED) | |
| rejection_reason | text nullable | |

### payment
| Column | Type | Notes |
|---|---|---|
| invoice_id | uuid FK | |
| amount | int | minor units |
| paid_at | timestamptz | |
| method | enum(BANK_TRANSFER, CHEQUE, OTHER) | manual-entry only in MVP |
| reference | text nullable | |
| recorded_by_user_id | uuid FK | |

## Sequences
- `request_number_seq` (per calendar year, resets — application logic zero-pads to 6 digits).
- `quotation_number_seq`, `work_order_number_seq`, `invoice_number_seq`, `contract_number_seq`
  follow the same pattern with their own prefixes (`QUO-`, `WO-`, `INV-`, `CTR-`).

## Indexing notes
- Every FK column is indexed.
- `maintenance_request(organization_id, status)`, `(building_id, status)`,
  `(assigned_service_provider_id, status)` composite indexes for dashboard queries.
- `audit_log(entity_type, entity_id)` and `(organization_id, occurred_at)` for lookups.
- `notification(user_id, status)` for the in-app inbox.
