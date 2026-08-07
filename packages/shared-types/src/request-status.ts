/**
 * Maintenance request lifecycle — single source of truth for status enum and the
 * status-transition matrix. Consumed by:
 *  - apps/api: RequestStatusTransitionService.assertValid() — the authoritative enforcement point.
 *  - apps/admin-web, provider-web, property-manager-web, resident-mobile: to disable/hide
 *    actions that would be rejected server-side anyway. The backend re-validates unconditionally.
 *
 * See docs/workflows/status-transition-matrix.md for the human-readable version and diagram.
 */
export enum RequestStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  MORE_INFO_REQUIRED = 'MORE_INFO_REQUIRED',
  QUOTATION_REQUIRED = 'QUOTATION_REQUIRED',
  QUOTATION_REQUESTED = 'QUOTATION_REQUESTED',
  QUOTATION_RECEIVED = 'QUOTATION_RECEIVED',
  AWAITING_APPROVAL = 'AWAITING_APPROVAL',
  APPROVED = 'APPROVED',
  PROVIDER_ASSIGNED = 'PROVIDER_ASSIGNED',
  VISIT_PROPOSED = 'VISIT_PROPOSED',
  VISIT_SCHEDULED = 'VISIT_SCHEDULED',
  TECHNICIAN_ASSIGNED = 'TECHNICIAN_ASSIGNED',
  TECHNICIAN_DISPATCHED = 'TECHNICIAN_DISPATCHED',
  WORK_IN_PROGRESS = 'WORK_IN_PROGRESS',
  PENDING_MATERIAL = 'PENDING_MATERIAL',
  PENDING_EXTERNAL_APPROVAL = 'PENDING_EXTERNAL_APPROVAL',
  PENDING_CUSTOMER_CONFIRMATION = 'PENDING_CUSTOMER_CONFIRMATION',
  COMPLETED = 'COMPLETED',
  REWORK_REQUIRED = 'REWORK_REQUIRED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
  ESCALATED = 'ESCALATED',
}

export const TERMINAL_REQUEST_STATUSES: ReadonlySet<RequestStatus> = new Set([
  RequestStatus.CLOSED,
  RequestStatus.CANCELLED,
  RequestStatus.REJECTED,
]);

/**
 * Statuses that can always be cancelled by Belden staff for exception handling,
 * regardless of the normal forward path (see brief §7 + matrix "any non-terminal" row).
 */
export const CANCELLABLE_FROM: ReadonlySet<RequestStatus> = new Set(
  Object.values(RequestStatus).filter((s) => !TERMINAL_REQUEST_STATUSES.has(s as RequestStatus)),
) as ReadonlySet<RequestStatus>;

export const REQUEST_STATUS_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  [RequestStatus.DRAFT]: [RequestStatus.SUBMITTED, RequestStatus.CANCELLED],
  [RequestStatus.SUBMITTED]: [RequestStatus.UNDER_REVIEW, RequestStatus.CANCELLED],
  [RequestStatus.UNDER_REVIEW]: [
    RequestStatus.MORE_INFO_REQUIRED,
    RequestStatus.QUOTATION_REQUIRED,
    RequestStatus.REJECTED,
    RequestStatus.ESCALATED,
  ],
  [RequestStatus.MORE_INFO_REQUIRED]: [RequestStatus.UNDER_REVIEW, RequestStatus.CANCELLED],
  [RequestStatus.QUOTATION_REQUIRED]: [RequestStatus.QUOTATION_REQUESTED],
  [RequestStatus.QUOTATION_REQUESTED]: [RequestStatus.QUOTATION_RECEIVED, RequestStatus.ESCALATED],
  [RequestStatus.QUOTATION_RECEIVED]: [
    RequestStatus.AWAITING_APPROVAL,
    RequestStatus.QUOTATION_REQUESTED,
  ],
  [RequestStatus.AWAITING_APPROVAL]: [
    RequestStatus.APPROVED,
    RequestStatus.REJECTED,
    RequestStatus.ESCALATED,
  ],
  [RequestStatus.APPROVED]: [RequestStatus.PROVIDER_ASSIGNED],
  [RequestStatus.PROVIDER_ASSIGNED]: [RequestStatus.VISIT_PROPOSED, RequestStatus.ESCALATED],
  [RequestStatus.VISIT_PROPOSED]: [RequestStatus.VISIT_SCHEDULED, RequestStatus.ESCALATED],
  [RequestStatus.VISIT_SCHEDULED]: [RequestStatus.TECHNICIAN_ASSIGNED, RequestStatus.ESCALATED],
  [RequestStatus.TECHNICIAN_ASSIGNED]: [RequestStatus.TECHNICIAN_DISPATCHED],
  [RequestStatus.TECHNICIAN_DISPATCHED]: [RequestStatus.WORK_IN_PROGRESS, RequestStatus.ESCALATED],
  [RequestStatus.WORK_IN_PROGRESS]: [
    RequestStatus.PENDING_MATERIAL,
    RequestStatus.PENDING_EXTERNAL_APPROVAL,
    RequestStatus.COMPLETED,
    RequestStatus.ESCALATED,
  ],
  [RequestStatus.PENDING_MATERIAL]: [RequestStatus.WORK_IN_PROGRESS, RequestStatus.ESCALATED],
  [RequestStatus.PENDING_EXTERNAL_APPROVAL]: [
    RequestStatus.WORK_IN_PROGRESS,
    RequestStatus.ESCALATED,
  ],
  [RequestStatus.COMPLETED]: [RequestStatus.PENDING_CUSTOMER_CONFIRMATION],
  [RequestStatus.PENDING_CUSTOMER_CONFIRMATION]: [
    RequestStatus.CLOSED,
    RequestStatus.REWORK_REQUIRED,
  ],
  [RequestStatus.REWORK_REQUIRED]: [RequestStatus.TECHNICIAN_ASSIGNED, RequestStatus.ESCALATED],
  [RequestStatus.ESCALATED]: [
    RequestStatus.UNDER_REVIEW,
    RequestStatus.AWAITING_APPROVAL,
    RequestStatus.WORK_IN_PROGRESS,
    RequestStatus.CANCELLED,
  ],
  [RequestStatus.CLOSED]: [],
  [RequestStatus.CANCELLED]: [],
  [RequestStatus.REJECTED]: [],
};

/**
 * Returns true if `to` is a valid next status from `from`, per the matrix above, OR the
 * Belden-exception "cancel from any non-terminal status" rule.
 */
export function isValidRequestTransition(from: RequestStatus, to: RequestStatus): boolean {
  if (TERMINAL_REQUEST_STATUSES.has(from)) return false;
  if (to === RequestStatus.CANCELLED && CANCELLABLE_FROM.has(from)) return true;
  return REQUEST_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}
