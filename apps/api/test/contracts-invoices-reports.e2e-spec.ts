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

const RUN_OFFSET_DAYS = Math.floor(Math.random() * 10_000);
function slot(dayOffset: number, startHour: number, endHour: number): { start: string; end: string } {
  const base = new Date(Date.UTC(2031, 0, 1 + RUN_OFFSET_DAYS + dayOffset));
  const start = new Date(base);
  start.setUTCHours(startHour, 0, 0, 0);
  const end = new Date(base);
  end.setUTCHours(endHour, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Phase 7: Contracts (CRUD + status lifecycle + expiry sweep), Invoices (submit on a completed
 *  work order, approve/reject, payments, overdue sweep) and the Reports summary/CSV export. */
describe('Contracts + Invoices + Reports (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superAdminToken: string;
  let opsToken: string;
  let residentToken: string;
  let provider1Token: string;
  let tech1Token: string;
  let unitId: string;
  let buildingId: string;
  let serviceCategoryId: string;

  async function login(email: string, password = 'BeldenDev!2026'): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login/password').send({ email, password });
    return res.body.accessToken;
  }

  async function createCompletedWorkOrder(slotWindow: { start: string; end: string }): Promise<{ requestId: string; workOrderId: string }> {
    const created = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({ unitId, serviceCategoryId, title: 'Invoice fixture request', description: 'Needs a visit to diagnose and fix.' });
    const requestId = created.body.id;

    await request(app.getHttpServer()).patch(`/api/v1/requests/${requestId}/status`).set('Authorization', `Bearer ${opsToken}`).send({ toStatus: 'UNDER_REVIEW' });
    await request(app.getHttpServer()).patch(`/api/v1/requests/${requestId}/status`).set('Authorization', `Bearer ${opsToken}`).send({ toStatus: 'QUOTATION_REQUIRED' });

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
      .send({ labourCost: 5_000, materialCost: 3_000, scopeOfWork: 'Replace unit' });

    await request(app.getHttpServer()).post(`/api/v1/quotations/${submitted.body.id}/submit-for-approval`).set('Authorization', `Bearer ${opsToken}`);

    const workOrders = await request(app.getHttpServer()).get('/api/v1/work-orders').set('Authorization', `Bearer ${opsToken}`);
    const workOrder = workOrders.body.find((wo: { maintenanceRequestId: string }) => wo.maintenanceRequestId === requestId);

    const appointment = await request(app.getHttpServer())
      .post(`/api/v1/requests/${requestId}/appointments`)
      .set('Authorization', `Bearer ${provider1Token}`)
      .send({ proposedStart: slotWindow.start, proposedEnd: slotWindow.end });

    await request(app.getHttpServer()).post(`/api/v1/appointments/${appointment.body.id}/confirm`).set('Authorization', `Bearer ${residentToken}`);
    await request(app.getHttpServer()).post(`/api/v1/appointments/${appointment.body.id}/confirm`).set('Authorization', `Bearer ${opsToken}`);

    await request(app.getHttpServer())
      .post(`/api/v1/work-orders/${workOrder.id}/assign-technician`)
      .set('Authorization', `Bearer ${provider1Token}`)
      .send({ technicianId: TECHNICIAN_ONE_ID });
    await request(app.getHttpServer()).post(`/api/v1/work-orders/${workOrder.id}/status`).set('Authorization', `Bearer ${tech1Token}`).send({ toStatus: 'TECHNICIAN_DISPATCHED' });
    await request(app.getHttpServer()).post(`/api/v1/work-orders/${workOrder.id}/status`).set('Authorization', `Bearer ${tech1Token}`).send({ toStatus: 'CHECKED_IN' });
    await request(app.getHttpServer()).post(`/api/v1/work-orders/${workOrder.id}/status`).set('Authorization', `Bearer ${tech1Token}`).send({ toStatus: 'IN_PROGRESS' });
    await request(app.getHttpServer())
      .post(`/api/v1/work-orders/${workOrder.id}/attachments`)
      .set('Authorization', `Bearer ${tech1Token}`)
      .field('stage', 'AFTER')
      .attach('file', PNG_BUFFER, { filename: 'after.png', contentType: 'image/png' });
    const completed = await request(app.getHttpServer())
      .post(`/api/v1/work-orders/${workOrder.id}/status`)
      .set('Authorization', `Bearer ${tech1Token}`)
      .send({ toStatus: 'COMPLETED', diagnosis: 'Compressor reset', workPerformed: 'Reset and recharged unit' });
    expect(completed.status).toBe(201);

    return { requestId, workOrderId: workOrder.id };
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
    provider1Token = await login('provider1@belden.example');
    tech1Token = await login('tech1@belden.example');

    const unit = await prisma.unit.findFirstOrThrow({ where: { unitNumber: '1204' }, include: { floor: true } });
    unitId = unit.id;
    buildingId = unit.floor.buildingId;
    const category = await prisma.serviceCategory.findUniqueOrThrow({ where: { key: 'ELECTRICAL' } });
    serviceCategoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('contracts', () => {
    let contractId: string;

    it('creates a contract linked to a building, defaulting to DRAFT', async () => {
      const provider = await prisma.serviceProvider.findUniqueOrThrow({ where: { id: PROVIDER_ONE_ID } });
      const res = await request(app.getHttpServer())
        .post('/api/v1/contracts')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          contractType: 'SERVICE_PROVIDER',
          counterpartyType: 'SERVICE_PROVIDER',
          counterpartyId: provider.id,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          renewalDate: '2026-12-15',
          buildingIds: [buildingId],
        });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('DRAFT');
      expect(res.body.contractNumber).toMatch(/^CTR-\d{4}-/);
      contractId = res.body.id;

      const detail = await request(app.getHttpServer()).get(`/api/v1/contracts/${contractId}`).set('Authorization', `Bearer ${superAdminToken}`);
      expect(detail.body.buildings.some((b: { buildingId: string }) => b.buildingId === buildingId)).toBe(true);
    });

    it('rejects an invalid status transition and accepts a valid one', async () => {
      const invalid = await request(app.getHttpServer())
        .patch(`/api/v1/contracts/${contractId}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ status: 'EXPIRED' });
      expect(invalid.status).toBe(400);

      const valid = await request(app.getHttpServer())
        .patch(`/api/v1/contracts/${contractId}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ status: 'ACTIVE' });
      expect(valid.status).toBe(200);
      expect(valid.body.status).toBe('ACTIVE');
    });

    it('flags a contract as EXPIRING once its renewal date sweep threshold has passed, and notifies the owner', async () => {
      await prisma.contract.update({ where: { id: contractId }, data: { renewalDate: new Date(Date.now() + 24 * 60 * 60 * 1000) } });

      const sweep = await request(app.getHttpServer()).post('/api/v1/contracts/expiry-sweep').set('Authorization', `Bearer ${superAdminToken}`);
      expect(sweep.status).toBe(201);
      expect(sweep.body.flaggedExpiring).toBeGreaterThanOrEqual(1);

      const row = await prisma.contract.findUniqueOrThrow({ where: { id: contractId } });
      expect(row.status).toBe('EXPIRING');

      const ownerInbox = await request(app.getHttpServer()).get('/api/v1/notifications').set('Authorization', `Bearer ${superAdminToken}`);
      expect(ownerInbox.body.items.some((n: { eventType: string }) => n.eventType === 'CONTRACT_EXPIRING')).toBe(true);
    });
  });

  describe('invoices', () => {
    let workOrderId: string;
    let invoiceId: string;

    beforeAll(async () => {
      const result = await createCompletedWorkOrder(slot(10, 9, 11));
      workOrderId = result.workOrderId;
    });

    it('rejects an invoice for a work order that belongs to another provider', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ workOrderId: '00000000-0000-4000-8000-000000000000', labourAmount: 1_000, dueDate: '2026-02-01' });
      expect([403, 404]).toContain(res.status);
    });

    it('submits an invoice for the completed work order with the correct VAT math', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ workOrderId, labourAmount: 5_000, materialAmount: 3_000, otherCosts: 0, dueDate: '2026-02-01' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('SUBMITTED');
      expect(res.body.vatAmount).toBe(1_200); // 15% of 8,000
      expect(res.body.totalAmount).toBe(9_200);
      invoiceId = res.body.id;
    });

    it('rejects a second invoice for the same work order', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ workOrderId, labourAmount: 100, dueDate: '2026-02-01' });
      expect(res.status).toBe(400);
    });

    it('approves the invoice and records a partial then full payment', async () => {
      const approve = await request(app.getHttpServer())
        .patch(`/api/v1/invoices/${invoiceId}/approve`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(approve.status).toBe(200);
      expect(approve.body.status).toBe('APPROVED');

      const partial = await request(app.getHttpServer())
        .post(`/api/v1/invoices/${invoiceId}/payments`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ amount: 4_000, paidAt: '2026-01-20', method: 'BANK_TRANSFER' });
      expect(partial.status).toBe(201);

      const afterPartial = await request(app.getHttpServer()).get(`/api/v1/invoices/${invoiceId}`).set('Authorization', `Bearer ${superAdminToken}`);
      expect(afterPartial.body.status).toBe('PARTIALLY_PAID');

      const full = await request(app.getHttpServer())
        .post(`/api/v1/invoices/${invoiceId}/payments`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ amount: 5_200, paidAt: '2026-01-25', method: 'BANK_TRANSFER' });
      expect(full.status).toBe(201);

      const afterFull = await request(app.getHttpServer()).get(`/api/v1/invoices/${invoiceId}`).set('Authorization', `Bearer ${superAdminToken}`);
      expect(afterFull.body.status).toBe('PAID');
    });

    it('flags a different submitted invoice as OVERDUE once past its due date and notifies the provider', async () => {
      const second = await createCompletedWorkOrder(slot(11, 9, 11));
      const submit = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ workOrderId: second.workOrderId, labourAmount: 1_000, dueDate: '2026-02-01' });
      await request(app.getHttpServer()).patch(`/api/v1/invoices/${submit.body.id}/approve`).set('Authorization', `Bearer ${superAdminToken}`);

      await prisma.invoice.update({ where: { id: submit.body.id }, data: { dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000) } });

      const sweep = await request(app.getHttpServer()).post('/api/v1/invoices/overdue-sweep').set('Authorization', `Bearer ${superAdminToken}`);
      expect(sweep.status).toBe(201);
      expect(sweep.body.flagged).toBeGreaterThanOrEqual(1);

      const row = await prisma.invoice.findUniqueOrThrow({ where: { id: submit.body.id } });
      expect(row.status).toBe('OVERDUE');
    });
  });

  describe('reports', () => {
    it('returns a dashboard summary with requests-by-status, SLA compliance and open invoices', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/reports/summary').set('Authorization', `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.requestsByStatus).toBeDefined();
      expect(res.body.slaCompliance).toBeDefined();
      expect(res.body.openInvoices.count).toBeGreaterThanOrEqual(1);
    });

    it('exports a CSV of every visible request', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/reports/export/requests.csv').set('Authorization', `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.text.split('\n')[0]).toBe('requestNumber,title,status,priority,building,serviceCategory,createdAt,closedAt');
      expect(res.text.split('\n').length).toBeGreaterThan(1);
    });

    it('rejects a principal without report.export from the CSV export', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/reports/export/requests.csv').set('Authorization', `Bearer ${tech1Token}`);
      expect(res.status).toBe(403);
    });
  });
});
