// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { API_URL }      = require('../../utils/constants.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

const SLA_FAST   = 300;   // all endpoints — modern <300ms standard (ms)
const SLA_AUTH   = 300;   // auth login (ms)
const SLA_HEALTH = 100;   // healthz — in-process, no DB (ms)
const SLA_PLAN   = 300;   // repair plan generation (ms)

test.describe('Performance - API', () => {
  /** @type {string[]} */
  let turbineIds;
  /** @type {string[]} */
  let inspectionIds;
  /** @type {string[]} */
  let findingIds;

  test.beforeEach(() => {
    turbineIds    = [];
    inspectionIds = [];
    findingIds    = [];
  });

  test.afterEach(async ({ adminRequest }) => {
    for (const id of findingIds)    await adminRequest.delete(`/api/findings/${id}`);
    for (const id of inspectionIds) await adminRequest.delete(`/api/inspections/${id}`);
    for (const id of turbineIds)    await adminRequest.delete(`/api/turbines/${id}`);
  });

  // -------------------------------------------------------------------------
  // TC-034 Core API endpoints respond within SLAs
  // -------------------------------------------------------------------------

  test('TC-034 Core API endpoints respond within response time SLAs @sanity @regression', async ({ adminRequest }) => {
    const start1 = Date.now();
    const res1 = await adminRequest.get('/api/turbines');
    const elapsed1 = Date.now() - start1;
    expect(res1.status()).toBe(200);
    expect(elapsed1, `GET /api/turbines took ${elapsed1}ms — expected < ${SLA_FAST}ms`).toBeLessThan(SLA_FAST);

    const start2 = Date.now();
    const res2 = await adminRequest.get('/api/inspections');
    const elapsed2 = Date.now() - start2;
    expect(res2.status()).toBe(200);
    expect(elapsed2, `GET /api/inspections took ${elapsed2}ms — expected < ${SLA_FAST}ms`).toBeLessThan(SLA_FAST);

    const start3 = Date.now();
    const res3 = await adminRequest.get('/api/repair-plans');
    const elapsed3 = Date.now() - start3;
    expect(res3.status()).toBe(200);
    expect(elapsed3, `GET /api/repair-plans took ${elapsed3}ms — expected < ${SLA_FAST}ms`).toBeLessThan(SLA_FAST);

    const start4 = Date.now();
    const res4 = await adminRequest.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'admin123' },
    });
    const elapsed4 = Date.now() - start4;
    expect.soft(res4.status()).toBe(201);
    expect(elapsed4, `POST /api/auth/login took ${elapsed4}ms — expected < ${SLA_AUTH}ms`).toBeLessThan(SLA_AUTH);

    const start5 = Date.now();
    const res5 = await adminRequest.get(`${API_URL}/api/healthz`);
    const elapsed5 = Date.now() - start5;
    expect(res5.status()).toBe(200);
    expect(elapsed5, `GET /api/healthz took ${elapsed5}ms — expected < ${SLA_HEALTH}ms`).toBeLessThan(SLA_HEALTH);
  });

  // -------------------------------------------------------------------------
  // TC-035 Repair plan generation responds within 2000ms
  // -------------------------------------------------------------------------

  test('TC-035 Repair plan generation responds within 2000ms @regression', async ({ adminRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-PERF-${Date.now()}`, manufacturer: 'Vestas', mwRating: 3.5, lat: 55, lng: 12 },
    });
    expect(tRes.status()).toBe(201);
    turbineIds.push((await tRes.json()).id);

    const d = new Date();
    d.setDate(d.getDate() - 60);
    const iRes = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIds[0], date: d.toISOString().split('T')[0], inspectorName: 'Perf Test', dataSource: 'DRONE' },
    });
    expect(iRes.status()).toBe(201);
    inspectionIds.push((await iRes.json()).id);

    const fRes = await adminRequest.post(`/api/inspections/${inspectionIds[0]}/findings`, {
      data: { category: 'EROSION', severity: 3, estimatedCost: 1500, notes: 'perf probe' },
    });
    expect(fRes.status()).toBe(201);
    findingIds.push((await fRes.json()).id);

    const start = Date.now();
    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionIds[0]}/generate`);
    const elapsed = Date.now() - start;

    expect(planRes.status()).toBe(201);
    const planBody = await planRes.json();
    expect(planBody.id).toBeTruthy();
    expect(planBody.priority).toMatch(/^(HIGH|MEDIUM|LOW)$/);
    expect(elapsed, `Plan generation took ${elapsed}ms — expected < ${SLA_PLAN}ms`).toBeLessThan(SLA_PLAN);
  });

  // -------------------------------------------------------------------------
  // TC-036 10 concurrent GET /api/turbines — all succeed with no 500s
  // -------------------------------------------------------------------------

  test('TC-036 10 concurrent GET /api/turbines — all succeed with no 500s @regression', async ({ adminRequest }) => {
    const requests = Array.from({ length: 10 }, () => adminRequest.get('/api/turbines'));
    const responses = await Promise.all(requests);

    for (const [i, res] of responses.entries()) {
      expect(res.status(), `request ${i + 1} of 10 concurrent GETs`).toBe(200);
      expect(Array.isArray(await res.json()), `request ${i + 1} body is array`).toBe(true);
    }
  });

  // -------------------------------------------------------------------------
  // TC-037 5 concurrent POST inspection with same turbineId+date — exactly 1 succeeds
  // -------------------------------------------------------------------------

  test('TC-037 5 concurrent POST inspection with same turbineId+date — exactly one succeeds @regression', async ({ adminRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-CONC-${Date.now()}`, manufacturer: 'Vestas', mwRating: 2.0, lat: 55, lng: 12 },
    });
    expect(tRes.status()).toBe(201);
    turbineIds.push((await tRes.json()).id);

    const sharedDate = '2025-06-15';
    const requests = Array.from({ length: 5 }, () =>
      adminRequest.post('/api/inspections', {
        data: { turbineId: turbineIds[0], date: sharedDate, inspectorName: 'Concurrent Test', dataSource: 'DRONE' },
      }),
    );

    const responses = await Promise.all(requests);
    const statuses  = responses.map(r => r.status());
    const created   = statuses.filter(s => s === 201).length;
    const conflict  = statuses.filter(s => s === 409).length;

    // Race condition — findFirst+create not atomic; @@unique missing
    // Exactly 1 should succeed; rest should be 409
    expect(created,  'exactly one concurrent POST should succeed').toBe(1);
    expect(conflict, 'remaining 4 should be 409').toBe(4);

    // Assert conflict responses have proper error bodies
    for (const res of responses) {
      if (res.status() === 409) {
        const body = await res.json();
        expect(body.statusCode).toBe(409);
        expect(body.message).toBeTruthy();
      }
      if (res.status() === 201) {
        inspectionIds.push((await res.json()).id);
      }
    }
  });
});
