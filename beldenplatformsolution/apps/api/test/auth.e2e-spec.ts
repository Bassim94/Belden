import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exercises the auth flow end-to-end against a real database (see docs/operations/
 * testing-strategy.md — brief §22 workflow #1, #9, #20). Requires DATABASE_URL/REDIS_URL/
 * JWT_*_SECRET env vars pointing at a running Postgres+Redis and a seeded database
 * (`npm run seed --workspace apps/api`) — provided by CI via docker-compose.ci.yml / the
 * GitHub Actions service containers.
 */
describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects login with a wrong password (401, generic message)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'ops.agent@belden.example', password: 'definitely-wrong' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  it('logs in with correct seeded credentials and returns a token pair', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'ops.agent@belden.example', password: 'BeldenDev!2026' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
  });

  it('rejects an unauthenticated request to a protected route (401)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/users');
    expect(res.status).toBe(401);
  });

  it('rejects an authenticated-but-unauthorized request (403) — ops agent lacks user.manage', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'ops.agent@belden.example', password: 'BeldenDev!2026' });

    const res = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(res.status).toBe(403);
  });

  it('allows a super admin (holds user.manage) to list users in their organization', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'super.admin@belden.example', password: 'BeldenDev!2026' });

    const res = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.items.length).toBeGreaterThan(0);
    // Passwords must never leave the API (brief §19).
    expect(res.body.items[0].passwordHash).toBeUndefined();
  });

  it('rotates refresh tokens and detects reuse of an already-rotated token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'finance@belden.example', password: 'BeldenDev!2026' });

    const firstRefresh = login.body.refreshToken as string;

    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(firstRefresh);

    const reuse = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(reuse.status).toBe(401);

    // Reuse detection must also have revoked the *new* token from the same family.
    const rotatedAgain = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(rotatedAgain.status).toBe(401);
  });

  it('writes an audit log row for a successful login', async () => {
    const before = await prisma.auditLog.count({ where: { action: 'auth.login_succeeded' } });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login/password')
      .send({ email: 'auditor@belden.example', password: 'BeldenDev!2026' });

    const after = await prisma.auditLog.count({ where: { action: 'auth.login_succeeded' } });
    expect(after).toBe(before + 1);
  });
});
