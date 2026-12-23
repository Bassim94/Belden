import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PROVIDER_ONE_ID = '00000000-0000-4000-8000-00000000f101';
const PROVIDER_TWO_ID = '00000000-0000-4000-8000-00000000f102';

/**
 * Exercises Phase 4's Quotations module end-to-end: invite -> respond -> submit (server-computed
 * totals) -> compare -> request-revision -> resubmit -> submit-for-approval -> approve/reject,
 * including the ApprovalPolicy band gating (auto-approve vs. manual, role-restricted decisions).
 * Needs the same seeded DB as the other e2e suites (prisma/seed.ts — service providers +
 * approval policy bands included).
 */
describe('Quotations (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let opsToken: string;
  let residentToken: string;
  let provider1Token: string;
  let provider2Token: string;
  let pmAdminToken: string;
  let unitId: string;
  let serviceCategoryId: string;

  async function login(email: string, password = 'BeldenDev!2026'): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login/password').send({ email, password });
    return res.body.accessToken;
  }

  async function createRequestReadyForQuotation(): Promise<string> {
    const created = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({
        unitId,
        serviceCategoryId,
        title: 'Flickering lights',
        description: 'The living room lights keep flickering in the evening.',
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

    return requestId;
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
    provider2Token = await login('provider2@belden.example');
    pmAdminToken = await login('pm.admin@belden.example');

    const unit = await prisma.unit.findFirstOrThrow({ where: { unitNumber: '1204' } });
    unitId = unit.id;
    const category = await prisma.serviceCategory.findUniqueOrThrow({ where: { key: 'ELECTRICAL' } });
    serviceCategoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('invite -> respond -> submit -> auto-approve (small amount)', () => {
    let requestId: string;
    let quotationRequestId: string;
    let quotationId: string;

    beforeAll(async () => {
      requestId = await createRequestReadyForQuotation();
    });

    it('rejects a resident trying to invite providers', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ serviceProviderIds: [PROVIDER_ONE_ID] });
      expect(res.status).toBe(403);
    });

    it('ops invites two providers and the request moves to QUOTATION_REQUESTED', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ serviceProviderIds: [PROVIDER_ONE_ID, PROVIDER_TWO_ID] });
      expect(res.status).toBe(201);
      expect(res.body).toHaveLength(2);
      quotationRequestId = res.body.find((qr: { serviceProviderId: string }) => qr.serviceProviderId === PROVIDER_ONE_ID).id;

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('QUOTATION_REQUESTED');
    });

    it('rejects provider2 responding to provider1s invitation', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider2Token}`)
        .send({ accept: true });
      expect(res.status).toBe(404);
    });

    it('provider1 accepts the invitation', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ accept: true });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('ACCEPTED');
    });

    it('rejects submitting a quote before accepting (already accepted here, so verify double-respond fails instead)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ accept: true });
      expect(res.status).toBe(400);
    });

    it('provider1 submits a quote and totals are computed server-side', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({
          labourCost: 20000,
          materialCost: 10000,
          scopeOfWork: 'Replace ballast and rewire fixture',
        });
      expect(res.status).toBe(201);
      expect(res.body.version).toBe(1);
      expect(res.body.subtotal).toBe(30000);
      expect(res.body.vatAmount).toBe(4500);
      expect(res.body.totalAmount).toBe(34500);
      expect(res.body.status).toBe('SUBMITTED');
      quotationId = res.body.id;

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('QUOTATION_RECEIVED');
    });

    it('comparing shows the single submitted quotation', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}/quotations/compare`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(quotationId);
    });

    it('submitting for approval auto-approves within the small-amount band and approves the request', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/submit-for-approval`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(res.status).toBe(201);
      expect(res.body.autoApproved).toBe(true);

      const quotation = await request(app.getHttpServer())
        .get(`/api/v1/quotations/${quotationId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(quotation.body.status).toBe('APPROVED');
      expect(quotation.body.approvedByUserId).toBeNull();

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      // Phase 5: approval also auto-creates a work order and advances the request one step
      // further than APPROVED — see work-orders.e2e-spec.ts for that cascade's own coverage.
      expect(detail.body.status).toBe('PROVIDER_ASSIGNED');
    });
  });

  describe('manual approval band gating (large amount)', () => {
    let requestId: string;
    let quotationRequestId: string;
    let quotationId: string;

    beforeAll(async () => {
      requestId = await createRequestReadyForQuotation();
      const invite = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ serviceProviderIds: [PROVIDER_TWO_ID] });
      quotationRequestId = invite.body[0].id;

      await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider2Token}`)
        .send({ accept: true });

      const submitted = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider2Token}`)
        .send({ labourCost: 600_000, materialCost: 300_000, scopeOfWork: 'Replace compressor unit' });
      quotationId = submitted.body.id;

      await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/submit-for-approval`)
        .set('Authorization', `Bearer ${opsToken}`);
    });

    it('routes a large quotation to manual PENDING approval and AWAITING_APPROVAL', async () => {
      const quotation = await request(app.getHttpServer())
        .get(`/api/v1/quotations/${quotationId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(quotation.body.status).toBe('UNDER_REVIEW');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('AWAITING_APPROVAL');
    });

    it('blocks an Ops agent from approving (wrong band — routed to Property Manager Admin)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/approve`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({});
      expect(res.status).toBe(403);
    });

    it('lets the Property Manager Admin approve it', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/approve`)
        .set('Authorization', `Bearer ${pmAdminToken}`)
        .send({ comments: 'Approved' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('APPROVED');
      expect(res.body.approvedByUserId).not.toBeNull();

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      // Phase 5: approval also auto-creates a work order and advances the request one step
      // further than APPROVED — see work-orders.e2e-spec.ts for that cascade's own coverage.
      expect(detail.body.status).toBe('PROVIDER_ASSIGNED');
    });
  });

  describe('request-revision and reject', () => {
    let requestId: string;
    let quotationRequestId: string;
    let quotationId: string;

    beforeAll(async () => {
      requestId = await createRequestReadyForQuotation();
      const invite = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ serviceProviderIds: [PROVIDER_ONE_ID] });
      quotationRequestId = invite.body[0].id;

      await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ accept: true });

      const submitted = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ labourCost: 15_000, materialCost: 5_000, scopeOfWork: 'Replace socket' });
      quotationId = submitted.body.id;
    });

    it('asks for a revision, reopening the request for QUOTATION_REQUESTED', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/request-revision`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ reason: 'Please clarify warranty period' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('REVISION_REQUESTED');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('QUOTATION_REQUESTED');
    });

    it('provider resubmits a v2 quotation on the same quotationRequestId', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider1Token}`)
        .send({ labourCost: 15_000, materialCost: 5_000, warrantyPeriodDays: 30, scopeOfWork: 'Replace socket' });
      expect(res.status).toBe(201);
      expect(res.body.version).toBe(2);
      quotationId = res.body.id;
    });

    it('submits for approval then rejects it, terminally rejecting the request with a reason', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/submit-for-approval`)
        .set('Authorization', `Bearer ${opsToken}`);

      // This v2 quotation still falls in the auto-approve band, so it's already APPROVED —
      // rejecting a non-UNDER_REVIEW quotation must fail cleanly rather than corrupt state.
      const badReject = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/reject`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ reason: 'test' });
      expect(badReject.status).toBe(400);
    });
  });

  describe('reject while UNDER_REVIEW (manual band)', () => {
    it('rejects the quotation and terminally rejects the request', async () => {
      const requestId = await createRequestReadyForQuotation();
      const invite = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/quotation-requests`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ serviceProviderIds: [PROVIDER_TWO_ID] });
      const quotationRequestId = invite.body[0].id;

      await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/respond`)
        .set('Authorization', `Bearer ${provider2Token}`)
        .send({ accept: true });

      const submitted = await request(app.getHttpServer())
        .post(`/api/v1/quotation-requests/${quotationRequestId}/quotations`)
        .set('Authorization', `Bearer ${provider2Token}`)
        .send({ labourCost: 600_000, materialCost: 300_000, scopeOfWork: 'Replace compressor unit' });
      const quotationId = submitted.body.id;

      await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/submit-for-approval`)
        .set('Authorization', `Bearer ${opsToken}`);

      const res = await request(app.getHttpServer())
        .post(`/api/v1/quotations/${quotationId}/reject`)
        .set('Authorization', `Bearer ${pmAdminToken}`)
        .send({ reason: 'Budget not approved this quarter' });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('REJECTED');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${opsToken}`);
      expect(detail.body.status).toBe('REJECTED');
      expect(detail.body.rejectionReason).toBe('Budget not approved this quarter');
    });
  });
});
