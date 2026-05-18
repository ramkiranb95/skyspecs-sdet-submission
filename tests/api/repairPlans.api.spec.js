// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { CATEGORY, PRIORITY } = require('../../utils/constants.js');
const { RepairPlanSchema }   = require('../../test-data/schemas.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

// ---------------------------------------------------------------------------
// Setup helpers
// ---------------------------------------------------------------------------

/**
 * @param {APIRequestContext} adminRequest
 * @returns {Promise<string>}
 */
async function setupTurbine(adminRequest) {
  const res = await adminRequest.post('/api/turbines', {
    data: {
      name:         `WT-RP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      manufacturer: 'Vestas',
      mwRating:     3.5,
      lat:          55.6761,
      lng:          12.5683,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {APIRequestContext} adminRequest
 * @param {string} turbineId
 * @param {number} [dateOffset]
 * @returns {Promise<string>}
 */
async function setupInspection(adminRequest, turbineId, dateOffset) {
  const d = new Date();
  d.setDate(d.getDate() - (dateOffset ?? Math.floor(Math.random() * 300) + 1));
  const res = await adminRequest.post('/api/inspections', {
    data: {
      turbineId,
      date:          d.toISOString().split('T')[0],
      inspectorName: 'Test Inspector',
      dataSource:    'DRONE',
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {APIRequestContext} adminRequest
 * @param {string} inspectionId
 * @param {number} severity
 * @returns {Promise<string>}
 */
async function setupFinding(adminRequest, inspectionId, severity) {
  const res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
    data: { category: CATEGORY.EROSION, severity, estimatedCost: 1000, notes: 'test finding' },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// ---------------------------------------------------------------------------

test.describe('Repair Plans - API', () => {
  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ adminRequest }) => {
    findingIds   = [];
    turbineId    = await setupTurbine(adminRequest);
    inspectionId = await setupInspection(adminRequest, turbineId);
  });

  test.afterEach(async ({ adminRequest }) => {
    // Cleanup order: findings → inspection → turbine (FK constraint)
    for (const id of findingIds) {
      await adminRequest.delete(`/api/findings/${id}`);
    }
    if (inspectionId) await adminRequest.delete(`/api/inspections/${inspectionId}`);
    await adminRequest.delete(`/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-021
  // -------------------------------------------------------------------------

  test('TC-021 Repair plan generate — priority calculation and cost aggregation correct @smoke @regression', async ({ adminRequest }) => {
    // severity 2 + severity 5 → maxSeverity=5 → HIGH; cost=1000+1000=2000
    const f1 = await setupFinding(adminRequest, inspectionId, 2);
    findingIds.push(f1);
    const f2 = await setupFinding(adminRequest, inspectionId, 5);
    findingIds.push(f2);

    const res = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(res.status()).toBe(201);
    const plan = await res.json();
    RepairPlanSchema.parse(plan);

    expect(plan.priority).toBe(PRIORITY.HIGH);
    expect(plan.totalEstimatedCost).toBe(2000);
    expect(Array.isArray(plan.snapshotJson)).toBe(true);
    expect(plan.snapshotJson).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // TC-022
  // -------------------------------------------------------------------------

  test('TC-022 Repair plan regenerate — updates existing plan; no duplicate; timestamp updated @regression', async ({ adminRequest }) => {
    const f1 = await setupFinding(adminRequest, inspectionId, 2);
    findingIds.push(f1);

    const res1 = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(res1.status()).toBe(201);
    const plan1 = await res1.json();

    const f2 = await setupFinding(adminRequest, inspectionId, 4);
    findingIds.push(f2);

    const res2 = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(res2.status()).toBe(201);
    const plan2 = await res2.json();

    // Upsert: same record id, updated snapshot
    expect(plan2.id).toBe(plan1.id);
    expect(plan2.totalEstimatedCost).toBe(2000);
    expect(plan2.snapshotJson).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // TC-023
  // -------------------------------------------------------------------------

  test('TC-023 Repair plan snapshot — does not change when finding is updated after generation @regression', async ({ adminRequest }) => {
    const f1 = await setupFinding(adminRequest, inspectionId, 3);
    findingIds.push(f1);

    const genRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(201);
    const originalSnapshot = JSON.stringify((await genRes.json()).snapshotJson);

    await adminRequest.put(`/api/findings/${f1}`, {
      data: { notes: 'post-snapshot edit', estimatedCost: 9999 },
    });

    const getRes = await adminRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(getRes.status()).toBe(200);
    expect(JSON.stringify((await getRes.json()).snapshotJson)).toBe(originalSnapshot);
  });

  // -------------------------------------------------------------------------
  // TC-024
  // -------------------------------------------------------------------------

  test('TC-024 Repair plan — non-existent inspectionId returns 404 @regression', async ({ adminRequest }) => {
    const res = await adminRequest.post('/api/repair-plans/nonexistent-id/generate');
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body.statusCode).toBe(404);
    expect(body.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-025
  // -------------------------------------------------------------------------

  test('TC-025 RBAC — viewer read-only; 403 on all write operations @smoke @regression', async ({ adminRequest, viewerRequest }) => {
    // Setup: seed a finding and generate plan as admin first so viewer can read it
    const fid = await setupFinding(adminRequest, inspectionId, 3);
    findingIds.push(fid);
    const adminGenRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(adminGenRes.status()).toBe(201);

    // Viewer GET plan — 200
    const getRes = await viewerRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(getRes.status()).toBe(200);
    RepairPlanSchema.parse(await getRes.json());

    // Viewer GET all plans — 200
    const listRes = await viewerRequest.get('/api/repair-plans');
    expect(listRes.status()).toBe(200);
    expect(Array.isArray(await listRes.json())).toBe(true);

    // Viewer generate — 403
    const genRes = await viewerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(403);
    expect((await genRes.json()).statusCode).toBe(403);
    expect((await genRes.json()).message).toBeTruthy();

    // Viewer POST turbine — 403
    const turbRes = await viewerRequest.post('/api/turbines', {
      data: { name: 'VIEWER-TURBINE', manufacturer: 'Vestas', mwRating: 2, lat: 55, lng: 12 },
    });
    expect(turbRes.status()).toBe(403);

    // Viewer POST inspection — 403
    const insRes = await viewerRequest.post('/api/inspections', {
      data: { turbineId, date: '2025-01-01', inspectorName: 'v', dataSource: 'DRONE' },
    });
    expect(insRes.status()).toBe(403);
  });

  // -------------------------------------------------------------------------
  // TC-026
  // -------------------------------------------------------------------------

  test('TC-026 RBAC — engineer can create and update but cannot delete @smoke @regression', async ({ engineerRequest, adminRequest }) => {
    const tRes = await engineerRequest.post('/api/turbines', {
      data: { name: `WT-ENG-${Date.now()}`, manufacturer: 'Siemens', mwRating: 2.0, lat: 56, lng: 13 },
    });
    expect(tRes.status()).toBe(201);
    const engTurbineId = (await tRes.json()).id;

    // Engineer generate plan — 201
    const fid = await setupFinding(adminRequest, inspectionId, 3);
    findingIds.push(fid);
    const genRes = await engineerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(201);
    const plan1 = await genRes.json();

    // Engineer GET plan — 200
    const getRes = await engineerRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(getRes.status()).toBe(200);
    RepairPlanSchema.parse(await getRes.json());

    // Engineer regenerate (add another finding, re-generate) — 201 upsert same id
    const fid2 = await setupFinding(adminRequest, inspectionId, 4);
    findingIds.push(fid2);
    const regenRes = await engineerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(regenRes.status()).toBe(201);
    const plan2 = await regenRes.json();
    expect(plan2.id).toBe(plan1.id);
    expect(plan2.snapshotJson).toHaveLength(2);

    // Engineer cannot delete turbine — 403
    const delRes = await engineerRequest.delete(`/api/turbines/${engTurbineId}`);
    expect(delRes.status()).toBe(403);
    expect((await delRes.json()).statusCode).toBe(403);
    expect((await delRes.json()).message).toBeTruthy();

    await adminRequest.delete(`/api/turbines/${engTurbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-027
  // -------------------------------------------------------------------------

  test('TC-027 RBAC — admin has full access including all deletes @smoke @regression', async ({ adminRequest }) => {
    const fid = await setupFinding(adminRequest, inspectionId, 2);
    findingIds.push(fid);

    const genRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(201);

    const readRes = await adminRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(readRes.status()).toBe(200);
    RepairPlanSchema.parse(await readRes.json());

    const delFindRes = await adminRequest.delete(`/api/findings/${fid}`);
    expect(delFindRes.status()).toBe(200);
    findingIds.pop();
  });

  // -------------------------------------------------------------------------
  // TC-025-RP-GET / TC-026-RP-GET RBAC — viewer and engineer can read plans; viewer cannot generate
  // -------------------------------------------------------------------------

  test('TC-025-RP-GET RBAC viewer — GET plan allowed; generate blocked with 403 @sanity @regression', async ({ adminRequest, viewerRequest }) => {
    // Setup: admin generates a plan
    const fid = await setupFinding(adminRequest, inspectionId, 3);
    findingIds.push(fid);
    const genRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(201);

    // Viewer GET plan — 200
    const getRes = await viewerRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(getRes.status()).toBe(200);
    RepairPlanSchema.parse(await getRes.json());

    // Viewer GET all plans — 200
    const listRes = await viewerRequest.get('/api/repair-plans');
    expect(listRes.status()).toBe(200);
    expect(Array.isArray(await listRes.json())).toBe(true);

    // Viewer POST generate — 403 + error body
    const genResViewer = await viewerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genResViewer.status()).toBe(403);
    const genBody = await genResViewer.json();
    expect(genBody.statusCode).toBe(403);
    expect(genBody.message).toBeTruthy();
  });

  test('TC-026-RP-GET RBAC engineer — GET plan allowed; generate allowed; no delete endpoint to test @sanity @regression', async ({ adminRequest, engineerRequest }) => {
    const fid = await setupFinding(adminRequest, inspectionId, 2);
    findingIds.push(fid);

    // Engineer generate plan — 201
    const genRes = await engineerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(genRes.status()).toBe(201);

    // Engineer GET plan — 200
    const getRes = await engineerRequest.get(`/api/repair-plans/${inspectionId}`);
    expect(getRes.status()).toBe(200);
    RepairPlanSchema.parse(await getRes.json());

    // Engineer regenerate (upsert) — 201 with same id
    const f2 = await setupFinding(adminRequest, inspectionId, 4);
    findingIds.push(f2);
    const regenRes = await engineerRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(regenRes.status()).toBe(201);
    const regen = await regenRes.json();
    expect(regen.id).toBe((await genRes.json()).id); // upsert — same record updated
    expect(regen.snapshotJson).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // TC-104
  // -------------------------------------------------------------------------

  test('TC-104 Repair plan generate on inspection with zero findings — priority LOW and cost zero @regression', async ({ adminRequest }) => {
    const res = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(res.status()).toBe(201);
    const plan = await res.json();
    RepairPlanSchema.parse(plan);
    expect(plan.priority).toBe(PRIORITY.LOW);
    expect(plan.totalEstimatedCost).toBe(0);
    expect(plan.snapshotJson).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // TC-108
  // -------------------------------------------------------------------------

  test('TC-108 Repair plan mixed-category findings — priority from max severity; cost from all findings @regression', async ({ adminRequest }) => {
    const f1 = await setupFinding(adminRequest, inspectionId, 1);
    findingIds.push(f1);

    const r2 = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.LIGHTNING, severity: 3, estimatedCost: 1000, notes: 'lightning strike' },
    });
    expect(r2.status()).toBe(201);
    findingIds.push((await r2.json()).id);

    const r3 = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 4, estimatedCost: 1000, notes: 'surface damage only' },
    });
    expect(r3.status()).toBe(201);
    findingIds.push((await r3.json()).id);

    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(planRes.status()).toBe(201);
    const plan = await planRes.json();

    // maxSeverity=4 → MEDIUM; totalCost=3000
    expect(plan.priority).toBe(PRIORITY.MEDIUM);
    expect(plan.totalEstimatedCost).toBe(3000);
    expect(plan.snapshotJson).toHaveLength(3);
  });

  // -------------------------------------------------------------------------
  // TC-111
  // -------------------------------------------------------------------------

  test('TC-111 Repair plan priority exact boundary values — severity 2 LOW; 3 MEDIUM; 4 MEDIUM; 5 HIGH @regression', async ({ adminRequest }) => {
    const boundaries = [
      { severity: 2, expectedPriority: PRIORITY.LOW },
      { severity: 3, expectedPriority: PRIORITY.MEDIUM },
      { severity: 4, expectedPriority: PRIORITY.MEDIUM },
      { severity: 5, expectedPriority: PRIORITY.HIGH },
    ];

    // Use a large base offset (400+) so iterations don't collide with beforeEach inspection
    // which uses a random offset of 1–300 days from today
    for (const [index, { severity, expectedPriority }] of boundaries.entries()) {
      const iid = await setupInspection(adminRequest, turbineId, 400 + index);
      const fid = await setupFinding(adminRequest, iid, severity);

      const planRes = await adminRequest.post(`/api/repair-plans/${iid}/generate`);
      expect(planRes.status(), `severity ${severity} plan → 201`).toBe(201);
      const plan = await planRes.json();
      expect(plan.priority, `severity ${severity} → ${expectedPriority}`).toBe(expectedPriority);

      await adminRequest.delete(`/api/findings/${fid}`);
      await adminRequest.delete(`/api/inspections/${iid}`);
    }
  });

  // -------------------------------------------------------------------------
  // TC-115 Repair plan regeneration lifecycle — 3-step chain:
  // add 1 finding → generate; add 2 more → regenerate; delete all → regenerate to zero
  // -------------------------------------------------------------------------

  test('TC-115 Repair plan regeneration lifecycle — priority escalates on add; resets to LOW on all findings deleted @smoke @regression', async ({ adminRequest }) => {
    // ── Step 1: single EROSION severity 2 ─────────────────────────────────
    const f1 = await setupFinding(adminRequest, inspectionId, 2);
    findingIds.push(f1);

    const gen1Res = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect.soft(gen1Res.status()).toBe(200);
    const plan1 = await gen1Res.json();
    RepairPlanSchema.parse(plan1);

    expect(plan1.priority).toBe(PRIORITY.LOW);
    expect(plan1.totalEstimatedCost).toBe(1000);
    expect(plan1.snapshotJson).toHaveLength(1);

    // ── Step 2: add severity 3 + severity 5 → regenerate ──────────────────
    const f2 = await setupFinding(adminRequest, inspectionId, 3);
    findingIds.push(f2);
    const f3 = await setupFinding(adminRequest, inspectionId, 5);
    findingIds.push(f3);

    const gen2Res = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect.soft(gen2Res.status()).toBe(200);
    const plan2 = await gen2Res.json();

    expect(plan2.id).toBe(plan1.id);                    // upsert — same plan record updated
    expect(plan2.priority).toBe(PRIORITY.HIGH);          // maxSeverity=5 → HIGH
    expect(plan2.totalEstimatedCost).toBe(3000);         // 3 findings × $1000 each
    expect(plan2.snapshotJson).toHaveLength(3);

    // ── Step 3: delete all findings → regenerate → plan resets to zero ────
    for (const fid of [...findingIds]) {
      await adminRequest.delete(`/api/findings/${fid}`);
    }
    findingIds.length = 0;

    const gen3Res = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect.soft(gen3Res.status()).toBe(200);
    const plan3 = await gen3Res.json();

    expect(plan3.id).toBe(plan1.id);                    // still same plan record
    expect(plan3.priority).toBe(PRIORITY.LOW);
    expect(plan3.totalEstimatedCost).toBe(0);
    expect(plan3.snapshotJson).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // TC-112
  // -------------------------------------------------------------------------

  test('TC-112 Delete inspection that has a repair plan — cascade gap or 500 (schema has no onDelete on RepairPlan) @regression', async ({ adminRequest }) => {
    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(planRes.status()).toBe(201);

    // Known gap: RepairPlan has no onDelete cascade → FK violation → 500
    const delRes = await adminRequest.delete(`/api/inspections/${inspectionId}`);
    const status = delRes.status();
    // No onDelete cascade on RepairPlan → FK violation → 500 (expected 200 with cascade)
    expect.soft(status).toBe(200);

    if (status === 200) {
      inspectionId = ''; // already deleted; afterEach guard handles this
    }
  });

  // -------------------------------------------------------------------------
  // TC-117 Admin journey WITH plan — generate + regenerate validated; cross-role read;
  //         findings deleted before teardown; inspection orphan expected (known cascade bug)
  // -------------------------------------------------------------------------

  test('TC-117 Admin journey with plan — create turbine/inspection/finding; generate; regenerate; cross-role read; known orphan on teardown @smoke @regression', async ({ adminRequest, engineerRequest, viewerRequest }) => {
    /** @type {string} */ let tId;
    /** @type {string} */ let iId;
    /** @type {string} */ let fId;
    /** @type {string} */ let f2Id;
    /** @type {any} */    let plan1;

    await test.step('Setup — create turbine, inspection, finding', async () => {
      const tRes = await adminRequest.post('/api/turbines', {
        data: { name: `WT-ADM-PLAN-${Date.now()}`, manufacturer: 'Vestas', mwRating: 3.5, lat: 55.6, lng: 12.5 },
      });
      expect(tRes.status()).toBe(201);
      tId = (await tRes.json()).id;

      const d = new Date(); d.setDate(d.getDate() - 20);
      const iRes = await adminRequest.post('/api/inspections', {
        data: { turbineId: tId, date: d.toISOString().split('T')[0], inspectorName: 'Admin Inspector', dataSource: 'DRONE' },
      });
      expect(iRes.status()).toBe(201);
      iId = (await iRes.json()).id;

      const fRes = await adminRequest.post(`/api/inspections/${iId}/findings`, {
        data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 1500, notes: 'admin plan finding 1' },
      });
      expect(fRes.status()).toBe(201);
      fId = (await fRes.json()).id;
    });

    await test.step('Generate plan — severity 3 → MEDIUM priority', async () => {
      const gen1Res = await adminRequest.post(`/api/repair-plans/${iId}/generate`);
      expect.soft(gen1Res.status()).toBe(201);
      plan1 = await gen1Res.json();
      expect(plan1.priority).toBe(PRIORITY.MEDIUM);
      expect(plan1.totalEstimatedCost).toBe(1500);
      expect(plan1.snapshotJson).toHaveLength(1);
    });

    await test.step('Add severity-5 finding and regenerate — priority escalates to HIGH', async () => {
      const f2Res = await adminRequest.post(`/api/inspections/${iId}/findings`, {
        data: { category: CATEGORY.EROSION, severity: 5, estimatedCost: 2000, notes: 'admin plan finding 2' },
      });
      expect(f2Res.status()).toBe(201);
      f2Id = (await f2Res.json()).id;

      const gen2Res = await adminRequest.post(`/api/repair-plans/${iId}/generate`);
      expect.soft(gen2Res.status()).toBe(201);
      const plan2 = await gen2Res.json();
      expect(plan2.id).toBe(plan1.id);
      expect(plan2.priority).toBe(PRIORITY.HIGH);
      expect(plan2.totalEstimatedCost).toBe(3500);
      expect(plan2.snapshotJson).toHaveLength(2);
    });

    await test.step('Cross-role reads — engineer and viewer can read all resources', async () => {
      expect((await engineerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
      expect((await engineerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
      expect((await engineerRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);
      expect((await engineerRequest.get(`/api/repair-plans/${iId}`)).status()).toBe(200);

      expect((await viewerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/repair-plans/${iId}`)).status()).toBe(200);
    });

    await test.step('Teardown — delete findings; inspection delete expected to soft-fail (orphan bug)', async () => {
      await adminRequest.delete(`/api/findings/${f2Id}`);
      await adminRequest.delete(`/api/findings/${fId}`);
      const delInsRes = await adminRequest.delete(`/api/inspections/${iId}`);
      expect.soft(delInsRes.status()).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // TC-118 Admin journey WITHOUT plan — full cross-role read; complete clean teardown
  // -------------------------------------------------------------------------

  test('TC-118 Admin journey without plan — create turbine/inspection/finding; cross-role read; clean teardown @smoke @regression', async ({ adminRequest, engineerRequest, viewerRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-ADM-CLEAN-${Date.now()}`, manufacturer: 'Vestas', mwRating: 3.5, lat: 55.6, lng: 12.5 },
    });
    expect(tRes.status()).toBe(201);
    const tId = (await tRes.json()).id;

    const d = new Date(); d.setDate(d.getDate() - 25);
    const iRes = await adminRequest.post('/api/inspections', {
      data: { turbineId: tId, date: d.toISOString().split('T')[0], inspectorName: 'Admin Inspector', dataSource: 'DRONE' },
    });
    expect(iRes.status()).toBe(201);
    const iId = (await iRes.json()).id;

    const fRes = await adminRequest.post(`/api/inspections/${iId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 1500, notes: 'admin clean finding' },
    });
    expect(fRes.status()).toBe(201);
    const fId = (await fRes.json()).id;

    // Engineer reads turbine, inspection, findings — all 200; no plan
    expect((await engineerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
    expect((await engineerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
    const engFindings = await engineerRequest.get(`/api/inspections/${iId}/findings`);
    expect(engFindings.status()).toBe(200);
    expect((await engFindings.json()).find(/** @param {any} f */ f => f.id === fId)).toBeTruthy();

    // Viewer reads turbine, inspection, findings — all 200
    expect((await viewerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
    expect((await viewerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
    expect((await viewerRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);

    // Full clean teardown — no plan blocking deletion
    await adminRequest.delete(`/api/findings/${fId}`);
    const delInsRes = await adminRequest.delete(`/api/inspections/${iId}`);
    expect(delInsRes.status()).toBe(200);
    const delTRes = await adminRequest.delete(`/api/turbines/${tId}`);
    expect(delTRes.status()).toBe(200);
  });

  // -------------------------------------------------------------------------
  // TC-119 Engineer journey WITH plan — generate + regenerate validated; cross-role read;
  //         findings deleted before teardown; inspection orphan expected
  // -------------------------------------------------------------------------

  test('TC-119 Engineer journey with plan — create turbine/inspection/finding; generate; regenerate; cross-role read; known orphan on teardown @smoke @regression', async ({ adminRequest, engineerRequest, viewerRequest }) => {
    /** @type {string} */ let tId;
    /** @type {string} */ let iId;
    /** @type {string} */ let fId;
    /** @type {string} */ let f2Id;
    /** @type {any} */    let plan1;

    await test.step('Setup — create turbine, inspection, finding as engineer', async () => {
      const tRes = await engineerRequest.post('/api/turbines', {
        data: { name: `WT-ENG-PLAN-${Date.now()}`, manufacturer: 'Siemens', mwRating: 2.5, lat: 56.1, lng: 13.2 },
      });
      expect(tRes.status()).toBe(201);
      tId = (await tRes.json()).id;

      const d = new Date(); d.setDate(d.getDate() - 15);
      const iRes = await engineerRequest.post('/api/inspections', {
        data: { turbineId: tId, date: d.toISOString().split('T')[0], inspectorName: 'Eng Inspector', dataSource: 'MANUAL' },
      });
      expect(iRes.status()).toBe(201);
      iId = (await iRes.json()).id;

      const fRes = await engineerRequest.post(`/api/inspections/${iId}/findings`, {
        data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 800, notes: 'eng plan finding 1' },
      });
      expect(fRes.status()).toBe(201);
      fId = (await fRes.json()).id;
    });

    await test.step('Engineer generates plan — severity 2 → LOW priority', async () => {
      const gen1Res = await engineerRequest.post(`/api/repair-plans/${iId}/generate`);
      expect.soft(gen1Res.status()).toBe(201);
      plan1 = await gen1Res.json();
      expect(plan1.priority).toBe(PRIORITY.LOW);
      expect(plan1.totalEstimatedCost).toBe(800);
      expect(plan1.snapshotJson).toHaveLength(1);
    });

    await test.step('Add severity-4 finding and regenerate — priority escalates to MEDIUM', async () => {
      const f2Res = await engineerRequest.post(`/api/inspections/${iId}/findings`, {
        data: { category: CATEGORY.EROSION, severity: 4, estimatedCost: 1200, notes: 'eng plan finding 2' },
      });
      expect(f2Res.status()).toBe(201);
      f2Id = (await f2Res.json()).id;

      const gen2Res = await engineerRequest.post(`/api/repair-plans/${iId}/generate`);
      expect.soft(gen2Res.status()).toBe(201);
      const plan2 = await gen2Res.json();
      expect(plan2.id).toBe(plan1.id);
      expect(plan2.priority).toBe(PRIORITY.MEDIUM);
      expect(plan2.totalEstimatedCost).toBe(2000);
      expect(plan2.snapshotJson).toHaveLength(2);
    });

    await test.step('Cross-role reads — admin and viewer can read all resources', async () => {
      expect((await adminRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
      expect((await adminRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
      expect((await adminRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);
      expect((await adminRequest.get(`/api/repair-plans/${iId}`)).status()).toBe(200);

      expect((await viewerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);
      expect((await viewerRequest.get(`/api/repair-plans/${iId}`)).status()).toBe(200);
    });

    await test.step('Teardown — delete findings; inspection delete expected to soft-fail (orphan bug)', async () => {
      await adminRequest.delete(`/api/findings/${f2Id}`);
      await adminRequest.delete(`/api/findings/${fId}`);
      const delInsRes = await adminRequest.delete(`/api/inspections/${iId}`);
      expect.soft(delInsRes.status()).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // TC-120 Engineer journey WITHOUT plan — full cross-role read; complete clean teardown
  // -------------------------------------------------------------------------

  test('TC-120 Engineer journey without plan — create turbine/inspection/finding; cross-role read; clean teardown @smoke @regression', async ({ adminRequest, engineerRequest, viewerRequest }) => {
    const tRes = await engineerRequest.post('/api/turbines', {
      data: { name: `WT-ENG-CLEAN-${Date.now()}`, manufacturer: 'Siemens', mwRating: 2.5, lat: 56.1, lng: 13.2 },
    });
    expect(tRes.status()).toBe(201);
    const tId = (await tRes.json()).id;

    const d = new Date(); d.setDate(d.getDate() - 30);
    const iRes = await engineerRequest.post('/api/inspections', {
      data: { turbineId: tId, date: d.toISOString().split('T')[0], inspectorName: 'Eng Inspector', dataSource: 'MANUAL' },
    });
    expect(iRes.status()).toBe(201);
    const iId = (await iRes.json()).id;

    const fRes = await engineerRequest.post(`/api/inspections/${iId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 800, notes: 'eng clean finding' },
    });
    expect(fRes.status()).toBe(201);
    const fId = (await fRes.json()).id;

    // Admin reads turbine, inspection, findings — all 200
    expect((await adminRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
    expect((await adminRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
    const admFindings = await adminRequest.get(`/api/inspections/${iId}/findings`);
    expect(admFindings.status()).toBe(200);
    expect((await admFindings.json()).find(/** @param {any} f */ f => f.id === fId)).toBeTruthy();

    // Viewer reads turbine, inspection, findings — all 200
    expect((await viewerRequest.get(`/api/turbines/${tId}`)).status()).toBe(200);
    expect((await viewerRequest.get(`/api/inspections/${iId}`)).status()).toBe(200);
    expect((await viewerRequest.get(`/api/inspections/${iId}/findings`)).status()).toBe(200);

    // Full clean teardown — no plan blocking deletion
    await adminRequest.delete(`/api/findings/${fId}`);
    const delInsRes = await adminRequest.delete(`/api/inspections/${iId}`);
    expect(delInsRes.status()).toBe(200);
    const delTRes = await adminRequest.delete(`/api/turbines/${tId}`);
    expect(delTRes.status()).toBe(200);
  });

});
