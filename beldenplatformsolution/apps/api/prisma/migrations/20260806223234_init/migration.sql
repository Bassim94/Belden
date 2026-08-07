-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('en', 'ar');

-- CreateEnum
CREATE TYPE "UserRoleScopeType" AS ENUM ('ORGANIZATION', 'PROPERTY_MANAGER', 'SERVICE_PROVIDER', 'BUILDING', 'GLOBAL');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN', 'STEP_UP', 'VERIFY_CONTACT');

-- CreateEnum
CREATE TYPE "AttachmentOwnerType" AS ENUM ('REQUEST', 'WORK_ORDER', 'QUOTATION', 'CONTRACT', 'INVOICE', 'COMPLAINT');

-- CreateEnum
CREATE TYPE "AttachmentKind" AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "AttachmentScanStatus" AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'PUSH', 'SMS', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');

-- CreateEnum
CREATE TYPE "SourceApp" AS ENUM ('ADMIN_WEB', 'PROVIDER_WEB', 'PROPERTY_MANAGER_WEB', 'RESIDENT_MOBILE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "PropertyManagerStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "UnitType" AS ENUM ('RESIDENTIAL', 'COMMERCIAL');

-- CreateEnum
CREATE TYPE "OccupancyRole" AS ENUM ('PRIMARY', 'SECONDARY');

-- CreateEnum
CREATE TYPE "OccupancyStatus" AS ENUM ('ACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "ServiceProviderStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'SUSPENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TechnicianStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "RequestPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "RequestSource" AS ENUM ('RESIDENT_APP', 'ADMIN_WEB', 'PHONE', 'EMAIL');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'QUOTATION_REQUIRED', 'QUOTATION_REQUESTED', 'QUOTATION_RECEIVED', 'AWAITING_APPROVAL', 'APPROVED', 'PROVIDER_ASSIGNED', 'VISIT_PROPOSED', 'VISIT_SCHEDULED', 'TECHNICIAN_ASSIGNED', 'TECHNICIAN_DISPATCHED', 'WORK_IN_PROGRESS', 'PENDING_MATERIAL', 'PENDING_EXTERNAL_APPROVAL', 'PENDING_CUSTOMER_CONFIRMATION', 'COMPLETED', 'REWORK_REQUIRED', 'CLOSED', 'CANCELLED', 'REJECTED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "SlaTimerEventType" AS ENUM ('START', 'PAUSE', 'RESUME', 'STOP');

-- CreateEnum
CREATE TYPE "SlaPauseReason" AS ENUM ('RESIDENT_INFO', 'CUSTOMER_APPROVAL', 'BUILDING_ACCESS', 'MATERIAL_APPROVAL', 'EXTERNAL_APPROVAL');

-- CreateEnum
CREATE TYPE "SlaEventType" AS ENUM ('WARNING', 'BREACH');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "QuotationRequestStatus" AS ENUM ('SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'REVISED', 'APPROVED', 'REJECTED', 'EXPIRED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "QuotationApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'DELEGATED');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PROPOSED', 'RESIDENT_CONFIRMED', 'PM_CONFIRMED', 'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'MISSED');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('CREATED', 'SCHEDULED', 'TECHNICIAN_ASSIGNED', 'TECHNICIAN_DISPATCHED', 'CHECKED_IN', 'IN_PROGRESS', 'PENDING_MATERIAL', 'SUSPENDED', 'COMPLETED', 'AWAITING_CONFIRMATION', 'REWORK_REQUIRED', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReworkStatus" AS ENUM ('NONE', 'REQUESTED', 'IN_PROGRESS', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('PROPERTY_MANAGEMENT', 'BUILDING_SERVICE', 'SERVICE_PROVIDER', 'FRAMEWORK');

-- CreateEnum
CREATE TYPE "ContractCounterpartyType" AS ENUM ('PROPERTY_MANAGER', 'SERVICE_PROVIDER');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRING', 'EXPIRED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvoiceApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'CHEQUE', 'OTHER');

-- CreateTable
CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legal_name" TEXT,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "password_hash" TEXT,
    "full_name" TEXT NOT NULL,
    "preferred_locale" "Locale" NOT NULL DEFAULT 'en',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT,
    "key" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "group" TEXT NOT NULL,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_role" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "scope_type" "UserRoleScopeType" NOT NULL,
    "scope_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" TEXT NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_code" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_code_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachment" (
    "id" TEXT NOT NULL,
    "owner_type" "AttachmentOwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "kind" "AttachmentKind" NOT NULL,
    "scan_status" "AttachmentScanStatus" NOT NULL DEFAULT 'PENDING',
    "thumbnail_key" TEXT,
    "uploaded_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_template" (
    "id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "locale" "Locale" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,

    CONSTRAINT "notification_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sent_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "organization_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "previous_value" JSONB,
    "new_value" JSONB,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "source_app" "SourceApp" NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_configuration" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "system_configuration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_manager" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "PropertyManagerStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "property_manager_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "building" (
    "id" TEXT NOT NULL,
    "property_manager_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "owner_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "building_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "floor" (
    "id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "floor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unit" (
    "id" TEXT NOT NULL,
    "floor_id" TEXT NOT NULL,
    "unit_number" TEXT NOT NULL,
    "unit_type" "UnitType" NOT NULL DEFAULT 'RESIDENTIAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resident_profile" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "national_id" TEXT,
    "emergency_contact" TEXT,

    CONSTRAINT "resident_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occupancy" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "resident_user_id" TEXT NOT NULL,
    "role" "OccupancyRole" NOT NULL DEFAULT 'PRIMARY',
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "status" "OccupancyStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occupancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_provider" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "legal_name" TEXT NOT NULL,
    "status" "ServiceProviderStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "average_rating" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "service_provider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_category" (
    "id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "service_category_id" TEXT NOT NULL,

    CONSTRAINT "provider_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technician" (
    "id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "skill_tags" TEXT[],
    "status" "TechnicianStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "technician_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_category" (
    "id" TEXT NOT NULL,
    "parent_id" TEXT,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "default_sla_policy_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "service_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_request" (
    "id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "property_manager_id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,
    "floor_id" TEXT,
    "unit_id" TEXT NOT NULL,
    "resident_user_id" TEXT NOT NULL,
    "service_category_id" TEXT NOT NULL,
    "service_subcategory_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "RequestPriority" NOT NULL DEFAULT 'MEDIUM',
    "source" "RequestSource" NOT NULL DEFAULT 'RESIDENT_APP',
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "preferred_visit_windows" JSONB,
    "access_instructions" TEXT,
    "contact_phone" TEXT,
    "contact_name" TEXT,
    "assigned_service_provider_id" TEXT,
    "assigned_technician_id" TEXT,
    "sla_policy_id" TEXT,
    "response_deadline" TIMESTAMP(3),
    "resolution_deadline" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "cancellation_reason" TEXT,
    "rejection_reason" TEXT,
    "escalation_reason" TEXT,
    "internal_notes" TEXT,
    "customer_visible_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_status_history" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "previous_status" TEXT,
    "new_status" TEXT NOT NULL,
    "changed_by_user_id" TEXT NOT NULL,
    "changed_by_role" TEXT NOT NULL,
    "notes" TEXT,
    "source_app" "SourceApp" NOT NULL,
    "ip_address" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_policy" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "property_manager_id" TEXT,
    "building_id" TEXT,
    "service_category_id" TEXT,
    "priority" "RequestPriority",
    "response_minutes" INTEGER,
    "first_response_minutes" INTEGER,
    "quotation_request_minutes" INTEGER,
    "quotation_received_minutes" INTEGER,
    "quotation_approval_minutes" INTEGER,
    "provider_assignment_minutes" INTEGER,
    "scheduling_minutes" INTEGER,
    "arrival_minutes" INTEGER,
    "resolution_minutes" INTEGER,
    "closure_minutes" INTEGER,
    "warning_threshold_pct" INTEGER NOT NULL DEFAULT 80,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_timer_event" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "event_type" "SlaTimerEventType" NOT NULL,
    "pause_reason" "SlaPauseReason",
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_user_id" TEXT,

    CONSTRAINT "sla_timer_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_event" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "type" "SlaEventType" NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sla_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escalation" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "raised_by_user_id" TEXT NOT NULL,
    "assigned_to_user_id" TEXT,
    "status" "EscalationStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT,
    "raised_by_user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rating" (
    "id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "rated_by_user_id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_request" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "status" "QuotationRequestStatus" NOT NULL DEFAULT 'SENT',
    "invited_by_user_id" TEXT NOT NULL,
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation" (
    "id" TEXT NOT NULL,
    "quotation_number" TEXT NOT NULL,
    "quotation_request_id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "labour_cost" INTEGER NOT NULL DEFAULT 0,
    "material_cost" INTEGER NOT NULL DEFAULT 0,
    "transportation_cost" INTEGER NOT NULL DEFAULT 0,
    "additional_cost" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "vat_percentage" DECIMAL(5,2) NOT NULL DEFAULT 15,
    "vat_amount" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL DEFAULT 0,
    "estimated_duration_minutes" INTEGER,
    "proposed_appointment_date" TIMESTAMP(3),
    "scope_of_work" TEXT,
    "exclusions" TEXT,
    "warranty_period_days" INTEGER,
    "validity_date" TIMESTAMP(3),
    "provider_notes" TEXT,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "approved_by_user_id" TEXT,
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_policy" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "min_amount" INTEGER,
    "max_amount" INTEGER,
    "approver_role_key" TEXT NOT NULL,
    "auto_approve" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_approval" (
    "id" TEXT NOT NULL,
    "quotation_id" TEXT NOT NULL,
    "approval_policy_id" TEXT,
    "level" INTEGER NOT NULL DEFAULT 1,
    "assigned_approver_user_id" TEXT,
    "status" "QuotationApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "decided_at" TIMESTAMP(3),
    "comments" TEXT,
    "rejection_reason" TEXT,
    "delegated_to_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment" (
    "id" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "quotation_id" TEXT,
    "proposed_by_user_id" TEXT NOT NULL,
    "proposed_start" TIMESTAMP(3) NOT NULL,
    "proposed_end" TIMESTAMP(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PROPOSED',
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_history" (
    "id" TEXT NOT NULL,
    "appointment_id" TEXT NOT NULL,
    "previous_status" TEXT,
    "new_status" TEXT NOT NULL,
    "changed_by_user_id" TEXT NOT NULL,
    "reason" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order" (
    "id" TEXT NOT NULL,
    "work_order_number" TEXT NOT NULL,
    "maintenance_request_id" TEXT NOT NULL,
    "quotation_id" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "technician_id" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "checked_in_at" TIMESTAMP(3),
    "work_started_at" TIMESTAMP(3),
    "work_completed_at" TIMESTAMP(3),
    "diagnosis" TEXT,
    "work_performed" TEXT,
    "technician_notes" TEXT,
    "internal_notes" TEXT,
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'CREATED',
    "resident_confirmed_at" TIMESTAMP(3),
    "resident_signature_key" TEXT,
    "rework_status" "ReworkStatus" NOT NULL DEFAULT 'NONE',
    "rework_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_material" (
    "id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unit" TEXT NOT NULL,
    "unit_cost" INTEGER,

    CONSTRAINT "work_order_material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract" (
    "id" TEXT NOT NULL,
    "contract_number" TEXT NOT NULL,
    "contract_type" "ContractType" NOT NULL,
    "organization_id" TEXT NOT NULL,
    "counterparty_type" "ContractCounterpartyType" NOT NULL,
    "counterparty_id" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "renewal_date" TIMESTAMP(3),
    "status" "ContractStatus" NOT NULL DEFAULT 'DRAFT',
    "excluded_services" TEXT[],
    "commission_percentage" DECIMAL(5,2),
    "fixed_monthly_fee" INTEGER,
    "transaction_fee" INTEGER,
    "payment_terms" TEXT,
    "contract_owner_user_id" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_building" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,

    CONSTRAINT "contract_building_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_unit" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,

    CONSTRAINT "contract_unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_service_category" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "service_category_id" TEXT NOT NULL,

    CONSTRAINT "contract_service_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice" (
    "id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "service_provider_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "maintenance_request_id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "quotation_id" TEXT NOT NULL,
    "labour_amount" INTEGER NOT NULL DEFAULT 0,
    "material_amount" INTEGER NOT NULL DEFAULT 0,
    "other_costs" INTEGER NOT NULL DEFAULT 0,
    "vat_amount" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL DEFAULT 0,
    "invoice_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "payment_date" TIMESTAMP(3),
    "payment_reference" TEXT,
    "approval_status" "InvoiceApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paid_at" TIMESTAMP(3) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "reference" TEXT,
    "recorded_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_phone_key" ON "user"("phone");

-- CreateIndex
CREATE INDEX "user_organization_id_idx" ON "user"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_organization_id_key_key" ON "role"("organization_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "permission_key_key" ON "permission"("key");

-- CreateIndex
CREATE UNIQUE INDEX "role_permission_role_id_permission_id_key" ON "role_permission"("role_id", "permission_id");

-- CreateIndex
CREATE INDEX "user_role_user_id_idx" ON "user_role"("user_id");

-- CreateIndex
CREATE INDEX "user_role_scope_type_scope_id_idx" ON "user_role"("scope_type", "scope_id");

-- CreateIndex
CREATE INDEX "refresh_token_user_id_idx" ON "refresh_token"("user_id");

-- CreateIndex
CREATE INDEX "refresh_token_family_id_idx" ON "refresh_token"("family_id");

-- CreateIndex
CREATE INDEX "otp_code_identifier_purpose_idx" ON "otp_code"("identifier", "purpose");

-- CreateIndex
CREATE INDEX "attachment_owner_type_owner_id_idx" ON "attachment"("owner_type", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_template_event_type_locale_channel_key" ON "notification_template"("event_type", "locale", "channel");

-- CreateIndex
CREATE INDEX "notification_user_id_status_idx" ON "notification"("user_id", "status");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_organization_id_occurred_at_idx" ON "audit_log"("organization_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "system_configuration_key_key" ON "system_configuration"("key");

-- CreateIndex
CREATE INDEX "property_manager_organization_id_idx" ON "property_manager"("organization_id");

-- CreateIndex
CREATE INDEX "building_property_manager_id_idx" ON "building"("property_manager_id");

-- CreateIndex
CREATE INDEX "floor_building_id_idx" ON "floor"("building_id");

-- CreateIndex
CREATE INDEX "unit_floor_id_idx" ON "unit"("floor_id");

-- CreateIndex
CREATE UNIQUE INDEX "resident_profile_user_id_key" ON "resident_profile"("user_id");

-- CreateIndex
CREATE INDEX "occupancy_unit_id_idx" ON "occupancy"("unit_id");

-- CreateIndex
CREATE INDEX "occupancy_resident_user_id_idx" ON "occupancy"("resident_user_id");

-- CreateIndex
CREATE INDEX "service_provider_organization_id_idx" ON "service_provider"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "provider_category_service_provider_id_service_category_id_key" ON "provider_category"("service_provider_id", "service_category_id");

-- CreateIndex
CREATE UNIQUE INDEX "technician_user_id_key" ON "technician"("user_id");

-- CreateIndex
CREATE INDEX "technician_service_provider_id_idx" ON "technician"("service_provider_id");

-- CreateIndex
CREATE INDEX "service_category_parent_id_idx" ON "service_category"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_request_request_number_key" ON "maintenance_request"("request_number");

-- CreateIndex
CREATE INDEX "maintenance_request_organization_id_status_idx" ON "maintenance_request"("organization_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_request_building_id_status_idx" ON "maintenance_request"("building_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_request_assigned_service_provider_id_status_idx" ON "maintenance_request"("assigned_service_provider_id", "status");

-- CreateIndex
CREATE INDEX "request_status_history_maintenance_request_id_idx" ON "request_status_history"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "sla_policy_organization_id_idx" ON "sla_policy"("organization_id");

-- CreateIndex
CREATE INDEX "sla_timer_event_maintenance_request_id_stage_idx" ON "sla_timer_event"("maintenance_request_id", "stage");

-- CreateIndex
CREATE INDEX "sla_event_maintenance_request_id_idx" ON "sla_event"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "escalation_maintenance_request_id_idx" ON "escalation"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "complaint_maintenance_request_id_idx" ON "complaint"("maintenance_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "rating_work_order_id_key" ON "rating"("work_order_id");

-- CreateIndex
CREATE INDEX "rating_service_provider_id_idx" ON "rating"("service_provider_id");

-- CreateIndex
CREATE INDEX "quotation_request_maintenance_request_id_idx" ON "quotation_request"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "quotation_request_service_provider_id_idx" ON "quotation_request"("service_provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_quotation_number_key" ON "quotation"("quotation_number");

-- CreateIndex
CREATE INDEX "quotation_maintenance_request_id_idx" ON "quotation"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "quotation_service_provider_id_idx" ON "quotation"("service_provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_quotation_request_id_version_key" ON "quotation"("quotation_request_id", "version");

-- CreateIndex
CREATE INDEX "approval_policy_organization_id_idx" ON "approval_policy"("organization_id");

-- CreateIndex
CREATE INDEX "quotation_approval_quotation_id_idx" ON "quotation_approval"("quotation_id");

-- CreateIndex
CREATE INDEX "appointment_maintenance_request_id_idx" ON "appointment"("maintenance_request_id");

-- CreateIndex
CREATE INDEX "appointment_history_appointment_id_idx" ON "appointment_history"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_work_order_number_key" ON "work_order"("work_order_number");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_maintenance_request_id_key" ON "work_order"("maintenance_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_quotation_id_key" ON "work_order"("quotation_id");

-- CreateIndex
CREATE INDEX "work_order_service_provider_id_status_idx" ON "work_order"("service_provider_id", "status");

-- CreateIndex
CREATE INDEX "work_order_technician_id_idx" ON "work_order"("technician_id");

-- CreateIndex
CREATE INDEX "work_order_material_work_order_id_idx" ON "work_order_material"("work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_contract_number_key" ON "contract"("contract_number");

-- CreateIndex
CREATE INDEX "contract_organization_id_idx" ON "contract"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_building_contract_id_building_id_key" ON "contract_building"("contract_id", "building_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_unit_contract_id_unit_id_key" ON "contract_unit"("contract_id", "unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_service_category_contract_id_service_category_id_key" ON "contract_service_category"("contract_id", "service_category_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_invoice_number_key" ON "invoice"("invoice_number");

-- CreateIndex
CREATE INDEX "invoice_service_provider_id_status_idx" ON "invoice"("service_provider_id", "status");

-- CreateIndex
CREATE INDEX "payment_invoice_id_idx" ON "payment"("invoice_id");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role" ADD CONSTRAINT "role_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_role" ADD CONSTRAINT "user_role_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_role" ADD CONSTRAINT "user_role_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_manager" ADD CONSTRAINT "property_manager_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "building" ADD CONSTRAINT "building_property_manager_id_fkey" FOREIGN KEY ("property_manager_id") REFERENCES "property_manager"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "floor" ADD CONSTRAINT "floor_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unit" ADD CONSTRAINT "unit_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resident_profile" ADD CONSTRAINT "resident_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupancy" ADD CONSTRAINT "occupancy_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_provider" ADD CONSTRAINT "service_provider_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_category" ADD CONSTRAINT "provider_category_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_category" ADD CONSTRAINT "provider_category_service_category_id_fkey" FOREIGN KEY ("service_category_id") REFERENCES "service_category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician" ADD CONSTRAINT "technician_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician" ADD CONSTRAINT "technician_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_category" ADD CONSTRAINT "service_category_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "service_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_property_manager_id_fkey" FOREIGN KEY ("property_manager_id") REFERENCES "property_manager"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "building"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_service_category_id_fkey" FOREIGN KEY ("service_category_id") REFERENCES "service_category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_service_subcategory_id_fkey" FOREIGN KEY ("service_subcategory_id") REFERENCES "service_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_assigned_service_provider_id_fkey" FOREIGN KEY ("assigned_service_provider_id") REFERENCES "service_provider"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_assigned_technician_id_fkey" FOREIGN KEY ("assigned_technician_id") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request" ADD CONSTRAINT "maintenance_request_sla_policy_id_fkey" FOREIGN KEY ("sla_policy_id") REFERENCES "sla_policy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_status_history" ADD CONSTRAINT "request_status_history_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_policy" ADD CONSTRAINT "sla_policy_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_policy" ADD CONSTRAINT "sla_policy_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_policy" ADD CONSTRAINT "sla_policy_property_manager_id_fkey" FOREIGN KEY ("property_manager_id") REFERENCES "property_manager"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_policy" ADD CONSTRAINT "sla_policy_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "building"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_policy" ADD CONSTRAINT "sla_policy_service_category_id_fkey" FOREIGN KEY ("service_category_id") REFERENCES "service_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_timer_event" ADD CONSTRAINT "sla_timer_event_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_event" ADD CONSTRAINT "sla_event_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating" ADD CONSTRAINT "rating_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating" ADD CONSTRAINT "rating_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_request" ADD CONSTRAINT "quotation_request_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_request" ADD CONSTRAINT "quotation_request_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_quotation_request_id_fkey" FOREIGN KEY ("quotation_request_id") REFERENCES "quotation_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policy" ADD CONSTRAINT "approval_policy_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policy" ADD CONSTRAINT "approval_policy_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_approval" ADD CONSTRAINT "quotation_approval_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_approval" ADD CONSTRAINT "quotation_approval_approval_policy_id_fkey" FOREIGN KEY ("approval_policy_id") REFERENCES "approval_policy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_history" ADD CONSTRAINT "appointment_history_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_material" ADD CONSTRAINT "work_order_material_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract" ADD CONSTRAINT "contract_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_building" ADD CONSTRAINT "contract_building_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_building" ADD CONSTRAINT "contract_building_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_unit" ADD CONSTRAINT "contract_unit_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_unit" ADD CONSTRAINT "contract_unit_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_service_category" ADD CONSTRAINT "contract_service_category_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_service_category" ADD CONSTRAINT "contract_service_category_service_category_id_fkey" FOREIGN KEY ("service_category_id") REFERENCES "service_category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_service_provider_id_fkey" FOREIGN KEY ("service_provider_id") REFERENCES "service_provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
