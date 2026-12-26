import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exercises the WhatsApp intake pipeline end-to-end: the GET verification handshake, the
 * X-Hub-Signature-256 HMAC check over the raw body (main.ts's rawBody:true), the rule-based
 * classifier (classification-rules.ts), and the unrecognized-sender safe-ignore path. Needs
 * WHATSAPP_VERIFY_TOKEN/WHATSAPP_APP_SECRET set — apps/api/.env.example documents dev values.
 */
describe('WhatsApp intake (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN as string;
  const appSecret = process.env.WHATSAPP_APP_SECRET as string;

  function sign(body: string): string {
    return `sha256=${createHmac('sha256', appSecret).update(body).digest('hex')}`;
  }

  function textMessagePayload(fromPhone: string, text: string) {
    return JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'entry1',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                contacts: [{ wa_id: fromPhone, profile: { name: 'Test Sender' } }],
                messages: [
                  { from: fromPhone, id: `wamid.${Date.now()}`, timestamp: '1735000000', type: 'text', text: { body: text } },
                ],
              },
            },
          ],
        },
      ],
    });
  }

  async function login(email: string, password = 'BeldenDev!2026'): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login/password').send({ email, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    expect(verifyToken).toBeTruthy();
    expect(appSecret).toBeTruthy();

    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('completes the GET verification handshake with the correct token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/integrations/whatsapp/webhook')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': verifyToken, 'hub.challenge': 'echo-me' });
    expect(res.status).toBe(200);
    expect(res.text).toBe('echo-me');
  });

  it('rejects the handshake with the wrong token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/integrations/whatsapp/webhook')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong-token', 'hub.challenge': 'echo-me' });
    expect(res.status).toBe(403);
  });

  it('rejects a POST with a missing/invalid signature', async () => {
    const body = textMessagePayload('966500000001', 'irrelevant, should never reach the classifier');
    const res = await request(app.getHttpServer())
      .post('/api/v1/integrations/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=0000000000000000000000000000000000000000000000000000000000000000')
      .send(body);
    expect(res.status).toBe(403);
  });

  it('ignores a message from an unrecognized phone number without creating a request', async () => {
    const before = await prisma.maintenanceRequest.count();
    const auditBefore = await prisma.auditLog.count({ where: { action: 'whatsapp.unrecognized_sender' } });

    const body = textMessagePayload('966599999999', 'My AC is broken, please help urgently');
    const res = await request(app.getHttpServer())
      .post('/api/v1/integrations/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sign(body))
      .send(body);

    expect(res.status).toBe(201);
    expect(await prisma.maintenanceRequest.count()).toBe(before);
    expect(await prisma.auditLog.count({ where: { action: 'whatsapp.unrecognized_sender' } })).toBe(auditBefore + 1);
  });

  it('creates a correctly-classified, auto-dispatched request for the seeded resident phone number', async () => {
    // ELECTRICAL is the one category a seeded provider has opted into auto-dispatch for (a
    // configured ProviderCategory.standardRateAmount) — see the next describe block for the
    // full chain this triggers. Here we only check the request + classification themselves.
    const before = await prisma.maintenanceRequest.count();

    const body = textMessagePayload(
      '966500000001',
      'The electricity keeps cutting off in the bedroom, no power at all, this is an emergency',
    );
    const res = await request(app.getHttpServer())
      .post('/api/v1/integrations/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sign(body))
      .send(body);

    expect(res.status).toBe(201);
    expect(await prisma.maintenanceRequest.count()).toBe(before + 1);

    const created = await prisma.maintenanceRequest.findFirstOrThrow({
      where: { source: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
      include: { serviceCategory: true },
    });
    expect(created.serviceCategory.key).toBe('ELECTRICAL');
    expect(created.priority).toBe('URGENT');
    expect(created.contactPhone).toBe('+966500000001');
    // Auto-dispatch ran synchronously and drove this all the way to a proposed visit time,
    // with only the resident's own confirmation left (see the describe block below).
    expect(created.status).toBe('VISIT_PROPOSED');
  });

  it('leaves an unclear (fallback-classified) request on the normal manual-triage path', async () => {
    // No ServiceCategory other than ELECTRICAL has any ProviderCategory at all in the seed, so
    // a GENERAL-fallback message (no keyword matched) must never attempt auto-dispatch.
    const body = textMessagePayload('966500000001', 'asdkjhasd something is wrong please send someone');
    const res = await request(app.getHttpServer())
      .post('/api/v1/integrations/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sign(body))
      .send(body);
    expect(res.status).toBe(201);

    const created = await prisma.maintenanceRequest.findFirstOrThrow({
      where: { source: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
      include: { serviceCategory: true },
    });
    expect(created.serviceCategory.key).toBe('GENERAL');
    expect(created.status).toBe('SUBMITTED');
  });

  describe('auto-dispatch chain (clear WhatsApp request -> technician, no ops click)', () => {
    let residentToken: string;

    beforeAll(async () => {
      residentToken = await login('resident@belden.example');
    });

    it('auto-quotes, auto-approves, creates the work order, and proposes a visit with no human in the loop', async () => {
      const body = textMessagePayload(
        '966500000001',
        'No power in the kitchen outlet, breaker keeps tripping, electric fault',
      );
      const res = await request(app.getHttpServer())
        .post('/api/v1/integrations/whatsapp/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', sign(body))
        .send(body);
      expect(res.status).toBe(201);

      const created = await prisma.maintenanceRequest.findFirstOrThrow({
        where: { source: 'WHATSAPP', serviceCategory: { key: 'ELECTRICAL' } },
        orderBy: { createdAt: 'desc' },
      });
      expect(created.status).toBe('VISIT_PROPOSED');

      const quotation = await prisma.quotation.findFirstOrThrow({ where: { maintenanceRequestId: created.id } });
      expect(quotation.status).toBe('APPROVED');
      expect(quotation.labourCost).toBe(20_000);
      expect(quotation.totalAmount).toBe(23_000); // 20,000 + 15% VAT

      const workOrder = await prisma.workOrder.findUniqueOrThrow({ where: { maintenanceRequestId: created.id } });
      expect(workOrder.autoDispatched).toBe(true);
      expect(workOrder.status).toBe('CREATED');
      expect(workOrder.technicianId).toBeNull();

      const appointment = await prisma.appointment.findFirstOrThrow({ where: { maintenanceRequestId: created.id } });
      expect(appointment.status).toBe('PM_CONFIRMED');

      // The resident confirms their own visit time — the one step that stays manual.
      const confirm = await request(app.getHttpServer())
        .post(`/api/v1/appointments/${appointment.id}/confirm`)
        .set('Authorization', `Bearer ${residentToken}`);
      expect(confirm.status).toBe(201);
      expect(confirm.body.status).toBe('CONFIRMED');

      // Confirming was the only click needed — the technician is now assigned automatically.
      const dispatchedWorkOrder = await prisma.workOrder.findUniqueOrThrow({ where: { id: workOrder.id } });
      expect(dispatchedWorkOrder.status).toBe('TECHNICIAN_ASSIGNED');
      expect(dispatchedWorkOrder.technicianId).not.toBeNull();

      const finalRequest = await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: created.id } });
      expect(finalRequest.status).toBe('TECHNICIAN_ASSIGNED');

      // The default auto-proposed slot is deterministic ("tomorrow 10:00 UTC"), so a CONFIRMED
      // appointment left behind here would make the technician-conflict check reject the very
      // same slot on a same-day re-run — delete it so the suite stays repeatable, exactly like
      // work-orders.e2e-spec.ts's randomized dates avoid the same class of collision.
      await prisma.appointment.delete({ where: { id: appointment.id } });
    });
  });
});
