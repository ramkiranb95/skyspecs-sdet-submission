// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { TurbineSchema } = require('../../test-data/schemas.js');
const { validTurbine, fullTurbine, invalidTurbines } = require('../../test-data/turbines.data.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

test.describe('Turbines - API', () => {
  /** @type {string[]} */
  let turbineIds;

  test.beforeEach(() => {
    turbineIds = [];
  });

  test.afterEach(async ({ adminRequest }) => {
    for (const id of turbineIds) {
      await adminRequest.delete(`/api/turbines/${id}`);
    }
  });

  // -------------------------------------------------------------------------
  // TC-006 Admin full turbine CRUD — create read update delete verified
  // -------------------------------------------------------------------------

  test('TC-006 Admin full turbine CRUD — create read update delete verified @smoke @regression', async ({ adminRequest }) => {
    // Step 1: POST — assert 201; body has id, name, createdAt
    const createRes = await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-TC006-${Date.now()}` },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    TurbineSchema.parse(created);
    expect(created.id).toBeTruthy();
    expect(created.name).toMatch(/^WT-TC006-/);
    expect(created.manufacturer).toBe('Vestas');
    expect(created.mwRating).toBe(3.5);
    expect(created.lat).toBe(55.6761);
    expect(created.lng).toBe(12.5683);
    expect(created.createdAt).toBeTruthy();
    turbineIds.push(created.id);

    // Step 2: GET list — assert 200 array; new turbine present
    const listRes = await adminRequest.get('/api/turbines');
    expect(listRes.status()).toBe(200);
    const list = await listRes.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.some(/** @param {any} t */ t => t.id === created.id)).toBe(true);

    // Step 3: GET by id — assert 200 with correct object
    const getRes = await adminRequest.get(`/api/turbines/${created.id}`);
    expect(getRes.status()).toBe(200);
    const fetched = await getRes.json();
    expect(fetched.id).toBe(created.id);
    expect(fetched.name).toBe(created.name);
    expect(fetched.manufacturer).toBe('Vestas');

    // Step 4: PUT — update name; GET confirms update; other fields unchanged
    const updatedName = `WT-TC006-Updated-${Date.now()}`;
    const putRes = await adminRequest.put(`/api/turbines/${created.id}`, {
      data: { name: updatedName },
    });
    expect(putRes.status()).toBe(200);
    const putBody = await putRes.json();
    expect(putBody.name).toBe(updatedName);
    expect(putBody.manufacturer).toBe('Vestas'); // unchanged

    const verifyRes = await adminRequest.get(`/api/turbines/${created.id}`);
    expect((await verifyRes.json()).name).toBe(updatedName);

    // Step 5: PUT — update optional numeric fields
    const putNumRes = await adminRequest.put(`/api/turbines/${created.id}`, {
      data: { mwRating: 5.0, lat: 60.0, lng: 15.0 },
    });
    expect(putNumRes.status()).toBe(200);
    const numBody = await putNumRes.json();
    expect(numBody.mwRating).toBe(5.0);
    expect(numBody.lat).toBe(60.0);
    expect(numBody.lng).toBe(15.0);

    // Step 6: DELETE — assert 200
    const delRes = await adminRequest.delete(`/api/turbines/${created.id}`);
    expect(delRes.status()).toBe(200);
    turbineIds.pop(); // already deleted

    // Step 7: GET deleted turbine — assert 404
    const goneRes = await adminRequest.get(`/api/turbines/${created.id}`);
    expect(goneRes.status()).toBe(404);
    const goneBody = await goneRes.json();
    expect(goneBody.statusCode).toBe(404);
    expect(goneBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-007 Turbine name uniqueness — duplicate 409; different name 201
  // -------------------------------------------------------------------------

  test('TC-007 Turbine name uniqueness — duplicate returns 409; different name allowed @regression', async ({ adminRequest }) => {
    const name = `WT-Dup-${Date.now()}`;

    // First create — 201
    const first = await adminRequest.post('/api/turbines', { data: { name } });
    expect(first.status()).toBe(201);
    turbineIds.push((await first.json()).id);

    // Duplicate — 409 with conflict message
    const second = await adminRequest.post('/api/turbines', { data: { name } });
    expect(second.status()).toBe(409);
    const conflictBody = await second.json();
    expect(conflictBody.statusCode).toBe(409);
    expect(conflictBody.message).toBeTruthy();

    // Different name — 201
    const third = await adminRequest.post('/api/turbines', { data: { name: `${name}-B` } });
    expect(third.status()).toBe(201);
    turbineIds.push((await third.json()).id);
  });

  // -------------------------------------------------------------------------
  // TC-008 Turbine input validation — missing/invalid fields 400; not found 404
  // -------------------------------------------------------------------------

  test('TC-008 Turbine input validation — missing/invalid fields return 400; non-existent ID returns 404 @regression', async ({ adminRequest }) => {
    // 1. POST with no name field — 400 + validation message
    const noName = await adminRequest.post('/api/turbines', {
      data: invalidTurbines.missingName,
    });
    expect(noName.status()).toBe(400);
    const noNameBody = await noName.json();
    expect(noNameBody.statusCode).toBe(400);
    expect(noNameBody.message).toBeTruthy();

    // 2. POST with empty name string — 400 + validation message
    const emptyName = await adminRequest.post('/api/turbines', {
      data: { name: '', manufacturer: 'SkyGen' },
    });
    expect(emptyName.status()).toBe(400);
    const emptyNameBody = await emptyName.json();
    expect(emptyNameBody.statusCode).toBe(400);
    expect(emptyNameBody.message).toBeTruthy();

    // 3. POST with empty body — 400 + validation message
    const emptyBody = await adminRequest.post('/api/turbines', { data: invalidTurbines.emptyBody });
    expect(emptyBody.status()).toBe(400);
    const emptyBodyMsg = await emptyBody.json();
    expect(emptyBodyMsg.statusCode).toBe(400);
    expect(emptyBodyMsg.message).toBeTruthy();

    // 4. POST with mwRating as string — 400 + validation message
    const badMw = await adminRequest.post('/api/turbines', {
      data: { name: `T-${Date.now()}`, mwRating: 'fast' },
    });
    expect(badMw.status()).toBe(400);
    const badMwBody = await badMw.json();
    expect(badMwBody.statusCode).toBe(400);
    expect(badMwBody.message).toBeTruthy();

    // 5. POST with lat as string — 400 + validation message
    const badLat = await adminRequest.post('/api/turbines', {
      data: { name: `T-${Date.now()}`, lat: 'north' },
    });
    expect(badLat.status()).toBe(400);
    const badLatBody = await badLat.json();
    expect(badLatBody.statusCode).toBe(400);
    expect(badLatBody.message).toBeTruthy();

    // 6. GET non-existent turbine — 404 + not found message
    const getNone = await adminRequest.get('/api/turbines/non-existent-id-xyz');
    expect(getNone.status()).toBe(404);
    const getNoneBody = await getNone.json();
    expect(getNoneBody.statusCode).toBe(404);
    expect(getNoneBody.message).toBeTruthy();

    // 7. DELETE non-existent turbine — 404 + message
    const delNone = await adminRequest.delete('/api/turbines/non-existent-id-xyz');
    expect(delNone.status()).toBe(404);
    const delNoneBody = await delNone.json();
    expect(delNoneBody.statusCode).toBe(404);
    expect(delNoneBody.message).toBeTruthy();

    // 8. PUT non-existent turbine — 404 + message
    const putNone = await adminRequest.put('/api/turbines/non-existent-id', {
      data: { name: 'New' },
    });
    expect(putNone.status()).toBe(404);
    const putNoneBody = await putNone.json();
    expect(putNoneBody.statusCode).toBe(404);
    expect(putNoneBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-008-EXT Input validation — numeric field edge cases (float, negative, zero)
  // -------------------------------------------------------------------------

  test('TC-008-EXT Turbine numeric field edge cases — float mwRating; zero; negative; large @regression', async ({ adminRequest }) => {
    // Float mwRating — stored precisely
    const floatRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-Float-${Date.now()}`, mwRating: 1.001 },
    });
    expect(floatRes.status()).toBe(201);
    const floatBody = await floatRes.json();
    expect(floatBody.mwRating).toBeCloseTo(1.001, 3);
    turbineIds.push(floatBody.id);

    // Zero mwRating — no @Min(0) on DTO; accepted (gap — should be 400)
    const zeroRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-Zero-${Date.now()}`, mwRating: 0 },
    });
    expect(zeroRes.status()).toBe(201);
    expect((await zeroRes.json()).mwRating).toBe(0);
    turbineIds.push((await zeroRes.json()).id);

    // Negative mwRating — no @Min(0) on optional numeric DTO field
    const negRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-NegMW-${Date.now()}`, mwRating: -1 },
    });
    expect(negRes.status()).toBe(201);
    const negBody = await negRes.json();
    expect(negBody.mwRating).toBe(-1); // negative stored without rejection
    turbineIds.push(negBody.id);

    // Very large mwRating — accepted
    const largeRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-LargeMW-${Date.now()}`, mwRating: 999999 },
    });
    expect(largeRes.status()).toBe(201);
    turbineIds.push((await largeRes.json()).id);

    // mwRating as string — 400
    const strRes = await adminRequest.post('/api/turbines', {
      data: { name: `T-${Date.now()}`, mwRating: 'not-a-number' },
    });
    expect(strRes.status()).toBe(400);
    const strBody = await strRes.json();
    expect(strBody.statusCode).toBe(400);
    expect(strBody.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-009 Turbine delete — clean delete; cascade with inspection; out-of-order 500
  // -------------------------------------------------------------------------

  test('TC-009 Turbine delete — clean delete passes; cascade soft-asserts 200; out-of-order soft-asserts 409 @regression', async ({ adminRequest }) => {
    // Step 1: clean delete — no inspections; must succeed fully
    const t1 = await (await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-Del-${Date.now()}` },
    })).json();
    expect((await adminRequest.delete(`/api/turbines/${t1.id}`)).status()).toBe(200);
    expect((await adminRequest.get(`/api/turbines/${t1.id}`)).status()).toBe(404);

    // Step 2: cascade — turbine with inspection; delete turbine; expected cascade
    const t2 = await (await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-Cascade-${Date.now()}` },
    })).json();
    const ins2 = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: t2.id, date: '2025-03-01', dataSource: 'DRONE' },
    })).json();
    const del2 = await adminRequest.delete(`/api/turbines/${t2.id}`);
    expect.soft(del2.status()).toBe(200);
    if (del2.status() === 200) {
      expect((await adminRequest.get(`/api/inspections?turbineId=${t2.id}`)).status()).toBe(200);
    } else {
      await adminRequest.delete(`/api/inspections/${ins2.id}`);
      await adminRequest.delete(`/api/turbines/${t2.id}`);
    }

    // Step 3: out-of-order — delete turbine before inspection; expected 409; actual 500
    const t3 = await (await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-OOO-${Date.now()}` },
    })).json();
    const d = new Date(); d.setDate(d.getDate() - 10);
    const ins3 = await (await adminRequest.post('/api/inspections', {
      data: { turbineId: t3.id, date: d.toISOString().split('T')[0], dataSource: 'DRONE' },
    })).json();
    const del3 = await adminRequest.delete(`/api/turbines/${t3.id}`);
    expect.soft(del3.status()).toBe(409);
    // actual: 500 with generic "Internal server error" — no descriptive message from app
    await adminRequest.delete(`/api/inspections/${ins3.id}`);
    await adminRequest.delete(`/api/turbines/${t3.id}`);
  });

  // -------------------------------------------------------------------------
  // TC-010 Turbine boundary — whitespace name; special chars; unicode round-trip
  // -------------------------------------------------------------------------

  test('TC-010 Turbine boundary — whitespace-only name; special characters; unicode round-trip @regression', async ({ adminRequest }) => {
    // Whitespace-only name — no @IsNotEmpty trim; currently accepted as 201 (expected 400)
    const wsRes = await adminRequest.post('/api/turbines', { data: { name: '   ' } });
    expect.soft(wsRes.status()).toBe(400);
    if (wsRes.status() === 201) {
      const wsBody = await wsRes.json();
      expect(wsBody.name).toBe('   '); // stored untrimmed
      turbineIds.push(wsBody.id);
    }

    // Special characters — accepted
    const specialRes = await adminRequest.post('/api/turbines', {
      data: { name: `T@#1-!&*(${Date.now()})` },
    });
    expect(specialRes.status()).toBe(201);
    turbineIds.push((await specialRes.json()).id);

    // Unicode name — round-trip exact match
    const unicodeName = `Türbine-北-${Date.now()}`;
    const unicodeRes = await adminRequest.post('/api/turbines', {
      data: { name: unicodeName },
    });
    expect(unicodeRes.status()).toBe(201);
    const unicodeId = (await unicodeRes.json()).id;
    turbineIds.push(unicodeId);
    const getUnicode = await (await adminRequest.get(`/api/turbines/${unicodeId}`)).json();
    expect(getUnicode.name).toBe(unicodeName); // no corruption

    // Extra unknown fields — rejected 400
    const massRes = await adminRequest.post('/api/turbines', {
      data: { name: `T-Mass-${Date.now()}`, role: 'ADMIN', isAdmin: true },
    });
    expect(massRes.status()).toBe(400);
    const massBody = await massRes.json();
    expect(massBody.statusCode).toBe(400);
    expect(massBody.message).toBeTruthy();

    // Minimal payload — name only, all optionals omitted
    const minRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-Min-${Date.now()}` },
    });
    expect(minRes.status()).toBe(201);
    const minBody = await minRes.json();
    expect(minBody.manufacturer).toBeNull();
    expect(minBody.mwRating).toBeNull();
    turbineIds.push(minBody.id);
  });

  // -------------------------------------------------------------------------
  // TC-025-TRB / TC-026-TRB / TC-027-TRB RBAC on turbines
  // -------------------------------------------------------------------------

  test('TC-025-TRB RBAC viewer — read allowed; create/update/delete blocked with 403 @sanity @regression', async ({ adminRequest, viewerRequest }) => {
    // Viewer GET list — 200
    const getRes = await viewerRequest.get('/api/turbines');
    expect(getRes.status()).toBe(200);

    // Create a turbine via admin for update/delete probes
    const created = await (await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-VDel-${Date.now()}` },
    })).json();
    turbineIds.push(created.id);

    // Viewer POST — 403 + error body
    const postRes = await viewerRequest.post('/api/turbines', {
      data: { name: `T-${Date.now()}`, mwRating: 2.5 },
    });
    expect(postRes.status()).toBe(403);
    const postBody = await postRes.json();
    expect(postBody.statusCode).toBe(403);
    expect(postBody.message).toBeTruthy();

    // Viewer PUT — 403 + error body
    const putRes = await viewerRequest.put(`/api/turbines/${created.id}`, {
      data: { manufacturer: 'ViewerEdit' },
    });
    expect(putRes.status()).toBe(403);
    const putBody = await putRes.json();
    expect(putBody.statusCode).toBe(403);
    expect(putBody.message).toBeTruthy();

    // Viewer DELETE — 403 + error body
    const delRes = await viewerRequest.delete(`/api/turbines/${created.id}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  test('TC-026-TRB RBAC engineer — create/update allowed; delete blocked with 403 @sanity @regression', async ({ engineerRequest }) => {
    // Engineer POST — 201
    const postRes = await engineerRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-Eng-${Date.now()}` },
    });
    expect(postRes.status()).toBe(201);
    const created = await postRes.json();
    turbineIds.push(created.id);

    // Engineer PUT — 200
    const putRes = await engineerRequest.put(`/api/turbines/${created.id}`, {
      data: { manufacturer: 'UpdatedByEngineer' },
    });
    expect(putRes.status()).toBe(200);
    expect((await putRes.json()).manufacturer).toBe('UpdatedByEngineer');

    // Engineer DELETE — 403 with error body
    const delRes = await engineerRequest.delete(`/api/turbines/${created.id}`);
    expect(delRes.status()).toBe(403);
    const delBody = await delRes.json();
    expect(delBody.statusCode).toBe(403);
    expect(delBody.message).toBeTruthy();
  });

  test('TC-027-TRB RBAC admin — full delete access @sanity @regression', async ({ adminRequest }) => {
    const created = await (await adminRequest.post('/api/turbines', {
      data: { ...validTurbine(), name: `WT-ADel-${Date.now()}` },
    })).json();
    const delRes = await adminRequest.delete(`/api/turbines/${created.id}`);
    expect(delRes.status()).toBe(200);
    // Confirm gone
    expect((await adminRequest.get(`/api/turbines/${created.id}`)).status()).toBe(404);
  });

  // -------------------------------------------------------------------------
  // TC-008-NULL Explicit null values on turbine fields
  // -------------------------------------------------------------------------

  test('TC-008-NULL Explicit null on required fields returns 400; null on optional accepted @regression', async ({ adminRequest }) => {
    // null name — 400
    const nullNameRes = await adminRequest.post('/api/turbines', {
      data: { name: null, mwRating: 2.5 },
    });
    expect(nullNameRes.status()).toBe(400);
    expect((await nullNameRes.json()).statusCode).toBe(400);
    expect((await nullNameRes.json()).message).toBeTruthy();

    // null mwRating — optional field (Float? in schema) — 201 accepted
    const nullMwRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-NullMw-${Date.now()}`, mwRating: null },
    });
    expect(nullMwRes.status()).toBe(201);
    turbineIds.push((await nullMwRes.json()).id);

    // null manufacturer (optional field) — 201 accepted
    const nullMfrRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-NullMfr-${Date.now()}`, mwRating: 2.5, manufacturer: null },
    });
    expect(nullMfrRes.status()).toBe(201);
    turbineIds.push((await nullMfrRes.json()).id);
  });

  // -------------------------------------------------------------------------
  // TC-079 Turbine name boundary — 1 char accepted; 1000 chars document missing @MaxLength
  // -------------------------------------------------------------------------

  test('TC-079 Turbine name boundary — 1 character accepted; 1000 characters accepted due to no @MaxLength @regression', async ({ adminRequest }) => {
    // 1 character name — must be accepted (@IsNotEmpty passes)
    const oneCharRes = await adminRequest.post('/api/turbines', {
      data: { name: 'A' },
    });
    expect(oneCharRes.status()).toBe(201);
    const oneChar = await oneCharRes.json();
    expect(oneChar.name).toBe('A');
    turbineIds.push(oneChar.id);

    // 1000 character name — no @MaxLength on DTO; currently accepted as 201 (expected 400)
    const longName = 'W'.repeat(1000);
    const longRes = await adminRequest.post('/api/turbines', {
      data: { name: longName },
    });
    expect.soft(longRes.status()).toBe(400);
    if (longRes.status() === 201) {
      const longBody = await longRes.json();
      expect(longBody.name).toHaveLength(1000);
      turbineIds.push(longBody.id);
    }
  });

  // -------------------------------------------------------------------------
  // TC-087 DB field round-trip — all turbine fields stored and returned exactly
  // -------------------------------------------------------------------------

  test('TC-087 DB field round-trip — all turbine fields stored and returned exactly as submitted @regression', async ({ adminRequest }) => {
    const payload = { ...fullTurbine(), name: `Round-Trip-${Date.now()}` };

    const createRes = await adminRequest.post('/api/turbines', { data: payload });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    turbineIds.push(created.id);

    // GET by id — assert all fields match submitted values exactly
    const getRes = await adminRequest.get(`/api/turbines/${created.id}`);
    expect(getRes.status()).toBe(200);
    const fetched = await getRes.json();

    expect(fetched.name).toBe(payload.name);
    expect(fetched.manufacturer).toBe(payload.manufacturer);
    expect(fetched.mwRating).toBeCloseTo(payload.mwRating, 5);  // float precision
    expect(fetched.lat).toBeCloseTo(payload.lat, 4);
    expect(fetched.lng).toBeCloseTo(payload.lng, 4);
    expect(fetched.id).toBeTruthy();
    expect(fetched.createdAt).toBeTruthy();
    expect(fetched.updatedAt).toBeTruthy();

    // Confirm round-trip also holds in the list response
    const listRes = await adminRequest.get('/api/turbines');
    expect(listRes.status()).toBe(200);
    const inList = (await listRes.json()).find(/** @param {any} t */ t => t.id === created.id);
    expect(inList).toBeTruthy();
    expect(inList.name).toBe(payload.name);
    expect(inList.manufacturer).toBe(payload.manufacturer);
  });

  // -------------------------------------------------------------------------
  // TC-088 MongoDB audit log silent failure — no error surfaced to caller
  // -------------------------------------------------------------------------

  test.skip('TC-088 MongoDB audit log silent failure — no error surfaced when MongoDB unavailable @regression', async () => {
    // ENVIRONMENT-DEPENDENT: This test requires MongoDB to be stopped/unreachable
    // while PostgreSQL remains running. Not automatable in standard CI without
    // docker-compose network manipulation.
    //
    // Manual reproduction steps:
    //   1. docker compose stop mongo
    //   2. POST /api/inspections with valid turbineId, date, dataSource
    //   3. Assert HTTP 201 — PostgreSQL write succeeds
    //   4. Assert no error about audit log in the response body
    //   5. Check backend logs — assert only a warn-level message from MongoService
    //   6. docker compose start mongo
    //
    // Root cause: mongo.service.ts try/catch swallows the error with logger.warn()
    // Expected: HTTP 201 (PostgreSQL write succeeds; MongoDB failure is silent)
    // Risk: Audit trail silently lost
    //
    // To run manually: comment out test.skip, ensure mongo container is stopped.
  });

  // -------------------------------------------------------------------------
  // Performance
  // -------------------------------------------------------------------------

  test('PERF-TRB GET /api/turbines responds within 500ms @regression', async ({ adminRequest }) => {
    const start = Date.now();
    const res = await adminRequest.get('/api/turbines');
    const elapsed = Date.now() - start;
    expect(res.status()).toBe(200);
    expect(elapsed, `GET /api/turbines took ${elapsed}ms — expected < 500ms`).toBeLessThan(500);
  });
});
