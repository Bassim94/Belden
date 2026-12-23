import type { StatusTone } from '@belden/ui-web';

const STATUS_TONES: Record<string, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'info',
  MORE_INFO_REQUIRED: 'warning',
  QUOTATION_REQUIRED: 'warning',
  QUOTATION_REQUESTED: 'warning',
  QUOTATION_RECEIVED: 'warning',
  AWAITING_APPROVAL: 'warning',
  APPROVED: 'success',
  PROVIDER_ASSIGNED: 'info',
  VISIT_PROPOSED: 'info',
  VISIT_SCHEDULED: 'info',
  TECHNICIAN_ASSIGNED: 'info',
  TECHNICIAN_DISPATCHED: 'info',
  WORK_IN_PROGRESS: 'info',
  PENDING_MATERIAL: 'warning',
  PENDING_EXTERNAL_APPROVAL: 'warning',
  PENDING_CUSTOMER_CONFIRMATION: 'warning',
  COMPLETED: 'success',
  REWORK_REQUIRED: 'warning',
  CLOSED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  ESCALATED: 'danger',
};

const PRIORITY_TONES: Record<string, StatusTone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
};

export function statusTone(status: string): StatusTone {
  return STATUS_TONES[status] ?? 'neutral';
}

export function priorityTone(priority: string): StatusTone {
  return PRIORITY_TONES[priority] ?? 'neutral';
}
