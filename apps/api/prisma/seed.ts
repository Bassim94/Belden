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

const SERVICE_CATEGORIES: Array<{ key: string; nameEn: string; nameAr: string }> = [
  { key: 'HVAC', nameEn: 'HVAC', nameAr: 'تكييف وتبريد' },
  { key: 'PLUMBING', nameEn: 'Plumbing', nameAr: 'سباكة' },
  { key: 'ELECTRICAL', nameEn: 'Electrical', nameAr: 'كهرباء' },
  { key: 'CARPENTRY', nameEn: 'Carpentry', nameAr: 'نجارة' },
  { key: 'PAINTING', nameEn: 'Painting', nameAr: 'دهانات' },
  // Fallback used whenever a request can't be classified into one of the above (e.g. an
  // unmatched WhatsApp intake message) — every request needs a non-null service_category_id.
  { key: 'GENERAL', nameEn: 'General Maintenance', nameAr: 'صيانة عامة' },
];

async function seedServiceCategories(): Promise<Record<string, string>> {
  const idByKey: Record<string, string> = {};
  for (const c of SERVICE_CATEGORIES) {
    const category = await prisma.serviceCategory.upsert({
      where: { key: c.key },
      update: { nameEn: c.nameEn, nameAr: c.nameAr },
      create: { key: c.key, nameEn: c.nameEn, nameAr: c.nameAr },
    });
    idByKey[c.key] = category.id;
  }
  return idByKey;
}

/**
 * One demo property manager / building / floor / unit / resident, so the Requests module and
 * the WhatsApp intake pipeline have a real fixture to create tickets against (both in this
 * seed's own dev use and in the e2e suite).
 */
// Fixed but RFC4122-valid (version 4, variant 8/9/a/b nibbles) so class-validator's @IsUUID()
// accepts them wherever the API validates a unit/building/propertyManager id — an all-zeros
// id like 00000000-0000-0000-0000-00000000f001 fails that check (wrong version/variant nibble).
const PROPERTY_MANAGER_FIXTURE_ID = '00000000-0000-4000-8000-00000000f001';
const BUILDING_FIXTURE_ID = '00000000-0000-4000-8000-00000000f002';
const FLOOR_FIXTURE_ID = '00000000-0000-4000-8000-00000000f003';
const UNIT_FIXTURE_ID = '00000000-0000-4000-8000-00000000f004';

async function seedPropertyFixture(orgId: string, roleIdByKey: Record<string, string>) {
  const propertyManager = await prisma.propertyManager.upsert({
    where: { id: PROPERTY_MANAGER_FIXTURE_ID },
    update: {},
    create: {
      id: PROPERTY_MANAGER_FIXTURE_ID,
      organizationId: orgId,
      name: 'Jeddah Residences Portfolio',
      status: 'ACTIVE',
    },
  });

  const building = await prisma.building.upsert({
    where: { id: BUILDING_FIXTURE_ID },
    update: {},
    create: {
      id: BUILDING_FIXTURE_ID,
      propertyManagerId: propertyManager.id,
      name: 'Tower B — Al Shatea',
      address: 'Corniche Road',
      city: 'Jeddah',
    },
  });

  const floor = await prisma.floor.upsert({
    where: { id: FLOOR_FIXTURE_ID },
    update: {},
    create: { id: FLOOR_FIXTURE_ID, buildingId: building.id, label: '12', sortOrder: 12 },
  });

  const unit = await prisma.unit.upsert({
    where: { id: UNIT_FIXTURE_ID },
    update: {},
    create: { id: UNIT_FIXTURE_ID, floorId: floor.id, unitNumber: '1204' },
  });

  const passwordHash = await argon2.hash('BeldenDev!2026');
  const resident = await prisma.user.upsert({
    where: { email: 'resident@belden.example' },
    update: { fullName: 'Sara Al-Harbi', phone: '+966500000001' },
    create: {
      organizationId: orgId,
      email: 'resident@belden.example',
      phone: '+966500000001',
      fullName: 'Sara Al-Harbi',
      passwordHash,
      status: 'ACTIVE',
    },
  });

  const existingAssignment = await prisma.userRole.findFirst({
    where: { userId: resident.id, roleId: roleIdByKey[SystemRoleKey.RESIDENT] },
  });
  if (!existingAssignment) {
    await prisma.userRole.create({
      data: {
        userId: resident.id,
        roleId: roleIdByKey[SystemRoleKey.RESIDENT],
        scopeType: 'BUILDING',
        scopeId: building.id,
      },
    });
  }

  await prisma.residentProfile.upsert({
    where: { userId: resident.id },
    update: {},
    create: { userId: resident.id },
  });

  const existingOccupancy = await prisma.occupancy.findFirst({
    where: { unitId: unit.id, residentUserId: resident.id, status: 'ACTIVE' },
  });
  if (!existingOccupancy) {
    await prisma.occupancy.create({
      data: { unitId: unit.id, residentUserId: resident.id, role: 'PRIMARY', startDate: new Date() },
    });
  }

  return { propertyManager, building, floor, unit, resident };
}

async function main(): Promise<void> {
  console.log('Seeding permissions...');
  await seedPermissions();

  console.log('Seeding system roles...');
  const roleIdByKey = await seedSystemRoles();

  console.log('Seeding demo organization and users...');
  const org = await seedDemoOrganization(roleIdByKey);

  console.log('Seeding service categories...');
  await seedServiceCategories();

  console.log('Seeding demo property manager / building / unit / resident...');
  await seedPropertyFixture(org.id, roleIdByKey);

  console.log('Seed complete. Demo login: ops.agent@belden.example / BeldenDev!2026');
  console.log('Demo resident login: resident@belden.example / BeldenDev!2026 (phone +966500000001)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
