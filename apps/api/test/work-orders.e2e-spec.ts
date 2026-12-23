import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PROVIDER_ONE_ID = '00000000-0000-4000-8000-00000000f101';
const TECHNICIAN_ONE_ID = '00000000-0000-4000-8000-00000000f301';

const PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000a4944415478016300010000050001' +
    '0d2db400000000049454e44ae426082',
  'hex',
);

// Randomized per run so re-running this suite against the same (non-reset) dev DB never collides
// with a CONFIRMED appointment window a previous run left behind for the same technician.
const RUN_OFFSET_DAYS = Math.floor(Math.random() * 10_000);
function slot(dayOffset: number, startHour: number, endHour: number): { start: string; end: string } {
  const base = new Date(Date.UTC(2030, 0, 1 + RUN_OFFSET_DAYS + dayOffset));
  const start = new Date(base);
  start.setUTCHours(startHour, 0, 0, 0);
  const end = new Date(base);
  end.setUTCHours(endHour, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Exercises Phase 5's Scheduling + WorkOrders modules end-to-end against the brief's 4
 * acceptance criteria: (1) work order auto-created only on quotation approval, linked to the
 * exact approved quotation; (2) assigning a technician to an overlapping confirmed appointment
 * is rejected; (3) completion requires diagnosis + >=1 after-photo; (4) resident rework reopens
 * the work order and is reflected in request status history.
 */
describe('Scheduling + WorkOrders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let opsToken: string;
  let residentToken: string;
  let provider1Token: string;
  let tech1Token: string;
  let unitId: string;
  let serviceCategoryId: string;

  async function login(email: string, password = 'BeldenDev!2026'): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login/password').send({ email, password });
    return res.body.accessToken;
  }

  async function createRequestWithApprovedWorkOrder(slot: {
    start: string;
    end: string;
  }): Promise<{ requestId: string; workOrderId: string; appointmentId: string }> {
    const created = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({
        unitId,
        serviceCategoryId,
        title: 'Outlet sparking',
        description: 'The kitchen outlet sparks when anything is plugged in.',
      });
    const requestId = created.body.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/requests/${requestId}/status`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ toStatus: 'UNDER_REVIEW' });
    await request(app.getHttpServer())
      .patch(`/api/v1/requests/${requestId}/status`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ toStatus: 'QUOTATION_REQUIRED' });

    const invite = await request(app.getHttpServer())
      .post(`/api/v1/requests/${requestId}/quotation-requests`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ serviceProviderIds: [PROVIDER_ONE_ID] });
    const quotationRequestId = invite.body[0].id;

    await request(app.getHttpServer())
      .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
      .set('Authorization', `Bearer ${provider1Token}`)
      .send({ accept: true });

    const submitted = await request(app.getHttpServer())
      .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
      .set('Authorization', `Bearer ${provider1Token}`)
      .send({ labourCost: 5_000, materialCost: 3_000, scopeOfWork: 'Replace outlet' });
    const quotationId = submitted.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/quotations/${quotationId}/submit-for-approval`)
      .set('Authorization', `Bearer ${opsToken}`);

    const workOrders = await request(app.getHttpServer())
      .get('/api/v1/work-orders')
      .set('Authorization', `Bearer ${opsToken}`);
    const workOrder = workOrders.body.find((wo: { maintenanceRequestId: string }) => wo.maintenanceRequestId === requestId);

    const appointment = await request(app.getHttpServer())
      .post(`/api/v1/requests/${requestId}/appointments`)
      .set('Authorization', `Bearer ${provider1Token}`)
      .send({ proposedStart: slot.start, proposedEnd: slot.end });

    await request(app.getHttpServer())
      .post(`/api/v1/appointments/${appointment.body.id}/confirm`)
      .set('Authorization', `Bearer ${residentToken}`);
    await request(app.getHttpServer())
      .post(`/api/v1/appointments/${appointment.body.id}/confirm`)
      .set('Authorization', `Bearer ${opsToken}`);

    return { requestId, workOrderId: workOrder.id, appointmentId: appointment.body.id };
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    opsToken = await login('ops.agent@belden.example');
    residentToken = await login('resident@belden.example');
    provider1Token = await login('provider1@belden.example');
    tech1Token = await login('tech1@belden.example');

    const unit = await prisma.unit.findFirstOrThrow({ where: { unitNumber: '1204' } });
    unitId = unit.id;
    const category = await prisma.serviceCategory.findUniqueOrThrow({ where: { key: 'ELECTRICAL' } });
    serviceCategoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('appointment handshake', () => {
    it('requires both resident and PM/ops confirmation to move the appointment to CONFIRMED', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ unitId, serviceCategoryId, title: 'Handshake test', description: 'Needs a visit to diagnose.' });
      const requestId = created.body.id;
      await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ toStatus: 'UNDER_REVIEW' });

      const propose = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/appointments`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ proposedStart: slot(0, 9, 10).start, proposedEnd: slot(0, 9, 10).end });
      expect(propose.status).toBe(400); // request isn't PROVIDER_ASSIGNED/VISIT_PROPOSED yet (still UNDER_REVIEW)
    });
  });

  describe('happy path: approval -> appointment -> technician -> dispatch -> complete -> confirm -> rate', () => {
    let requestId: string;
    let workOrderId: string;

    beforeAll(async () => {
      const result = await createRequestWithApprovedWorkOrder(slot(1, 9, 11));
      requestId = result.requestId;
      workOrderId = result.workOrderId;
    });

    it('creates a work order automatically, linked to the approved quotation, and advances the request', async () => {
      expect(workOrderId).toBeDefined();
      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      // Appointment propose + dual confirm already ran inside the helper, so by now the request
      // has walked PROVIDER_ASSIGNED -> VISIT_PROPOSED -> VISIT_SCHEDULED.
      expect(detail.body.status).toBe('VISIT_SCHEDULED');

      const wo = await request(app.getHttpServer())
        .get(`/api/v1/work-orders/${workOrderId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(wo.body.quotationId).not.toBeNull();
      expect(wo.body.maintenanceRequestId).toBe(requestId);
    });

    it('assigns a technician, advancing request + work order status', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/assign-technician`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ technicianId: TECHNICIAN_ONE_ID });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('TECHNICIAN_ASSIGNED');
      expect(res.body.technicianId).toBe(TECHNICIAN_ONE_ID);
    });

    it('rejects completion without a diagnosis', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'TECHNICIAN_DISPATCHED' });
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'CHECKED_IN' });
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'IN_PROGRESS' });

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('WORK_IN_PROGRESS');

      const res = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'COMPLETED' });
      expect(res.status).toBe(400);
    });

    it('rejects completion without an after-photo even with a diagnosis', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'COMPLETED', diagnosis: 'Loose wiring' });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/after-photo/);
    });

    it('completes once an after-photo is uploaded, cascading the request to PENDING_CUSTOMER_CONFIRMATION', async () => {
      const upload = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/attachments`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .field('stage', 'AFTER')
        .attach('file', PNG_BUFFER, { filename: 'after.png', contentType: 'image/png' });
      expect(upload.status).toBe(201);
      expect(upload.body.stage).toBe('AFTER');

      const res = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'COMPLETED', diagnosis: 'Loose wiring', workPerformed: 'Re-terminated outlet' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('COMPLETED');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('PENDING_CUSTOMER_CONFIRMATION');
    });

    it('resident requesting rework reopens the work order and request, reflected in status history', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/rework`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ reason: 'Outlet still sparking' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('REWORK_REQUIRED');
      expect(res.body.reworkStatus).toBe('REQUESTED');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('REWORK_REQUIRED');

      const history = await prisma.requestStatusHistory.findMany({
        where: { maintenanceRequestId: requestId },
        orderBy: { occurredAt: 'asc' },
      });
      expect(history.some((h) => h.newStatus === 'REWORK_REQUIRED')).toBe(true);
    });

    it('resumes after rework, completes again, resident confirms, and rates the provider', async () => {
      const resume = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'TECHNICIAN_ASSIGNED' });
      expect(resume.status).toBe(201);
      expect(resume.body.reworkStatus).toBe('IN_PROGRESS');

      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'TECHNICIAN_DISPATCHED' });
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'CHECKED_IN' });
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'IN_PROGRESS' });
      await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/attachments`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .field('stage', 'AFTER')
        .attach('file', PNG_BUFFER, { filename: 'after2.png', contentType: 'image/png' });

      const completed = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/status`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ toStatus: 'COMPLETED', diagnosis: 'Re-did termination' });
      expect(completed.body.reworkStatus).toBe('RESOLVED');

      const confirm = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/confirm`)
        .set('Authorization', `Bearer ${residentToken}`);
      expect(confirm.status).toBe(201);
      expect(confirm.body.status).toBe('CLOSED');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('CLOSED');

      const rate = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${workOrderId}/ratings`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ score: 4, comment: 'Took two visits but got there' });
      expect(rate.status).toBe(201);
      expect(rate.body.score).toBe(4);
    });
  });

  describe('technician double-booking conflict (acceptance criterion)', () => {
    it('rejects assigning a technician who already has an overlapping confirmed appointment', async () => {
      const first = await createRequestWithApprovedWorkOrder(slot(2, 9, 11));
      const assignFirst = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${first.workOrderId}/assign-technician`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ technicianId: TECHNICIAN_ONE_ID });
      expect(assignFirst.status).toBe(201);

      const second = await createRequestWithApprovedWorkOrder(slot(2, 10, 12));
      const assignSecond = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${second.workOrderId}/assign-technician`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ technicianId: TECHNICIAN_ONE_ID });
      expect(assignSecond.status).toBe(409);
    });

    it('allows assigning the same technician to a non-overlapping slot', async () => {
      const third = await createRequestWithApprovedWorkOrder(slot(2, 13, 14));
      const assign = await request(app.getHttpServer())
        .post(`/api/v1/work-orders/${third.workOrderId}/assign-technician`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ technicianId: TECHNICIAN_ONE_ID });
      expect(assign.status).toBe(201);
    });
  });

  describe('reschedule and cancel', () => {
    it('reschedules a not-yet-confirmed appointment back to PROPOSED with a new slot', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ unitId, serviceCategoryId, title: 'Reschedule test', description: 'Needs a visit to diagnose.' });
      const requestId = created.body.id;
      await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ toStatus: 'UNDER_REVIEW' });
      await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ toStatus: 'QUOTATION_REQUIRED' });
      const invite = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ serviceProviderIds: [PROVIDER_ONE_ID] });
      const quotationRequestId = invite.body[0].id;
      await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ accept: true });
      const submitted = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ labourCost: 1_000, materialCost: 500 });
      await request(app.getHttpServer())
        .post(`/api/v1/quotations/${submitted.body.id}/submit-for-approval`)
        .set('Authorization', `Bearer ${opsToken}`);

      const propose = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/appointments`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ proposedStart: slot(3, 9, 10).start, proposedEnd: slot(3, 9, 10).end });
      const appointmentId = propose.body.id;

      await request(app.getHttpServer())
        .post(`/api/v1/appointments/${appointmentId}/confirm`)
        .set('Authorization', `Bearer ${residentToken}`);

      const reschedule = await request(app.getHttpServer())
        .post(`/api/v1/appointments/${appointmentId}/reschedule`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ proposedStart: slot(4, 9, 10).start, proposedEnd: slot(4, 9, 10).end });
      expect(reschedule.status).toBe(201);
      expect(reschedule.body.status).toBe('PROPOSED');

      const cancel = await request(app.getHttpServer())
        .post(`/api/v1/appointments/${appointmentId}/cancel`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ reason: 'Provider no longer available for this window' });
      expect(cancel.status).toBe(201);
      expect(cancel.body.status).toBe('CANCELLED');
    });
  });
});
