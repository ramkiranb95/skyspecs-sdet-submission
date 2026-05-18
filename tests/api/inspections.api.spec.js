// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { InspectionSchema } = require('../../test-data/schemas.js');
const { validTurbine }     = require('../../test-data/turbines.data.js');
const { validInspection, invalidInspections } = require('../../test-data/inspections.data.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

// ---------------------------------------------------------------------------
// Helpers — thin wrappers; payloads come from test-data/
// ---------------------------------------------------------------------------

/** @param {APIRequestContext} req @returns {Promise<string>} */
async function createTurbine(req) {
  const res = await req.post('/api/turbines', {
    data: { ...validTurbine(), name: `WT-Ins-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {string} turbineId
 * @param {number} [offsetDays]
 */
function inspectionPayload(turbineId, offsetDays = 0) {
  return validInspection(turbineId, offsetDays);
}

// ---------------------------------------------------------------------------

test.describe('Inspections - API', () => {
  /** @type {string[]} */
  let turbineIds;
  /** @type {string[]} */
  let inspectionIds;

  test.beforeEach(() => {
    turbineIds    = [];
    inspectionIds = [];
  });

  test.afterEach(async ({ adminRequest }) => {
    // Cleanup order: inspections before turbines (FK constraint)
    for (const id of inspectionIds) {
      await adminRequest.delete(`/api/inspections/${id}`);
    }
    for (const id of turbineIds) {
      await adminRequest.delete(`/api/turbines/${id}`);
    }
  });

  // -------------------------------------------------------------------------
  // TC-011 Admin full inspection CRUD — E2E chain
  // -------------------------------------------------------------------------

  test('TC-011 Admin full inspection CRUD — create read update delete; inspectorName optional @smoke @regression', async ({ adminRequest }) => {
    // Setup: create parent turbine
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);

    // Step 1: POST with all fields — assert 201; body has id and turbineId
    const createRes = await adminRequest.post('/api/inspections', {
      data: {
        turbineId,
        date:          '2026-03-15',
        inspectorName: 'Bob',
        dataSource:    'DRONE',
        rawPackageUrl: 'https://storage.example.com/pkg.zip',
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    InspectionSchema.parse(created);
    expect(created.id).toBeTruthy();
    expect(created.turbineId).toBe(turbineId);
    // App returns full ISO DateTime string (Prisma DateTime scalar) — assert date prefix only
    expect(created.date).toMatch(/^2026-03-15/);
    expect(created.inspectorName).toBe('Bob');
    expect(created.dataSource).toBe('DRONE');
    inspectionIds.push(created.id);

    // Step 2: GET list — assert 200 array; new inspection present
    const listRes = await adminRequest.get('/api/inspections');
    expect(listRes.status()).toBe(200);
    const list = await listRes.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.some(/** @param {any} i */ i => i.id === created.id)).toBe(true);

    // Step 3: GET by id — includes findings array
    const getRes = await adminRequest.get(`/api/inspections/${created.id}`);
    expect(getRes.status()).toBe(200);
    const fetched = await getRes.json();
    expect(fetched.id).toBe(created.id);
    expect(Array.isArray(fetched.findings)).toBe(true);

    // Step 4: PUT — update inspectorName; GET confirms update
    const putRes = await adminRequest.put(`/api/inspections/${created.id}`, {
      data: { inspectorName: 'Charlie' },
    });
    expect(putRes.status()).toBe(200);
    const putBody = await putRes.json();
    expect(putBody.inspectorName).toBe('Charlie');

    const verifyRes = await adminRequest.get(`/api/inspections/${created.id}`);
    expect((await verifyRes.json()).inspectorName).toBe('Charlie');

    // Step 5: POST without inspectorName — assert 201 (field is optional)
    const noNameRes = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-03-16', dataSource: 'DRONE' },
    });
    expect(noNameRes.status()).toBe(201);
    const noName = await noNameRes.json();
    expect(noName.inspectorName).toBeNull();
    inspectionIds.push(noName.id);

    // Step 6: add a finding to the first inspection; confirm GET includes it
    const fndRes = await adminRequest.post(`/api/inspections/${created.id}/findings`, {
      data: { category: 'EROSION', severity: 2, estimatedCost: 500, notes: 'surface wear' },
    });
    expect(fndRes.status()).toBe(201);
    const fnd = await fndRes.json();
    const withFnd = await (await adminRequest.get(`/api/inspections/${created.id}`)).json();
    expect(withFnd.findings.some(/** @param {any} f */ f => f.id === fnd.id)).toBe(true);

    // Step 7: DELETE — assert 200
    const delRes = await adminRequest.delete(`/api/inspections/${created.id}`);
    expect(delRes.status()).toBe(200);

    inspectionIds.splice(inspectionIds.indexOf(created.id), 1); // already deleted

    // Step 8: GET deleted inspection — 404 with error body
    const goneRes = await adminRequest.get(`/api/inspections/${created.id}`);
    expect(goneRes.status()).toBe(404);
    const goneBody = await goneRes.json();
    expect(goneBody.statusCode).toBe(404);
    expect(goneBody.message).toBeTruthy();

    // Step 9: finding cascade
    const fndGone = await adminRequest.get(`/api/findings/${fnd.id}`);
    expect(fndGone.status()).toBe(404);
    if (fndGone.status() !== 404) await adminRequest.delete(`/api/findings/${fnd.id}`);
  });

  // -------------------------------------------------------------------------
  // TC-012 Inspection duplicate date rule — 409 with exact message; allowed combos 201
  // -------------------------------------------------------------------------

  test('TC-012 Inspection duplicate date rule — same turbine+date 409; different combos 201 @regression', async ({ adminRequest }) => {
    const turbineIdA = await createTurbine(adminRequest);
    const turbineIdB = await createTurbine(adminRequest);
    turbineIds.push(turbineIdA, turbineIdB);

    // 1. POST turbine A date 2026-09-01 — 201
    const first = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-09-01', dataSource: 'DRONE' },
    });
    expect(first.status()).toBe(201);
    inspectionIds.push((await first.json()).id);

    // 2. POST same turbineId + date — 409 with conflict message
    const dup = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-09-01', dataSource: 'DRONE' },
    });
    expect(dup.status()).toBe(409);
    const dupBody = await dup.json();
    expect(dupBody.statusCode).toBe(409);
    expect(dupBody.message).toMatch(/already exists/i);

    // 3. Same date turbine B — 201 (different turbine, not a duplicate)
    const diffTurbine = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdB, date: '2026-09-01', dataSource: 'DRONE' },
    });
    expect(diffTurbine.status()).toBe(201);
    inspectionIds.push((await diffTurbine.json()).id);

    // 4. Turbine A different date — 201
    const diffDate = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-09-02', dataSource: 'DRONE' },
    });
    expect(diffDate.status()).toBe(201);
    inspectionIds.push((await diffDate.json()).id);
  });

  // -------------------------------------------------------------------------
  // TC-013 Inspection input validation — missing/invalid required fields; double delete
  // -------------------------------------------------------------------------

  test('TC-013 Inspection input validation — missing/invalid fields 400; not found 404; double delete 404 @regression', async ({ adminRequest }) => {
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);

    // 1. Missing turbineId — 400
    const noTurbine = await adminRequest.post('/api/inspections', {
      data: invalidInspections.missingTurbineId('2026-06-15'),
    });
    expect(noTurbine.status()).toBe(400);
    expect((await noTurbine.json()).statusCode).toBe(400);
    expect((await noTurbine.json()).message).toBeTruthy();

    // 2. Missing date — 400
    const noDate = await adminRequest.post('/api/inspections', {
      data: invalidInspections.missingDate(turbineId),
    });
    expect(noDate.status()).toBe(400);
    expect((await noDate.json()).statusCode).toBe(400);
    expect((await noDate.json()).message).toBeTruthy();

    // 3. Invalid date string — 400
    const badDate = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: 'not-a-date', dataSource: 'DRONE' },
    });
    expect(badDate.status()).toBe(400);
    expect((await badDate.json()).statusCode).toBe(400);
    expect((await badDate.json()).message).toBeTruthy();

    // 4. Missing dataSource — 400
    const noSource = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-06-15' },
    });
    expect(noSource.status()).toBe(400);
    expect((await noSource.json()).statusCode).toBe(400);
    expect((await noSource.json()).message).toBeTruthy();

    // 5. Invalid dataSource enum — 400
    for (const val of ['INVALID', 'drone', 'manual', '']) {
      const res = await adminRequest.post('/api/inspections', {
        data: { turbineId, date: '2026-06-15', dataSource: val },
      });
      expect(res.status(), `dataSource "${val}" should 400`).toBe(400);
      const body = await res.json();
      expect(body.statusCode).toBe(400);
      expect(body.message).toBeTruthy();
    }

    // 6. Non-existent turbineId — 404 (turbine not found)
    const badTurbine = await adminRequest.post('/api/inspections', {
      data: { turbineId: 'does-not-exist', date: '2026-06-15', dataSource: 'DRONE' },
    });
    expect(badTurbine.status()).toBe(404);
    const badTurbineBody = await badTurbine.json();
    expect(badTurbineBody.message).toBeTruthy();

    // 7. Impossible date month 13 — 400
    const badMonth = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-13-01', dataSource: 'DRONE' },
    });
    expect(badMonth.status()).toBe(400);
    expect((await badMonth.json()).statusCode).toBe(400);
    expect((await badMonth.json()).message).toBeTruthy();

    // 8. Future date — no @MaxDate validation; accepted as 201
    const futureRes = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2099-01-01', dataSource: 'DRONE' },
    });
    expect(futureRes.status()).toBe(201);
    inspectionIds.push((await futureRes.json()).id);

    // 9. Invalid rawPackageUrl — no @IsUrl on DTO; currently accepted as 201 (expected 400)
    const badUrl = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-07-01', dataSource: 'DRONE', rawPackageUrl: 'not-a-url' },
    });
    expect.soft(badUrl.status()).toBe(400);
    if (badUrl.status() === 201) inspectionIds.push((await badUrl.json()).id);

    // 10. GET non-existent inspection — 404
    const getNone = await adminRequest.get('/api/inspections/non-existent-id');
    expect(getNone.status()).toBe(404);
    expect((await getNone.json()).statusCode).toBe(404);
    expect((await getNone.json()).message).toBeTruthy();

    // 11. Double delete — second returns 404
    const ins = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(turbineId, 10),
    })).json();
    await adminRequest.delete(`/api/inspections/${ins.id}`);
    const secondDel = await adminRequest.delete(`/api/inspections/${ins.id}`);
    expect(secondDel.status()).toBe(404);
    expect((await secondDel.json()).statusCode).toBe(404);
    expect((await secondDel.json()).message).toBeTruthy();

    // 12. Empty body — 400
    const emptyBody = await adminRequest.post('/api/inspections', { data: invalidInspections.emptyBody });
    expect(emptyBody.status()).toBe(400);
    expect((await emptyBody.json()).statusCode).toBe(400);
    expect((await emptyBody.json()).message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-014 Inspection filter by turbineId — only matching records returned
  // -------------------------------------------------------------------------

  test('TC-014 Inspection filter by turbineId — only matching records returned @regression', async ({ adminRequest }) => {
    const turbineIdA = await createTurbine(adminRequest);
    const turbineIdB = await createTurbine(adminRequest);
    turbineIds.push(turbineIdA, turbineIdB);

    const i1 = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-10-10', dataSource: 'DRONE' },
    })).json();
    const i2 = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdB, date: '2026-10-10', dataSource: 'DRONE' },
    })).json();
    inspectionIds.push(i1.id, i2.id);

    const res = await adminRequest.get(`/api/inspections?turbineId=${turbineIdA}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    body.forEach(/** @param {any} i */ i => expect(i.turbineId).toBe(turbineIdA));
    expect(body.some(/** @param {any} i */ i => i.id === i1.id)).toBe(true);
    expect(body.some(/** @param {any} i */ i => i.id === i2.id)).toBe(false);
  });

  // -------------------------------------------------------------------------
  // TC-013-UPD Inspection update — valid and invalid fields
  // -------------------------------------------------------------------------

  test('TC-013-UPD Inspection update — valid field changes persist; invalid enum rejected @regression', async ({ adminRequest }) => {
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);
    const ins = await (await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-09-10', dataSource: 'DRONE', inspectorName: 'Original' },
    })).json();
    inspectionIds.push(ins.id);

    // Update inspectorName — 200; GET confirms
    const nameRes = await adminRequest.put(`/api/inspections/${ins.id}`, {
      data: { inspectorName: 'Updated' },
    });
    expect(nameRes.status()).toBe(200);
    expect((await nameRes.json()).inspectorName).toBe('Updated');
    expect((await (await adminRequest.get(`/api/inspections/${ins.id}`)).json()).inspectorName).toBe('Updated');

    // Update dataSource to MANUAL — 200
    const srcRes = await adminRequest.put(`/api/inspections/${ins.id}`, {
      data: { dataSource: 'MANUAL' },
    });
    expect(srcRes.status()).toBe(200);
    expect((await srcRes.json()).dataSource).toBe('MANUAL');

    // Invalid dataSource on update — 400 with message
    const badSrc = await adminRequest.put(`/api/inspections/${ins.id}`, {
      data: { dataSource: 'INVALID_ENUM' },
    });
    expect(badSrc.status()).toBe(400);
    const badSrcBody = await badSrc.json();
    expect(badSrcBody.statusCode).toBe(400);
    expect(badSrcBody.message).toBeTruthy();

    // Update non-existent inspection — 404
    const noIns = await adminRequest.put('/api/inspections/non-existent-id', {
      data: { inspectorName: 'X' },
    });
    expect(noIns.status()).toBe(404);
    const noInsBody = await noIns.json();
    expect(noInsBody.statusCode).toBe(404);
    expect(noInsBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-025-INS / TC-026-INS RBAC on inspections
  // -------------------------------------------------------------------------

  test('TC-025-INS RBAC viewer — read allowed; create/update/delete blocked with 403 @sanity @regression', async ({ adminRequest, viewerRequest }) => {
    // Viewer GET list — 200
    expect((await viewerRequest.get('/api/inspections')).status()).toBe(200);

    // Create a turbine + inspection for update/delete probes
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);
    const ins = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(turbineId, 20),
    })).json();
    inspectionIds.push(ins.id);

    // Viewer POST — 403 + error body
    const postRes = await viewerRequest.post('/api/inspections', {
      data: inspectionPayload(turbineId, 21),
    });
    expect(postRes.status()).toBe(403);
    const postBody = await postRes.json();
    expect(postBody.statusCode).toBe(403);
    expect(postBody.message).toBeTruthy();

    // Viewer PUT — 403 + error body
    const putRes = await viewerRequest.put(`/api/inspections/${ins.id}`, {
      data: { inspectorName: 'ViewerEdit' },
    });
    expect(putRes.status()).toBe(403);
    const putBody = await putRes.json();
    expect(putBody.statusCode).toBe(403);
    expect(putBody.message).toBeTruthy();

    // Viewer DELETE — 403 + error body
    const delRes = await viewerRequest.delete(`/api/inspections/${ins.id}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  test('TC-026-INS RBAC engineer — create allowed; delete blocked with 403 @sanity @regression', async ({ adminRequest, engineerRequest }) => {
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);

    // Engineer POST — 201
    const postRes = await engineerRequest.post('/api/inspections', {
      data: inspectionPayload(turbineId, 30),
    });
    expect(postRes.status()).toBe(201);
    inspectionIds.push((await postRes.json()).id);

    // Create another for delete probe
    const ins2 = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(turbineId, 31),
    })).json();
    inspectionIds.push(ins2.id);

    // Engineer DELETE — 403 with error body
    const delRes = await engineerRequest.delete(`/api/inspections/${ins2.id}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-015 Inspection delete — clean; cascade soft-assert; out-of-order soft-assert
  // -------------------------------------------------------------------------

  test('TC-015 Inspection delete — clean passes; cascade with finding soft-asserts 200; out-of-order soft-asserts 409 @regression', async ({ adminRequest }) => {
    // Step 1: clean delete — no findings
    const t1 = await createTurbine(adminRequest);
    turbineIds.push(t1);
    const ins1 = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(t1, 5),
    })).json();
    const del1 = await adminRequest.delete(`/api/inspections/${ins1.id}`);
    expect(del1.status()).toBe(200);
    expect((await adminRequest.get(`/api/inspections/${ins1.id}`)).status()).toBe(404);

    // Step 2: cascade delete — inspection with finding; soft-assert 200 (cascade bug may surface 500)
    const t2 = await createTurbine(adminRequest);
    turbineIds.push(t2);
    const ins2 = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(t2, 6),
    })).json();
    inspectionIds.push(ins2.id);
    const fnd2Res = await adminRequest.post(`/api/inspections/${ins2.id}/findings`, {
      data: { category: 'EROSION', severity: 2, estimatedCost: 500, notes: 'cascade test' },
    });
    expect(fnd2Res.status()).toBe(201);
    const fnd2 = await fnd2Res.json();

    const del2 = await adminRequest.delete(`/api/inspections/${ins2.id}`);
    expect.soft(del2.status()).toBe(200);

    if (del2.status() === 200) {
      inspectionIds.splice(inspectionIds.indexOf(ins2.id), 1);
      expect((await adminRequest.get(`/api/findings/${fnd2.id}`)).status()).toBe(404);
    } else {
      await adminRequest.delete(`/api/findings/${fnd2.id}`);
      inspectionIds.splice(inspectionIds.indexOf(ins2.id), 1);
      await adminRequest.delete(`/api/inspections/${ins2.id}`);
    }

    // Step 3: out-of-order delete — delete inspection before its finding; soft-assert 409 (actual 500)
    const t3 = await createTurbine(adminRequest);
    turbineIds.push(t3);
    const ins3 = await (await adminRequest.post('/api/inspections', {
      data: inspectionPayload(t3, 50),
    })).json();
    inspectionIds.push(ins3.id);
    const fnd3Res = await adminRequest.post(`/api/inspections/${ins3.id}/findings`, {
      data: { category: 'EROSION', severity: 2, estimatedCost: 100, notes: 'ooo probe' },
    });
    expect(fnd3Res.status()).toBe(201);
    const fnd3 = await fnd3Res.json();

    const del3 = await adminRequest.delete(`/api/inspections/${ins3.id}`);
    expect.soft(del3.status()).toBe(409);

    // Cleanup in correct order regardless of outcome
    await adminRequest.delete(`/api/findings/${fnd3.id}`);
    inspectionIds.splice(inspectionIds.indexOf(ins3.id), 1);
    await adminRequest.delete(`/api/inspections/${ins3.id}`);
  });

  // -------------------------------------------------------------------------
  // TC-110 Inspection PUT — changing date to an occupied date returns 409
  // -------------------------------------------------------------------------

  test('TC-110 Inspection PUT — changing date to already-occupied date returns 409; free date succeeds @regression', async ({ adminRequest }) => {
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);

    // Create two inspections on different dates
    const insA = await (await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-11-01', dataSource: 'DRONE' },
    })).json();
    inspectionIds.push(insA.id);

    const insB = await (await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-11-02', dataSource: 'DRONE' },
    })).json();
    inspectionIds.push(insB.id);

    // PUT inspection B to change date to 2026-11-01 (already occupied by insA) — 409
    const conflictRes = await adminRequest.put(`/api/inspections/${insB.id}`, {
      data: { date: '2026-11-01' },
    });
    expect(conflictRes.status()).toBe(409);
    const conflictBody = await conflictRes.json();
    expect(conflictBody.statusCode).toBe(409);
    expect(conflictBody.message).toBeTruthy();

    // PUT inspection B to a free date — 200
    const freeRes = await adminRequest.put(`/api/inspections/${insB.id}`, {
      data: { date: '2026-11-03' },
    });
    expect(freeRes.status()).toBe(200);
    // App returns full ISO DateTime string — assert date prefix only
    expect((await freeRes.json()).date).toMatch(/^2026-11-03/);
  });

  // -------------------------------------------------------------------------
  // TC-013-NULL Explicit null values on inspection fields
  // -------------------------------------------------------------------------

  test('TC-013-NULL Explicit null on required fields returns 400; null on optional fields accepted @regression', async ({ adminRequest }) => {
    const turbineId = await createTurbine(adminRequest);
    turbineIds.push(turbineId);

    // null turbineId — 400
    const nullTurbRes = await adminRequest.post('/api/inspections', {
      data: { turbineId: null, date: '2026-06-01', dataSource: 'DRONE' },
    });
    expect(nullTurbRes.status()).toBe(400);
    expect((await nullTurbRes.json()).statusCode).toBe(400);
    expect((await nullTurbRes.json()).message).toBeTruthy();

    // null date — 400
    const nullDateRes = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: null, dataSource: 'DRONE' },
    });
    expect(nullDateRes.status()).toBe(400);
    expect((await nullDateRes.json()).statusCode).toBe(400);
    expect((await nullDateRes.json()).message).toBeTruthy();

    // null dataSource — 400
    const nullSrcRes = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-06-01', dataSource: null },
    });
    expect(nullSrcRes.status()).toBe(400);
    expect((await nullSrcRes.json()).statusCode).toBe(400);
    expect((await nullSrcRes.json()).message).toBeTruthy();

    // null inspectorName (optional) — 201 accepted; field null in response
    const nullNameRes = await adminRequest.post('/api/inspections', {
      data: { turbineId, date: '2026-06-02', dataSource: 'DRONE', inspectorName: null },
    });
    expect(nullNameRes.status()).toBe(201);
    const nullNameBody = await nullNameRes.json();
    inspectionIds.push(nullNameBody.id);
    expect(nullNameBody.inspectorName === null || nullNameBody.inspectorName === undefined).toBe(true);
  });


  // -------------------------------------------------------------------------
  // TC-105 Inspection filter — turbineId and dataSource combined return intersection
  // -------------------------------------------------------------------------

  test('TC-105 Inspection filter — turbineId + dataSource combined return only matching intersection @regression', async ({ adminRequest }) => {
    const turbineIdA = await createTurbine(adminRequest);
    const turbineIdB = await createTurbine(adminRequest);
    turbineIds.push(turbineIdA, turbineIdB);

    const drone = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-10-20', dataSource: 'DRONE' },
    })).json();
    inspectionIds.push(drone.id);

    const manual = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdA, date: '2026-10-21', dataSource: 'MANUAL' },
    })).json();
    inspectionIds.push(manual.id);

    const droneB = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIdB, date: '2026-10-20', dataSource: 'DRONE' },
    })).json();
    inspectionIds.push(droneB.id);

    const res = await adminRequest.get(`/api/inspections?turbineId=${turbineIdA}&dataSource=DRONE`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    // Only turbine A + DRONE — turbine B and MANUAL excluded
    body.forEach(/** @param {any} i */ i => {
      expect(i.turbineId).toBe(turbineIdA);
      expect(i.dataSource).toBe('DRONE');
    });
    expect(body.some(/** @param {any} i */ i => i.id === drone.id)).toBe(true);
    expect(body.some(/** @param {any} i */ i => i.id === manual.id)).toBe(false);
    expect(body.some(/** @param {any} i */ i => i.id === droneB.id)).toBe(false);
  });

  // -------------------------------------------------------------------------
  // Performance
  // -------------------------------------------------------------------------

  test('PERF-INS GET /api/inspections responds within 500ms @regression', async ({ adminRequest }) => {
    const start = Date.now();
    const res = await adminRequest.get('/api/inspections');
    const elapsed = Date.now() - start;
    expect(res.status()).toBe(200);
    expect(elapsed, `GET /api/inspections took ${elapsed}ms — expected < 500ms`).toBeLessThan(500);
  });
});
