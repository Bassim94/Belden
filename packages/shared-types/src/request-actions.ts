import { Permission } from './permissions';
import { RequestStatus, isValidRequestTransition } from './request-status';

/**
 * Which manual API transitions are reachable today, and who may trigger each one.
 *
 * `isValidRequestTransition` (request-status.ts) says a transition is *legal per the lifecycle
 * matrix*; this file additionally says whether it is *exposed on the manual status-change
 * endpoint yet*. Several legal transitions in docs/workflows/status-transition-matrix.md are
 * driven by modules not yet built (Quotations/Scheduling/Work Orders — Phase 4/5) or are
 * system/auto-only (SLA breach escalation, auto-close on approval) — those are intentionally
 * left out of this table so the API returns a clear "not available yet" error instead of
 * flipping a status with no corresponding business record behind it. Each later phase adds its
 * own entries here as its module lands.
 *
 * Consumed by apps/api's RequestsService (the enforcement point) AND by admin-web /
 * resident-mobile to decide which action buttons to show — the backend re-validates
 * unconditionally either way.
 */
export interface ManualTransitionRule {
  /** Permission required on top of being the resident who owns the request (if applicable). */
  permission: Permission;
  /** Whether the resident who owns this request may trigger it themselves. */
  residentOwnAllowed: boolean;
  /** Body field that must be a non-empty string for this transition. */
  requiresReasonField?: 'rejectionReason' | 'escalationReason' | 'cancellationReason';
}

function key(from: RequestStatus, to: RequestStatus): string {
  return `${from}>${to}`;
}

const RULES: Partial<Record<string, ManualTransitionRule>> = {
  [key(RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
  },
  [key(RequestStatus.UNDER_REVIEW, RequestStatus.MORE_INFO_REQUIRED)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
  },
  [key(RequestStatus.UNDER_REVIEW, RequestStatus.QUOTATION_REQUIRED)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
  },
  [key(RequestStatus.UNDER_REVIEW, RequestStatus.REJECTED)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
    requiresReasonField: 'rejectionReason',
  },
  [key(RequestStatus.UNDER_REVIEW, RequestStatus.ESCALATED)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
    requiresReasonField: 'escalationReason',
  },
  [key(RequestStatus.MORE_INFO_REQUIRED, RequestStatus.UNDER_REVIEW)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: true,
  },
  [key(RequestStatus.ESCALATED, RequestStatus.UNDER_REVIEW)]: {
    permission: Permission.REQUEST_UPDATE,
    residentOwnAllowed: false,
  },
};

/** Generic "cancel from any non-terminal status" rule — see CANCELLABLE_FROM in request-status.ts. */
const CANCEL_RULE: ManualTransitionRule = {
  permission: Permission.REQUEST_CANCEL,
  residentOwnAllowed: true,
  requiresReasonField: 'cancellationReason',
};

/**
 * Returns the rule for this transition if it is reachable via the manual API today, or
 * `undefined` if the transition is either invalid outright or legal-but-not-yet-wired (the
 * caller should distinguish those two cases using `isValidRequestTransition` separately).
 */
export function getManualTransitionRule(
  from: RequestStatus,
  to: RequestStatus,
): ManualTransitionRule | undefined {
  const explicit = RULES[key(from, to)];
  if (explicit) return explicit;
  if (to === RequestStatus.CANCELLED && isValidRequestTransition(from, to)) return CANCEL_RULE;
  return undefined;
}
