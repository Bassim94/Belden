import { SystemRoleKey } from './enums';

/**
 * Granular permission keys (brief §6). Seeded verbatim into the `permission` table.
 * See docs/workflows/role-permission-matrix.md for the full rationale per role.
 */
export enum Permission {
  REQUEST_CREATE = 'request.create',
  REQUEST_READ = 'request.read',
  REQUEST_UPDATE = 'request.update',
  REQUEST_ASSIGN = 'request.assign',
  REQUEST_CLOSE = 'request.close',
  REQUEST_CANCEL = 'request.cancel',

  QUOTATION_REQUEST = 'quotation.request',
  QUOTATION_SUBMIT = 'quotation.submit',
  QUOTATION_REVIEW = 'quotation.review',
  QUOTATION_APPROVE = 'quotation.approve',

  SCHEDULE_PROPOSE = 'schedule.propose',
  SCHEDULE_CONFIRM = 'schedule.confirm',

  WORKORDER_ASSIGN = 'workorder.assign',
  WORKORDER_UPDATE = 'workorder.update',
  WORKORDER_COMPLETE = 'workorder.complete',

  CONTRACT_MANAGE = 'contract.manage',
  CONTRACT_VIEW = 'contract.view',

  INVOICE_SUBMIT = 'invoice.submit',
  INVOICE_APPROVE = 'invoice.approve',
  INVOICE_VIEW = 'invoice.view',

  USER_MANAGE = 'user.manage',
  ROLE_MANAGE = 'role.manage',
  ORG_MANAGE = 'org.manage',

  PROVIDER_MANAGE = 'provider.manage',
  TECHNICIAN_MANAGE = 'technician.manage',
  BUILDING_MANAGE = 'building.manage',
  UNIT_MANAGE = 'unit.manage',

  SLA_MANAGE = 'sla.manage',
  CONFIG_MANAGE = 'config.manage',

  REPORT_VIEW = 'report.view',
  REPORT_EXPORT = 'report.export',
  AUDIT_VIEW = 'audit.view',
  COMPLAINT_MANAGE = 'complaint.manage',
  RATING_SUBMIT = 'rating.submit',
}

/**
 * Default role → permission grants used by the seed script. This is the machine-readable
 * mirror of docs/workflows/role-permission-matrix.md; keep both in sync when changed.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<SystemRoleKey, Permission[]> = {
  [SystemRoleKey.BELDEN_SUPER_ADMIN]: Object.values(Permission),
  [SystemRoleKey.BELDEN_ADMIN]: Object.values(Permission).filter(
    (p) => p !== Permission.ORG_MANAGE,
  ),
  [SystemRoleKey.BELDEN_OPS_AGENT]: [
    Permission.REQUEST_CREATE,
    Permission.REQUEST_READ,
    Permission.REQUEST_UPDATE,
    Permission.REQUEST_ASSIGN,
    Permission.REQUEST_CLOSE,
    Permission.REQUEST_CANCEL,
    Permission.QUOTATION_REQUEST,
    Permission.QUOTATION_REVIEW,
    Permission.QUOTATION_APPROVE,
    Permission.SCHEDULE_PROPOSE,
    Permission.SCHEDULE_CONFIRM,
    Permission.WORKORDER_ASSIGN,
    Permission.CONTRACT_VIEW,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
    Permission.COMPLAINT_MANAGE,
  ],
  [SystemRoleKey.BELDEN_FINANCE]: [
    Permission.CONTRACT_VIEW,
    Permission.INVOICE_APPROVE,
    Permission.INVOICE_VIEW,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
  ],
  [SystemRoleKey.BELDEN_CONTRACT_MANAGER]: [
    Permission.CONTRACT_MANAGE,
    Permission.CONTRACT_VIEW,
    Permission.PROVIDER_MANAGE,
    Permission.INVOICE_VIEW,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
  ],
  [SystemRoleKey.PROPERTY_MANAGER_ADMIN]: [
    Permission.REQUEST_READ,
    Permission.QUOTATION_REVIEW,
    Permission.QUOTATION_APPROVE,
    Permission.SCHEDULE_CONFIRM,
    Permission.CONTRACT_VIEW,
    Permission.INVOICE_VIEW,
    Permission.USER_MANAGE,
    Permission.BUILDING_MANAGE,
    Permission.UNIT_MANAGE,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
    Permission.COMPLAINT_MANAGE,
  ],
  [SystemRoleKey.PROPERTY_MANAGER_USER]: [
    Permission.REQUEST_READ,
    Permission.QUOTATION_REVIEW,
    Permission.QUOTATION_APPROVE,
    Permission.SCHEDULE_CONFIRM,
    Permission.CONTRACT_VIEW,
    Permission.INVOICE_VIEW,
    Permission.REPORT_VIEW,
  ],
  [SystemRoleKey.BUILDING_OWNER]: [
    Permission.REQUEST_READ,
    Permission.QUOTATION_REVIEW,
    Permission.QUOTATION_APPROVE,
    Permission.CONTRACT_VIEW,
    Permission.INVOICE_VIEW,
    Permission.REPORT_VIEW,
  ],
  [SystemRoleKey.SERVICE_PROVIDER_ADMIN]: [
    Permission.REQUEST_READ,
    Permission.QUOTATION_SUBMIT,
    Permission.SCHEDULE_PROPOSE,
    Permission.WORKORDER_ASSIGN,
    Permission.WORKORDER_UPDATE,
    Permission.WORKORDER_COMPLETE,
    Permission.INVOICE_SUBMIT,
    Permission.INVOICE_VIEW,
    Permission.CONTRACT_VIEW,
    Permission.USER_MANAGE,
    Permission.TECHNICIAN_MANAGE,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
  ],
  [SystemRoleKey.SERVICE_PROVIDER_COORDINATOR]: [
    Permission.REQUEST_READ,
    Permission.QUOTATION_SUBMIT,
    Permission.SCHEDULE_PROPOSE,
    Permission.WORKORDER_ASSIGN,
    Permission.WORKORDER_UPDATE,
    Permission.WORKORDER_COMPLETE,
    Permission.INVOICE_SUBMIT,
    Permission.REPORT_VIEW,
  ],
  [SystemRoleKey.TECHNICIAN]: [
    Permission.REQUEST_READ,
    Permission.WORKORDER_UPDATE,
    Permission.WORKORDER_COMPLETE,
  ],
  [SystemRoleKey.RESIDENT]: [
    Permission.REQUEST_CREATE,
    Permission.REQUEST_READ,
    Permission.REQUEST_UPDATE,
    Permission.REQUEST_CANCEL,
    Permission.SCHEDULE_CONFIRM,
    Permission.RATING_SUBMIT,
  ],
  [SystemRoleKey.AUDITOR]: [
    Permission.REQUEST_READ,
    Permission.CONTRACT_VIEW,
    Permission.INVOICE_VIEW,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
    Permission.AUDIT_VIEW,
  ],
};
