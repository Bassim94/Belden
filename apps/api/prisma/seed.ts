/**
 * Idempotent seed: permissions, system roles (+ default permission grants), a demo
 * organization, and a handful of demo users (one per key role) so Phase 2+ development and
 * the e2e test suite have a known starting fixture. Safe to re-run — every write is an
 * upsert or a guarded create.
 */
import { Locale, NotificationChannel, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import {
  DEFAULT_ROLE_PERMISSIONS,
  Permission,
  SystemRoleKey,
  SYSTEM_ROLE_DISPLAY_NAMES,
} from '@belden/shared-types';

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
    const names = SYSTEM_ROLE_DISPLAY_NAMES[roleKey];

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

const PROVIDER_ONE_ID = '00000000-0000-4000-8000-00000000f101';
const PROVIDER_TWO_ID = '00000000-0000-4000-8000-00000000f102';
const TECHNICIAN_ONE_ID = '00000000-0000-4000-8000-00000000f301';
const TECHNICIAN_TWO_ID = '00000000-0000-4000-8000-00000000f302';

/**
 * Two demo ServiceProviders (both pre-APPROVED, both covering ELECTRICAL so they can be
 * invited to quote on the seeded demo request), one provider-admin user per provider, and one
 * property-manager-admin user scoped to the demo PropertyManager — so Phase 4's invite/respond/
 * submit/approve flow has real counter-parties to exercise against, manually or in e2e tests.
 */
async function seedProvidersFixture(
  orgId: string,
  propertyManagerId: string,
  serviceCategoryIdByKey: Record<string, string>,
  roleIdByKey: Record<string, string>,
) {
  const passwordHash = await argon2.hash('BeldenDev!2026');

  const providers = [
    {
      id: PROVIDER_ONE_ID,
      legalName: 'Jeddah Electro Services Co.',
      email: 'provider1@belden.example',
      fullName: 'Fahad Al-Qahtani',
      technicianId: TECHNICIAN_ONE_ID,
      technicianEmail: 'tech1@belden.example',
      technicianName: 'Khalid Al-Harbi',
    },
    {
      id: PROVIDER_TWO_ID,
      legalName: 'Red Sea Technical Works',
      email: 'provider2@belden.example',
      fullName: 'Omar Al-Zahrani',
      technicianId: TECHNICIAN_TWO_ID,
      technicianEmail: 'tech2@belden.example',
      technicianName: 'Yousef Al-Ghamdi',
    },
  ];

  for (const p of providers) {
    const serviceProvider = await prisma.serviceProvider.upsert({
      where: { id: p.id },
      update: { legalName: p.legalName, status: 'APPROVED' },
      create: { id: p.id, organizationId: orgId, legalName: p.legalName, status: 'APPROVED' },
    });

    await prisma.providerCategory.upsert({
      where: {
        serviceProviderId_serviceCategoryId: {
          serviceProviderId: serviceProvider.id,
          serviceCategoryId: serviceCategoryIdByKey.ELECTRICAL,
        },
      },
      // Only provider 1 has opted into auto-dispatch (a pre-agreed flat rate for simple,
      // confidently-classified ELECTRICAL jobs from WhatsApp) — 200 SAR, comfortably inside the
      // auto-approve policy band seeded below. Provider 2 stays on the normal manual quote flow,
      // so both paths have a real demo fixture.
      update: { standardRateAmount: p.id === PROVIDER_ONE_ID ? 20_000 : null },
      create: {
        serviceProviderId: serviceProvider.id,
        serviceCategoryId: serviceCategoryIdByKey.ELECTRICAL,
        standardRateAmount: p.id === PROVIDER_ONE_ID ? 20_000 : null,
      },
    });

    const user = await prisma.user.upsert({
      where: { email: p.email },
      update: { fullName: p.fullName },
      create: { organizationId: orgId, email: p.email, fullName: p.fullName, passwordHash, status: 'ACTIVE' },
    });

    const existingAssignment = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: roleIdByKey[SystemRoleKey.SERVICE_PROVIDER_ADMIN] },
    });
    if (!existingAssignment) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: roleIdByKey[SystemRoleKey.SERVICE_PROVIDER_ADMIN],
          scopeType: 'SERVICE_PROVIDER',
          scopeId: serviceProvider.id,
        },
      });
    }

    const techUser = await prisma.user.upsert({
      where: { email: p.technicianEmail },
      update: { fullName: p.technicianName },
      create: {
        organizationId: orgId,
        email: p.technicianEmail,
        fullName: p.technicianName,
        passwordHash,
        status: 'ACTIVE',
      },
    });

    const existingTechAssignment = await prisma.userRole.findFirst({
      where: { userId: techUser.id, roleId: roleIdByKey[SystemRoleKey.TECHNICIAN] },
    });
    if (!existingTechAssignment) {
      await prisma.userRole.create({
        data: {
          userId: techUser.id,
          roleId: roleIdByKey[SystemRoleKey.TECHNICIAN],
          scopeType: 'SERVICE_PROVIDER',
          scopeId: serviceProvider.id,
        },
      });
    }

    await prisma.technician.upsert({
      where: { id: p.technicianId },
      update: { skillTags: ['ELECTRICAL'] },
      create: {
        id: p.technicianId,
        serviceProviderId: serviceProvider.id,
        userId: techUser.id,
        skillTags: ['ELECTRICAL'],
      },
    });
  }

  const pmAdmin = await prisma.user.upsert({
    where: { email: 'pm.admin@belden.example' },
    update: { fullName: 'Lama Al-Otaibi' },
    create: {
      organizationId: orgId,
      email: 'pm.admin@belden.example',
      fullName: 'Lama Al-Otaibi',
      passwordHash,
      status: 'ACTIVE',
    },
  });
  const existingPmAssignment = await prisma.userRole.findFirst({
    where: { userId: pmAdmin.id, roleId: roleIdByKey[SystemRoleKey.PROPERTY_MANAGER_ADMIN] },
  });
  if (!existingPmAssignment) {
    await prisma.userRole.create({
      data: {
        userId: pmAdmin.id,
        roleId: roleIdByKey[SystemRoleKey.PROPERTY_MANAGER_ADMIN],
        scopeType: 'PROPERTY_MANAGER',
        scopeId: propertyManagerId,
      },
    });
  }
}

/**
 * Three approval bands (brief's amounts are in halalas; 100 = 1 SAR): small spend auto-approves
 * at Ops-agent level, mid-size still routes to Ops-agent but needs a manual decision, and
 * anything above 5,000 SAR escalates to a Property-Manager-Admin. SSA/ADM can always decide
 * unconditionally regardless of band — enforced in QuotationsService, not here.
 */
async function seedApprovalPolicies(orgId: string) {
  const bands: Array<{ id: string; minAmount: number | null; maxAmount: number | null; approverRoleKey: SystemRoleKey; autoApprove: boolean }> = [
    { id: '00000000-0000-4000-8000-00000000f201', minAmount: 0, maxAmount: 50_000, approverRoleKey: SystemRoleKey.BELDEN_OPS_AGENT, autoApprove: true },
    { id: '00000000-0000-4000-8000-00000000f202', minAmount: 50_001, maxAmount: 500_000, approverRoleKey: SystemRoleKey.BELDEN_OPS_AGENT, autoApprove: false },
    { id: '00000000-0000-4000-8000-00000000f203', minAmount: 500_001, maxAmount: null, approverRoleKey: SystemRoleKey.PROPERTY_MANAGER_ADMIN, autoApprove: false },
  ];

  for (const b of bands) {
    await prisma.approvalPolicy.upsert({
      where: { id: b.id },
      update: {
        minAmount: b.minAmount,
        maxAmount: b.maxAmount,
        approverRoleKey: b.approverRoleKey,
        autoApprove: b.autoApprove,
      },
      create: {
        id: b.id,
        organizationId: orgId,
        minAmount: b.minAmount,
        maxAmount: b.maxAmount,
        approverRoleKey: b.approverRoleKey,
        autoApprove: b.autoApprove,
      },
    });
  }
}

async function seedSlaAndNotifications(orgId: string) {
  await prisma.slaPolicy.upsert({
    where: { id: '00000000-0000-4000-8000-00000000f301' },
    update: {
      responseMinutes: 60,
      firstResponseMinutes: 60,
      resolutionMinutes: 1_440,
      warningThresholdPct: 80,
    },
    create: {
      id: '00000000-0000-4000-8000-00000000f301',
      organizationId: orgId,
      responseMinutes: 60,
      firstResponseMinutes: 60,
      resolutionMinutes: 1_440,
      warningThresholdPct: 80,
    },
  });

  const templates: Array<{ eventType: string; subject: string; body: string }> = [
    {
      eventType: 'REQUEST_STATUS_CHANGED',
      subject: 'Request {{requestNumber}} updated',
      body: 'Your request {{requestNumber}} is now {{status}}.',
    },
    {
      eventType: 'SLA_BREACH',
      subject: 'SLA breach on {{requestNumber}}',
      body: 'Request {{requestNumber}} has breached its {{stage}} SLA target.',
    },
    {
      eventType: 'CONTRACT_EXPIRING',
      subject: 'Contract {{contractNumber}} is expiring soon',
      body: 'Contract {{contractNumber}} is due for renewal on {{renewalDate}}.',
    },
    {
      eventType: 'INVOICE_OVERDUE',
      subject: 'Invoice {{invoiceNumber}} is overdue',
      body: 'Invoice {{invoiceNumber}} is past its due date and is now overdue.',
    },
  ];
  for (const t of templates) {
    await prisma.notificationTemplate.upsert({
      where: { eventType_locale_channel: { eventType: t.eventType, locale: Locale.en, channel: NotificationChannel.IN_APP } },
      update: { subject: t.subject, body: t.body },
      create: { eventType: t.eventType, locale: Locale.en, channel: NotificationChannel.IN_APP, subject: t.subject, body: t.body },
    });
  }
}

async function main(): Promise<void> {
  console.log('Seeding permissions...');
  await seedPermissions();

  console.log('Seeding system roles...');
  const roleIdByKey = await seedSystemRoles();

  console.log('Seeding demo organization and users...');
  const org = await seedDemoOrganization(roleIdByKey);

  console.log('Seeding service categories...');
  const serviceCategoryIdByKey = await seedServiceCategories();

  console.log('Seeding demo property manager / building / unit / resident...');
  const { propertyManager } = await seedPropertyFixture(org.id, roleIdByKey);

  console.log('Seeding demo service providers + approval policies...');
  await seedProvidersFixture(org.id, propertyManager.id, serviceCategoryIdByKey, roleIdByKey);
  await seedApprovalPolicies(org.id);

  console.log('Seeding default SLA policy + notification templates...');
  await seedSlaAndNotifications(org.id);

  console.log('Seed complete. Demo login: ops.agent@belden.example / BeldenDev!2026');
  console.log('Demo resident login: resident@belden.example / BeldenDev!2026 (phone +966500000001)');
  console.log('Demo provider logins: provider1@belden.example, provider2@belden.example / BeldenDev!2026');
  console.log('Demo technician logins: tech1@belden.example, tech2@belden.example / BeldenDev!2026');
  console.log('Demo PM-admin login: pm.admin@belden.example / BeldenDev!2026');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
