// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { CATEGORY }      = require('../../utils/constants.js');
const { FindingSchema } = require('../../test-data/schemas.js');
const { validTurbine }  = require('../../test-data/turbines.data.js');
const { validInspection } = require('../../test-data/inspections.data.js');
const { bladeDamageRejectedCases, bladeDamageAcceptedCases, otherCategoryWithCrack } = require('../../test-data/findings.data.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

// ---------------------------------------------------------------------------
// Setup helpers — thin wrappers; payloads come from test-data/
// ---------------------------------------------------------------------------

/**
 * @param {APIRequestContext} adminRequest
 * @returns {Promise<string>}
 */
async function setupTurbine(adminRequest) {
  const res = await adminRequest.post('/api/turbines', {
    data: { ...validTurbine(), name: `WT-Fnd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {APIRequestContext} adminRequest
 * @param {string} turbineId
 * @param {number} dateOffsetDays
 * @returns {Promise<string>}
 */
async function setupInspection(adminRequest, turbineId, dateOffsetDays = 0) {
  const res = await adminRequest.post('/api/inspections', {
    data: validInspection(turbineId, dateOffsetDays),
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// ---------------------------------------------------------------------------

test.describe('Findings - API', () => {
  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ adminRequest }) => {
    findingIds   = [];
    turbineId    = await setupTurbine(adminRequest);
    // Random date offset 1–365 days — avoids overlap conflicts on repeated runs
    inspectionId = await setupInspection(adminRequest, turbineId, Math.floor(Math.random() * 365) + 1);
  });

  test.afterEach(async ({ adminRequest }) => {
    // Cleanup order: findings → inspection → turbine (FK constraint)
    for (const id of findingIds) {
      await adminRequest.delete(`/api/findings/${id}`);
    }
    await adminRequest.delete(`/api/inspections/${inspectionId}`);
    await adminRequest.delete(`/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-016
  // -------------------------------------------------------------------------

  test('TC-016 Admin full finding CRUD — create read update delete across valid categories @smoke @regression', async ({ adminRequest }) => {
    // Step 1: create EROSION finding
    const createRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 500, notes: 'test' },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    FindingSchema.parse(created);
    expect(created.id).toBeTruthy();
    expect(created.category).toBe(CATEGORY.EROSION);
    findingIds.push(created.id);

    // Step 2: list — array contains new finding
    const listRes = await adminRequest.get(`/api/inspections/${inspectionId}/findings`);
    expect(listRes.status()).toBe(200);
    const list = await listRes.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.some(/** @param {any} f */ f => f.id === created.id)).toBe(true);

    // Step 3: inspection detail includes findings array
    const detailRes = await adminRequest.get(`/api/inspections/${inspectionId}`);
    expect(detailRes.status()).toBe(200);
    const detail = await detailRes.json();
    expect(detail.findings.some(/** @param {any} f */ f => f.id === created.id)).toBe(true);

    // Step 4: update notes and cost
    const putRes = await adminRequest.put(`/api/findings/${created.id}`, {
      data: { notes: 'updated notes', estimatedCost: 999 },
    });
    expect(putRes.status()).toBe(200);
    const updated = await putRes.json();
    expect(updated.notes).toBe('updated notes');
    expect(updated.estimatedCost).toBe(999);

    // Step 5: delete
    const delRes = await adminRequest.delete(`/api/findings/${created.id}`);
    expect(delRes.status()).toBe(200);
    findingIds.pop(); // removed manually — skip in afterEach

    // Step 6: confirm gone
    const goneRes = await adminRequest.get(`/api/findings/${created.id}`);
    expect(goneRes.status()).toBe(404);
    const goneBody = await goneRes.json();
    expect(goneBody.statusCode).toBe(404);
    expect(goneBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-017
  // -------------------------------------------------------------------------

  test('TC-017 Severity rule — BLADE_DAMAGE + crack keyword + severity 1-3 rejected; 4-5 accepted; exact error message verified @smoke @regression', async ({ adminRequest }) => {
    // Rejected cases — from findings.data.js bladeDamageRejectedCases (severity 1-3, various crack notes)
    for (const { label, severity, notes } of bladeDamageRejectedCases.filter(c => c.severity <= 3)) {
      const res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
        data: { category: CATEGORY.BLADE_DAMAGE, severity, estimatedCost: 5000, notes },
      });
      expect(res.status(), `[${label}] severity ${severity} should return 400`).toBe(400);
      const body = await res.json();
      expect(body.statusCode).toBe(400);
      expect(body.message).toBe('BLADE_DAMAGE findings with "crack" in notes must have severity >= 4');
    }

    // Accepted cases — severity 4 and 5 from bladeDamageAcceptedCases
    for (const { label, severity, notes } of bladeDamageAcceptedCases.filter(c => c.severity >= 4)) {
      const res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
        data: { category: CATEGORY.BLADE_DAMAGE, severity, estimatedCost: 5000, notes },
      });
      expect(res.status(), `[${label}] severity ${severity} should return 201`).toBe(201);
      const body = await res.json();
      FindingSchema.parse(body);
      findingIds.push(body.id);
    }
  });

  // -------------------------------------------------------------------------
  // TC-018
  // -------------------------------------------------------------------------

  test('TC-018 Severity rule — keyword variations and category specificity @regression', async ({ adminRequest }) => {
    // Uppercase C — case-insensitive → 400
    const upperRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 2, estimatedCost: 1000, notes: 'Crack found (uppercase)' },
    });
    expect(upperRes.status()).toBe(400);
    const upperBody = await upperRes.json();
    expect(upperBody.statusCode).toBe(400);
    expect(upperBody.message).toBeTruthy();

    // Substring "micro-crack" → 400
    const subRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 2, estimatedCost: 1000, notes: 'micro-crack identified' },
    });
    expect(subRes.status()).toBe(400);
    const subBody = await subRes.json();
    expect(subBody.statusCode).toBe(400);
    expect(subBody.message).toBeTruthy();

    // BLADE_DAMAGE no crack keyword + severity 2 → 201
    const noCrackRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 2, estimatedCost: 1000, notes: 'surface wear only' },
    });
    expect(noCrackRes.status()).toBe(201);
    const noCrack = await noCrackRes.json();
    FindingSchema.parse(noCrack);
    findingIds.push(noCrack.id);

    // Other categories with "crack" in notes — none trigger the rule (201 expected)
    // Cases from findings.data.js otherCategoryWithCrack
    for (const { category, severity, notes } of otherCategoryWithCrack) {
      const res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
        data: { category, severity, estimatedCost: 1000, notes },
      });
      expect(res.status(), `category ${category} with crack should return 201`).toBe(201);
      const body = await res.json();
      FindingSchema.parse(body);
      findingIds.push(body.id);
    }
  });

  // -------------------------------------------------------------------------
  // TC-019
  // -------------------------------------------------------------------------

  test('TC-019 Finding input validation — invalid category; severity out of range; missing cost; negative cost @regression', async ({ adminRequest }) => {
    // Invalid category enum value — 400 + validation message
    const badCatRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: 'STRUCTURAL', severity: 2, estimatedCost: 100 },
    });
    expect(badCatRes.status()).toBe(400);
    expect((await badCatRes.json()).statusCode).toBe(400);
    expect((await badCatRes.json()).message).toBeTruthy();

    // Missing category — 400 + validation message
    const noCatRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { severity: 2, estimatedCost: 100 },
    });
    expect(noCatRes.status()).toBe(400);
    expect((await noCatRes.json()).statusCode).toBe(400);
    expect((await noCatRes.json()).message).toBeTruthy();

    // severity 0 — below @Min(1) — 400 + validation message
    const sev0Res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 0, estimatedCost: 100 },
    });
    expect(sev0Res.status()).toBe(400);
    expect((await sev0Res.json()).statusCode).toBe(400);
    expect((await sev0Res.json()).message).toBeTruthy();

    // severity 6 — above @Max(5) — 400 + validation message
    const sev6Res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 6, estimatedCost: 100 },
    });
    expect(sev6Res.status()).toBe(400);
    expect((await sev6Res.json()).statusCode).toBe(400);
    expect((await sev6Res.json()).message).toBeTruthy();

    // severity 1.5 float — no @IsInt on DTO; currently accepted as 201 (expected 400)
    const sevFloatRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 1.5, estimatedCost: 100 },
    });
    expect.soft(sevFloatRes.status()).toBe(400);
    if (sevFloatRes.status() === 201) findingIds.push((await sevFloatRes.json()).id);

    // severity as string — 400 + validation message
    const sevStrRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 'high', estimatedCost: 100 },
    });
    expect(sevStrRes.status()).toBe(400);
    expect((await sevStrRes.json()).statusCode).toBe(400);
    expect((await sevStrRes.json()).message).toBeTruthy();

    // Missing estimatedCost — 400 + validation message
    const noCostRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2 },
    });
    expect(noCostRes.status()).toBe(400);
    expect((await noCostRes.json()).statusCode).toBe(400);
    expect((await noCostRes.json()).message).toBeTruthy();

    // estimatedCost as string — 400 + validation message
    const costStrRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: '$500' },
    });
    expect(costStrRes.status()).toBe(400);
    expect((await costStrRes.json()).statusCode).toBe(400);
    expect((await costStrRes.json()).message).toBeTruthy();

    // estimatedCost=-1 — no @Min(0) on DTO — returns 201 (expected 400)
    const negRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: -1, notes: 'negative cost probe' },
    });
    expect(negRes.status()).toBe(201);
    const negBody = await negRes.json();
    expect(negBody.estimatedCost).toBe(-1); // negative stored without rejection
    findingIds.push(negBody.id);

    // estimatedCost=0 — no @Min(1) on DTO; currently accepted as 201 (expected 400)
    const zeroCostRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 0 },
    });
    expect.soft(zeroCostRes.status()).toBe(400);
    if (zeroCostRes.status() === 201) findingIds.push((await zeroCostRes.json()).id);

    // estimatedCost float (1.001) — stored precisely
    const floatCostRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 1.001 },
    });
    expect(floatCostRes.status()).toBe(201);
    const floatCostBody = await floatCostRes.json();
    expect(floatCostBody.estimatedCost).toBeCloseTo(1.001, 3);
    findingIds.push(floatCostBody.id);

    // Non-existent inspectionId — 404 + error body
    const noInsRes = await adminRequest.post('/api/inspections/nonexistent-id/findings', {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 100 },
    });
    expect(noInsRes.status()).toBe(404);
    expect((await noInsRes.json()).statusCode).toBe(404);
    expect((await noInsRes.json()).message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-020
  // -------------------------------------------------------------------------

  test('TC-020 Finding severity boundary — full range 1 to 5 accepted for non-triggering category @regression', async ({ adminRequest }) => {
    // Severities 1–5 all accepted for EROSION (no rule triggers)
    for (const severity of [1, 2, 3, 4, 5]) {
      const res = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
        data: { category: CATEGORY.EROSION, severity, estimatedCost: 100, notes: `severity ${severity}` },
      });
      expect(res.status(), `severity ${severity} should be accepted`).toBe(201);
      const body = await res.json();
      FindingSchema.parse(body);
      findingIds.push(body.id);
    }

    // Boundary below: severity 0 → 400 + validation message
    const below = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 0, estimatedCost: 100 },
    });
    expect(below.status()).toBe(400);
    expect((await below.json()).statusCode).toBe(400);
    expect((await below.json()).message).toBeTruthy();

    // Boundary above: severity 6 → 400 + validation message
    const above = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 6, estimatedCost: 100 },
    });
    expect(above.status()).toBe(400);
    expect((await above.json()).statusCode).toBe(400);
    expect((await above.json()).message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-101
  // -------------------------------------------------------------------------

  test('TC-101 Finding UPDATE triggers severity rule — edit category or notes to match BLADE_DAMAGE+crack with low severity returns 400 @regression', async ({ adminRequest }) => {
    // Create valid BLADE_DAMAGE finding with no crack in notes
    const createRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 2, estimatedCost: 5000, notes: 'surface erosion only' },
    });
    expect(createRes.status()).toBe(201);
    const fid = (await createRes.json()).id;
    findingIds.push(fid);

    // PUT to add crack in notes with severity 2 — update path re-validates → 400 + exact message
    const putRes = await adminRequest.put(`/api/findings/${fid}`, {
      data: { notes: 'hairline crack detected', severity: 2 },
    });
    expect(putRes.status()).toBe(400);
    const putBody = await putRes.json();
    expect(putBody.statusCode).toBe(400);
    expect(putBody.message).toBe('BLADE_DAMAGE findings with "crack" in notes must have severity >= 4');

    // Create BLADE_DAMAGE + crack + severity 4 (valid)
    const validRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 4, estimatedCost: 5000, notes: 'crack detail' },
    });
    expect(validRes.status()).toBe(201);
    const fid2 = (await validRes.json()).id;
    findingIds.push(fid2);

    // PUT to downgrade severity to 2 while notes still contain crack → 400
    const downgradeRes = await adminRequest.put(`/api/findings/${fid2}`, { data: { severity: 2 } });
    expect(downgradeRes.status()).toBe(400);
    const downBody = await downgradeRes.json();
    expect(downBody.statusCode).toBe(400);
    expect(downBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-025-FND / TC-026-FND / TC-027-FND RBAC on findings
  // -------------------------------------------------------------------------

  test('TC-025-FND RBAC viewer — read allowed; create/update/delete blocked with 403 @sanity @regression', async ({ adminRequest, viewerRequest }) => {
    // Setup: create a finding via admin
    const fRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 300, notes: 'rbac probe' },
    });
    expect(fRes.status()).toBe(201);
    const fid = (await fRes.json()).id;
    findingIds.push(fid);

    // Viewer GET list — 200
    const listRes = await viewerRequest.get(`/api/inspections/${inspectionId}/findings`);
    expect(listRes.status()).toBe(200);
    expect(Array.isArray(await listRes.json())).toBe(true);

    // Viewer POST finding — 403 + error body
    const postRes = await viewerRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 100, notes: 'viewer attempt' },
    });
    expect(postRes.status()).toBe(403);
    const postBody = await postRes.json();
    expect(postBody.statusCode).toBe(403);
    expect(postBody.message).toBeTruthy();

    // Viewer PUT finding — 403 + error body
    const putRes = await viewerRequest.put(`/api/findings/${fid}`, {
      data: { notes: 'viewer edit attempt' },
    });
    expect(putRes.status()).toBe(403);
    const putBody = await putRes.json();
    expect(putBody.statusCode).toBe(403);
    expect(putBody.message).toBeTruthy();

    // Viewer DELETE finding — 403 + error body
    const delRes = await viewerRequest.delete(`/api/findings/${fid}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  test('TC-026-FND RBAC engineer — create/update allowed; delete blocked with 403 @sanity @regression', async ({ engineerRequest }) => {
    // Engineer POST finding — 201
    const postRes = await engineerRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 500, notes: 'engineer creates' },
    });
    expect(postRes.status()).toBe(201);
    const created = await postRes.json();
    findingIds.push(created.id);

    // Engineer PUT finding — 200
    const putRes = await engineerRequest.put(`/api/findings/${created.id}`, {
      data: { notes: 'engineer updates', estimatedCost: 750 },
    });
    expect(putRes.status()).toBe(200);
    const updated = await putRes.json();
    expect(updated.notes).toBe('engineer updates');
    expect(updated.estimatedCost).toBe(750);

    // Engineer DELETE finding — 403 + error body
    const delRes = await engineerRequest.delete(`/api/findings/${created.id}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  test('TC-027-FND RBAC admin — full CRUD including delete @sanity @regression', async ({ adminRequest }) => {
    const postRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.LIGHTNING, severity: 1, estimatedCost: 200, notes: 'admin full access' },
    });
    expect(postRes.status()).toBe(201);
    const fid = (await postRes.json()).id;
    findingIds.push(fid);

    const delRes = await adminRequest.delete(`/api/findings/${fid}`);
    expect(delRes.status()).toBe(200);
    findingIds.pop();

    const goneRes = await adminRequest.get(`/api/findings/${fid}`);
    expect(goneRes.status()).toBe(404);
  });

  // -------------------------------------------------------------------------
  // TC-019-NULL Explicit null values on finding fields
  // -------------------------------------------------------------------------

  test('TC-019-NULL Explicit null values on required fields — 400; null on optional notes — accepted @regression', async ({ adminRequest }) => {
    // null category — 400
    const nullCatRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: null, severity: 2, estimatedCost: 100 },
    });
    expect(nullCatRes.status()).toBe(400);
    expect((await nullCatRes.json()).statusCode).toBe(400);
    expect((await nullCatRes.json()).message).toBeTruthy();

    // null severity — 400
    const nullSevRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: null, estimatedCost: 100 },
    });
    expect(nullSevRes.status()).toBe(400);
    expect((await nullSevRes.json()).statusCode).toBe(400);
    expect((await nullSevRes.json()).message).toBeTruthy();

    // null estimatedCost — 400
    const nullCostRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: null },
    });
    expect(nullCostRes.status()).toBe(400);
    expect((await nullCostRes.json()).statusCode).toBe(400);
    expect((await nullCostRes.json()).message).toBeTruthy();

    // null notes (optional field) — 201 accepted; notes field null or absent in response
    const nullNotesRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 100, notes: null },
    });
    expect(nullNotesRes.status()).toBe(201);
    const nullNotesBody = await nullNotesRes.json();
    findingIds.push(nullNotesBody.id);
    expect(nullNotesBody.notes === null || nullNotesBody.notes === undefined || nullNotesBody.notes === '').toBe(true);
  });

  // -------------------------------------------------------------------------
  // TC-102
  // -------------------------------------------------------------------------

  test('TC-102 Repair plan snapshot uses adjusted severity — silent upgrade in snapshot @regression', async ({ adminRequest }) => {
    // RepairPlansService.applySeverityRule() adjusts severity to Math.max(4, severity) in
    // snapshotJson without updating the Finding record in PostgreSQL (FindingsService throws 400 at
    // creation time, so a finding with BLADE_DAMAGE+crack+severity<4 cannot be seeded via API —
    // full reproduction requires direct DB access). This test verifies the plan generation code path
    // and documents the known inconsistency between snapshot and source of truth.

    const f = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.BLADE_DAMAGE, severity: 4, estimatedCost: 2000, notes: 'crack at root' },
    });
    expect(f.status()).toBe(201);
    findingIds.push((await f.json()).id);

    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(planRes.status()).toBe(201);
    const plan = await planRes.json();
    // severity=4 → MEDIUM (maxSeverity>=3 but <5)
    expect(plan.priority).toBe('MEDIUM');
    expect(Array.isArray(plan.snapshotJson)).toBe(true);
    // Note: if a finding were seeded with severity<4 via DB, snapshot would show 4 while DB stays unchanged
  });
});
