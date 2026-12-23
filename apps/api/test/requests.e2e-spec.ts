import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exercises Phase 3's Requests + Attachments modules end-to-end: creation, the manual
 * transition-rule table (packages/shared-types/src/request-actions.ts), resident-vs-staff
 * visibility/redaction, and file upload validation. Needs the same seeded DB as auth.e2e-spec.ts.
 */
describe('Requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let residentToken: string;
  let staffToken: string;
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
    residentToken = await login('resident@belden.example');
    staffToken = await login('ops.agent@belden.example');

    const unit = await prisma.unit.findFirstOrThrow({ where: { unitNumber: '1204' } });
    unitId = unit.id;
    const category = await prisma.serviceCategory.findUniqueOrThrow({ where: { key: 'ELECTRICAL' } });
    serviceCategoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates a request as the resident with an auto-generated BEL-YYYY-NNNNNN number', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({
        unitId,
        serviceCategoryId,
        title: 'Outlet sparking in the kitchen',
        description: 'The kitchen outlet sparks when I plug anything in, please send someone.',
      });

    expect(res.status).toBe(201);
    expect(res.body.requestNumber).toMatch(/^BEL-\d{4}-\d{6}$/);
    expect(res.body.status).toBe('SUBMITTED');
    expect(res.body.source).toBe('RESIDENT_APP');
  });

  it('rejects a resident creating a request on a unit they do not occupy', async () => {
    const otherUnit = await prisma.unit.create({
      data: {
        floorId: (await prisma.floor.findFirstOrThrow()).id,
        unitNumber: `TEST-${Date.now()}`,
        unitType: 'RESIDENTIAL',
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({
        unitId: otherUnit.id,
        serviceCategoryId,
        title: 'Should be rejected',
        description: 'Resident has no active occupancy on this unit.',
      });

    expect(res.status).toBe(403);
  });

  describe('once a request exists', () => {
    let requestId: string;

    beforeAll(async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          unitId,
          serviceCategoryId,
          title: 'AC not cooling at all',
          description: 'The bedroom AC blows warm air only.',
        });
      requestId = created.body.id;
    });

    it('redacts internalNotes for the resident but shows it to staff', async () => {
      await prisma.maintenanceRequest.update({
        where: { id: requestId },
        data: { internalNotes: 'Staff-only triage note' },
      });

      const residentView = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${residentToken}`);
      expect(residentView.body.internalNotes).toBeNull();

      const staffView = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffView.body.internalNotes).toBe('Staff-only triage note');
    });

    it('rejects a transition that skips the status matrix (SUBMITTED -> CLOSED)', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ toStatus: 'CLOSED' });
      expect(res.status).toBe(400);
    });

    it('lets staff move SUBMITTED -> UNDER_REVIEW, and records status history', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ toStatus: 'UNDER_REVIEW', notes: 'Looking into it' });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('UNDER_REVIEW');

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(detail.body.statusHistory).toEqual(
        expect.arrayContaining([expect.objectContaining({ previousStatus: 'SUBMITTED', newStatus: 'UNDER_REVIEW' })]),
      );
    });

    it('blocks a resident from a staff-only transition even though it is legal in the matrix', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ toStatus: 'QUOTATION_REQUIRED' });
      expect(res.status).toBe(403);
    });

    it('requires rejectionReason when rejecting', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/requests/${requestId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ toStatus: 'REJECTED' });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/rejectionReason/);
    });

    it('uploads a photo attachment and rejects an unsupported file type', async () => {
      const pngBuffer = Buffer.from(
        '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
          '1f15c4890000000a4944415478016300010000050001' +
          '0d2db400000000049454e44ae426082',
        'hex',
      );

      const okRes = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/attachments`)
        .set('Authorization', `Bearer ${residentToken}`)
        .attach('file', pngBuffer, { filename: 'leak.png', contentType: 'image/png' });
      expect(okRes.status).toBe(201);
      expect(okRes.body.kind).toBe('IMAGE');

      const badRes = await request(app.getHttpServer())
        .post(`/api/v1/requests/${requestId}/attachments`)
        .set('Authorization', `Bearer ${residentToken}`)
        .attach('file', Buffer.from('not an image'), { filename: 'bad.exe', contentType: 'application/x-msdownload' });
      expect(badRes.status).toBe(400);

      const listRes = await request(app.getHttpServer())
        .get(`/api/v1/requests/${requestId}/attachments`)
        .set('Authorization', `Bearer ${residentToken}`);
      expect(listRes.body).toHaveLength(1);
    });
  });
});
