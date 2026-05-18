/**
 * Integration tests — full NestJS app with mocked Prisma + Mongo.
 * No real database required; all DB calls are intercepted by jest mocks.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const request = require('supertest');
import * as bcrypt from 'bcryptjs';
import { DataSource, FindingCategory, Priority } from '@prisma/client';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { MongoService } from '../mongo/mongo.service';

// ── shared mocks ──────────────────────────────────────────────────────────────

const prismaMock = {
  user:       { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
  turbine:    { findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  inspection: { findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  finding:    { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  repairPlan: { findUnique: jest.fn(), upsert: jest.fn() },
  $connect:    jest.fn(),
  $disconnect: jest.fn(),
};
const mongoMock = { log: jest.fn() };

// ── app bootstrap (shared across all suites in this file) ─────────────────────

let app: INestApplication;
let token: string;

beforeAll(async () => {
  const mod: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService).useValue(prismaMock)
    .overrideProvider(MongoService).useValue(mongoMock)
    .compile();

  app = mod.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
  await app.init();

  // obtain a real JWT once
  const hash = await bcrypt.hash('secret', 10);
  prismaMock.user.findUnique.mockResolvedValue({
    id: 'u-admin', email: 'admin@test.com', name: 'Admin',
    role: 'ADMIN', passwordHash: hash,
  });
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email: 'admin@test.com', password: 'secret' });
  token = res.body.access_token;
});

afterAll(async () => {
  await app.close();
});

// reset mocks between tests so each test is isolated
beforeEach(() => jest.resetAllMocks());

// ── Auth ──────────────────────────────────────────────────────────────────────

describe('Auth — POST /api/auth/login', () => {
  it('returns 401 for unknown email', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nobody@x.com', password: 'password123' })
      .expect(401);
  });

  it('returns 401 for wrong password', async () => {
    const hash = await bcrypt.hash('correctpass', 10);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u-1', email: 'a@b.com', passwordHash: hash, role: 'ADMIN', name: 'A',
    });
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'wrongpass' })
      .expect(401);
  });

  it('returns access_token for valid credentials', async () => {
    const hash = await bcrypt.hash('secret', 10);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u-1', email: 'a@b.com', passwordHash: hash, role: 'ADMIN', name: 'A',
    });
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'secret' })
      .expect(201);
    expect(res.body.access_token).toBeDefined();
    expect(res.body.user.email).toBe('a@b.com');
  });
});

// ── Turbines ──────────────────────────────────────────────────────────────────

describe('Turbines — CRUD', () => {
  it('GET /api/turbines — returns list', async () => {
    prismaMock.turbine.findMany.mockResolvedValue([{ id: 't-1', name: 'WT-01' }]);
    const res = await request(app.getHttpServer())
      .get('/api/turbines')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toHaveLength(1);
  });

  it('GET /api/turbines — 401 without token', async () => {
    await request(app.getHttpServer()).get('/api/turbines').expect(401);
  });

  it('POST /api/turbines — creates turbine', async () => {
    prismaMock.turbine.findFirst.mockResolvedValue(null);
    prismaMock.turbine.create.mockResolvedValue({ id: 't-1', name: 'WT-01' });
    const res = await request(app.getHttpServer())
      .post('/api/turbines')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'WT-01' })
      .expect(201);
    expect(res.body.id).toBe('t-1');
  });

  it('POST /api/turbines — 409 on duplicate name', async () => {
    prismaMock.turbine.findFirst.mockResolvedValue({ id: 't-1', name: 'WT-01' });
    await request(app.getHttpServer())
      .post('/api/turbines')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'WT-01' })
      .expect(409);
  });

  it('GET /api/turbines/:id — 404 for unknown id', async () => {
    prismaMock.turbine.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/api/turbines/nonexistent')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});

// ── Inspections ───────────────────────────────────────────────────────────────

describe('Inspections — create + overlap rejection', () => {
  const dto = { turbineId: 't-1', date: '2024-06-01', dataSource: 'DRONE' };

  it('creates inspection when no overlap', async () => {
    prismaMock.turbine.findUnique.mockResolvedValue({ id: 't-1', name: 'WT-01' });
    prismaMock.inspection.findFirst.mockResolvedValue(null);
    prismaMock.inspection.create.mockResolvedValue({
      id: 'ins-1', turbineId: 't-1', dataSource: DataSource.DRONE,
      date: new Date('2024-06-01'), turbine: {},
    });
    const res = await request(app.getHttpServer())
      .post('/api/inspections')
      .set('Authorization', `Bearer ${token}`)
      .send(dto)
      .expect(201);
    expect(res.body.id).toBe('ins-1');
  });

  it('rejects duplicate inspection with 409', async () => {
    prismaMock.turbine.findUnique.mockResolvedValue({ id: 't-1', name: 'WT-01' });
    prismaMock.inspection.findFirst.mockResolvedValue({ id: 'existing' });
    await request(app.getHttpServer())
      .post('/api/inspections')
      .set('Authorization', `Bearer ${token}`)
      .send(dto)
      .expect(409);
  });

  it('rejects unknown turbineId with 404', async () => {
    prismaMock.turbine.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/inspections')
      .set('Authorization', `Bearer ${token}`)
      .send(dto)
      .expect(404);
  });
});

// ── Findings ──────────────────────────────────────────────────────────────────

describe('Findings — create + severity rule enforcement', () => {
  it('creates finding when BLADE_DAMAGE+crack has severity >= 4', async () => {
    prismaMock.inspection.findUnique.mockResolvedValue({ id: 'ins-1' });
    prismaMock.finding.create.mockResolvedValue({ id: 'f-1', severity: 4 });
    const res = await request(app.getHttpServer())
      .post('/api/inspections/ins-1/findings')
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'BLADE_DAMAGE', severity: 4, estimatedCost: 1000, notes: 'crack detected' })
      .expect(201);
    expect(res.body.id).toBe('f-1');
  });

  it('rejects BLADE_DAMAGE+crack with severity < 4 with 400', async () => {
    prismaMock.inspection.findUnique.mockResolvedValue({ id: 'ins-1' });
    await request(app.getHttpServer())
      .post('/api/inspections/ins-1/findings')
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'BLADE_DAMAGE', severity: 2, estimatedCost: 500, notes: 'crack in blade' })
      .expect(400);
  });
});

// ── Repair Plans ──────────────────────────────────────────────────────────────

describe('Repair Plans — generate', () => {
  it('generates repair plan and returns priority + totalEstimatedCost', async () => {
    prismaMock.inspection.findUnique.mockResolvedValue({
      id: 'ins-1',
      findings: [
        { category: FindingCategory.EROSION,    notes: null, severity: 5, estimatedCost: 3000 },
        { category: FindingCategory.LIGHTNING,  notes: null, severity: 2, estimatedCost: 700 },
      ],
    });
    prismaMock.repairPlan.upsert.mockResolvedValue({
      id: 'plan-1', inspectionId: 'ins-1',
      priority: Priority.HIGH, totalEstimatedCost: 3700, snapshotJson: [],
    });
    const res = await request(app.getHttpServer())
      .post('/api/repair-plans/ins-1/generate')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(res.body.priority).toBe('HIGH');
    expect(res.body.totalEstimatedCost).toBe(3700);
  });

  it('returns 404 when inspection does not exist', async () => {
    prismaMock.inspection.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/repair-plans/bad-id/generate')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});
