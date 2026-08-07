/**
 * Idempotent seed: permissions, system roles (+ default permission grants), a demo
 * organization, and a handful of demo users (one per key role) so Phase 2+ development and
 * the e2e test suite have a known starting fixture. Safe to re-run — every write is an
 * upsert or a guarded create.
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { DEFAULT_ROLE_PERMISSIONS, Permission, SystemRoleKey } from '@belden/shared-types';

const prisma = new PrismaClient();

const PERMISSION_GROUPS: Record<string, string> = {
  request: 'Requests',
  quotation: 'Quotations',
  schedule: 'Scheduling',
  workorder: 'Work Orders',
  contract: 'Contracts',
  invoice: 'Invoices',
  user: 'Users',
  role: 'Users',
  org: 'Organizations',
  provider: 'Providers',
  technician: 'Providers',
  building: 'Buildings',
  unit: 'Buildings',
  sla: 'SLA',
  config: 'System',
  report: 'Reports',
  audit: 'Audit',
  complaint: 'Complaints',
  rating: 'Ratings',
};

const ROLE_NAMES: Record<SystemRoleKey, { en: string; ar: string }> = {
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

async function seedPermissions(): Promise<void> {
  for (const key of Object.values(Permission)) {
    const group = PERMISSION_GROUPS[key.split('.')[0]] ?? 'Other';
    await prisma.permission.upsert({
      where: { key },
      update: { group },
      create: { key, description: key, group },
    });
  }
}

async function seedSystemRoles(): Promise<Record<string, string>> {
  const roleIdByKey: Record<string, string> = {};

  for (const roleKey of Object.values(SystemRoleKey)) {
    const names = ROLE_NAMES[roleKey];

    // Prisma's compound-unique upsert doesn't accept `null` for a nullable key component
    // (and Postgres treats each NULL as distinct for uniqueness purposes anyway), so system
    // role templates (organizationId = null) are looked up manually rather than via upsert().
    const existingRole = await prisma.role.findFirst({ where: { organizationId: null, key: roleKey } });
    const role = existingRole
      ? await prisma.role.update({
          where: { id: existingRole.id },
          data: { nameEn: names.en, nameAr: names.ar, isSystem: true },
        })
      : await prisma.role.create({
          data: { organizationId: null, key: roleKey, nameEn: names.en, nameAr: names.ar, isSystem: true },
        });
    roleIdByKey[roleKey] = role.id;

    const permissionKeys = DEFAULT_ROLE_PERMISSIONS[roleKey];
    const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
      skipDuplicates: true,
    });
  }

  return roleIdByKey;
}

async function seedDemoOrganization(roleIdByKey: Record<string, string>) {
  const org = await prisma.organization.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Belden Operations',
      legalName: 'Belden Property Maintenance Co.',
      status: 'ACTIVE',
    },
  });

  const demoUsers: Array<{ email: string; fullName: string; roleKey: SystemRoleKey }> = [
    { email: 'super.admin@belden.example', fullName: 'Belden Super Admin', roleKey: SystemRoleKey.BELDEN_SUPER_ADMIN },
    { email: 'ops.agent@belden.example', fullName: 'Belden Ops Agent', roleKey: SystemRoleKey.BELDEN_OPS_AGENT },
    { email: 'finance@belden.example', fullName: 'Belden Finance User', roleKey: SystemRoleKey.BELDEN_FINANCE },
    { email: 'auditor@belden.example', fullName: 'Belden Auditor', roleKey: SystemRoleKey.AUDITOR },
  ];

  // Fixed dev-only password for every seeded user — never used outside local/CI environments.
  const passwordHash = await argon2.hash('BeldenDev!2026');

  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName },
      create: {
        organizationId: org.id,
        email: u.email,
        fullName: u.fullName,
        passwordHash,
        status: 'ACTIVE',
      },
    });

    const existingAssignment = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: roleIdByKey[u.roleKey] },
    });
    if (!existingAssignment) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: roleIdByKey[u.roleKey],
          scopeType: 'ORGANIZATION',
          scopeId: org.id,
        },
      });
    }
  }

  return org;
}

async function main(): Promise<void> {
  console.log('Seeding permissions...');
  await seedPermissions();

  console.log('Seeding system roles...');
  const roleIdByKey = await seedSystemRoles();

  console.log('Seeding demo organization and users...');
  await seedDemoOrganization(roleIdByKey);

  console.log('Seed complete. Demo login: ops.agent@belden.example / BeldenDev!2026');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
