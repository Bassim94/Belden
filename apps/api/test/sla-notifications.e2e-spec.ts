import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exercises Phase 6's SLA engine + notification hooks: a new request picks up the org-wide
 * default SlaPolicy seeded by prisma/seed.ts and starts its response/resolution timers; the
 * first status transition stops the response timer and fires a resident-facing notification;
 * a manually-triggered sweep against a backdated deadline raises a breach + escalation + an
 * ops-agent notification; escalations can then be resolved.
 */
describe('SLA + Notifications (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superAdminToken: string;
  let opsToken: string;
  let residentToken: string;
  let unitId: string;
  let serviceCategoryId: string;

  async function login(email: string, password = 'BeldenDev!2026'): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login/password').send({ email, password });
    return res.body.accessToken;
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    superAdminToken = await login('super.admin@belden.example');
    opsToken = await login('ops.agent@belden.example');
    residentToken = await login('resident@belden.example');

    const unit = await prisma.unit.findFirstOrThrow({ where: { unitNumber: '1204' } });
    unitId = unit.id;
    const category = await prisma.serviceCategory.findUniqueOrThrow({ where: { key: 'ELECTRICAL' } });
    serviceCategoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('SLA policy resolution on request creation', () => {
    it('attaches the org-wide default policy and starts response + resolution timers', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ unitId, serviceCategoryId, title: 'Leaking tap', description: 'Kitchen tap is leaking steadily.' });
      expect(created.status).toBe(201);
      const requestId = created.body.id;

      const row = await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: requestId } });
      expect(row.slaPolicyId).not.toBeNull();
      expect(row.responseDeadline).not.toBeNull();
      expect(row.resolutionDeadline).not.toBeNull();

      const timers = await prisma.slaTimerEvent.findMany({ where: { maintenanceRequestId: requestId } });
      expect(timers.filter((t) => t.stage === 'response' && t.eventType === 'START')).toHaveLength(1);
      expect(timers.filter((t) => t.stage === 'resolution' && t.eventType === 'START')).toHaveLength(1);
    });

    it('stops the response timer and notifies the resident on the first status change', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ unitId, serviceCategoryId, title: 'Broken light switch', description: 'Switch does not turn the light on.' });
      const requestId = created.body.id;

      await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ toStatus: 'UNDER_REVIEW' });

      const timers = await prisma.slaTimerEvent.findMany({ where: { maintenanceRequestId: requestId, stage: 'response' } });
      expect(timers.some((t) => t.eventType === 'STOP')).toBe(true);

      const inbox = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${residentToken}`);
      expect(inbox.status).toBe(200);
      expect(inbox.body.items.some((n: { eventType: string; relatedEntityId: string }) => n.eventType === 'REQUEST_STATUS_CHANGED' && n.relatedEntityId === requestId)).toBe(
        true,
      );
    });
  });

  describe('breach sweep + escalations', () => {
    it('raises a breach + escalation + ops notification once a deadline has passed, and the escalation can be resolved', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ unitId, serviceCategoryId, title: 'AC not cooling', description: 'The unit runs but blows warm air.' });
      const requestId = created.body.id;

      // Test-determinism pattern already used elsewhere in this suite (see work-orders.e2e-spec's
      // use of real fixture timestamps): backdate the response deadline directly so the sweep has
      // something to find without needing to sleep past the real SLA window.
      await prisma.maintenanceRequest.update({
        where: { id: requestId },
        data: { responseDeadline: new Date(Date.now() - 60_000) },
      });

      const sweep = await request(app.getHttpServer()).post('/api/v1/sla/sweep').set('Authorization', `Bearer ${superAdminToken}`);
      expect(sweep.status).toBe(201);
      expect(sweep.body.breaches).toBeGreaterThanOrEqual(1);

      const events = await prisma.slaEvent.findMany({ where: { maintenanceRequestId: requestId, stage: 'response' } });
      expect(events.some((e) => e.type === 'BREACH')).toBe(true);

      const escalation = await prisma.escalation.findFirstOrThrow({ where: { maintenanceRequestId: requestId } });
      expect(escalation.status).toBe('OPEN');

      const opsInbox = await request(app.getHttpServer()).get('/api/v1/notifications').set('Authorization', `Bearer ${opsToken}`);
      expect(opsInbox.body.items.some((n: { eventType: string }) => n.eventType === 'SLA_BREACH')).toBe(true);

      const list = await request(app.getHttpServer()).get('/api/v1/sla/escalations').set('Authorization', `Bearer ${superAdminToken}`);
      expect(list.status).toBe(200);
      expect(list.body.some((e: { id: string }) => e.id === escalation.id)).toBe(true);

      const resolve = await request(app.getHttpServer())
        .patch(`/api/v1/sla/escalations/${escalation.id}/resolve`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ notes: 'Technician dispatched same day' });
      expect(resolve.status).toBe(200);
      expect(resolve.body.status).toBe('RESOLVED');

      // Re-sweeping must not raise a duplicate breach event for the same stage.
      await request(app.getHttpServer()).post('/api/v1/sla/sweep').set('Authorization', `Bearer ${superAdminToken}`);
      const eventsAfter = await prisma.slaEvent.findMany({ where: { maintenanceRequestId: requestId, stage: 'response', type: 'BREACH' } });
      expect(eventsAfter).toHaveLength(1);
    });
  });

  describe('SLA policy CRUD', () => {
    it('creates a building-scoped policy and lists it', async () => {
      const building = await prisma.building.findFirstOrThrow({});
      const create = await request(app.getHttpServer())
        .post('/api/v1/sla/policies')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ buildingId: building.id, responseMinutes: 30, resolutionMinutes: 720 });
      expect(create.status).toBe(201);
      expect(create.body.buildingId).toBe(building.id);

      const list = await request(app.getHttpServer()).get('/api/v1/sla/policies').set('Authorization', `Bearer ${superAdminToken}`);
      expect(list.status).toBe(200);
      expect(list.body.some((p: { id: string }) => p.id === create.body.id)).toBe(true);
    });
  });

  describe('notification inbox', () => {
    it('marks a notification as read', async () => {
      const inbox = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${residentToken}`);
      const unread = inbox.body.items.find((n: { readAt: string | null }) => !n.readAt);
      expect(unread).toBeDefined();

      const read = await request(app.getHttpServer())
        .patch(`/api/v1/notifications/${unread.id}/read`)
        .set('Authorization', `Bearer ${residentToken}`);
      expect(read.status).toBe(200);
      expect(read.body.readAt).not.toBeNull();
    });

    it('rejects marking someone else\'s notification as read', async () => {
      const inbox = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${residentToken}`);
      const notification = inbox.body.items[0];

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/notifications/${notification.id}/read`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(res.status).toBe(403);
    });
  });
});
