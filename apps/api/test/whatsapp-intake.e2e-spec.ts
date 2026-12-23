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

  it('creates a correctly-classified request for the seeded resident phone number', async () => {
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
    expect(created.status).toBe('SUBMITTED');
  });
});
