import { SystemRoleKey } from './enums';

/**
 * Human-readable display names for each system role, in both locales. Single source of truth
 * for seed.ts (role rows in the DB) and every web app's UI (showing "Belden Operations Agent"
 * instead of the raw role key to a signed-in user).
 */
export const SYSTEM_ROLE_DISPLAY_NAMES: Record<SystemRoleKey, { en: string; ar: string }> = {
  [SystemRoleKey.BELDEN_SUPER_ADMIN]: { en: 'Belden Super Administrator', ar: 'مدير بيلدن العام' },
  [SystemRoleKey.BELDEN_ADMIN]: { en: 'Belden Administrator', ar: 'مدير بيلدن' },
  [SystemRoleKey.BELDEN_OPS_AGENT]: { en: 'Belden Operations Agent', ar: 'موظف عمليات بيلدن' },
  [SystemRoleKey.BELDEN_FINANCE]: { en: 'Belden Finance User', ar: 'موظف مالية بيلدن' },
  [SystemRoleKey.BELDEN_CONTRACT_MANAGER]: { en: 'Belden Contract Manager', ar: 'مدير عقود بيلدن' },
  [SystemRoleKey.PROPERTY_MANAGER_ADMIN]: { en: 'Property Manager Administrator', ar: 'مدير إدارة الأملاك' },
  [SystemRoleKey.PROPERTY_MANAGER_USER]: { en: 'Property Manager User', ar: 'مستخدم إدارة الأملاك' },
  [SystemRoleKey.BUILDING_OWNER]: { en: 'Building Owner', ar: 'مالك المبنى' },
  [SystemRoleKey.SERVICE_PROVIDER_ADMIN]: { en: 'Service Provider Administrator', ar: 'مدير مزود الخدمة' },
  [SystemRoleKey.SERVICE_PROVIDER_COORDINATOR]: { en: 'Service Provider Coordinator', ar: 'منسق مزود الخدمة' },
  [SystemRoleKey.TECHNICIAN]: { en: 'Technician', ar: 'فني' },
  [SystemRoleKey.RESIDENT]: { en: 'Resident', ar: 'ساكن' },
  [SystemRoleKey.AUDITOR]: { en: 'Auditor', ar: 'مدقق' },
};
