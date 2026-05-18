// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { API_URL }      = require('../../utils/constants.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

test.describe('Security - API', () => {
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
  // TC-004 JWT algorithm confusion and wrong secret rejected
  // -------------------------------------------------------------------------

  test('TC-004 JWT algorithm confusion and wrong secret both rejected on protected routes @regression', async ({ request }) => {
    // alg:none token — header.payload.empty-sig
    const header  = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'admin@example.com', role: 'ADMIN', iat: Math.floor(Date.now() / 1000) })).toString('base64url');
    const noneToken = `${header}.${payload}.`;

    const res1 = await request.get(`${API_URL}/api/turbines`, {
      headers: { Authorization: `Bearer ${noneToken}` },
    });
    expect(res1.status()).toBe(401);
    const body1 = await res1.json();
    expect(body1.statusCode).toBe(401);
    expect(body1.message).toBeTruthy();

    // Token signed with wrong secret — hand-crafted, no ESM library
    const hsHeader  = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const hsPayload = Buffer.from(JSON.stringify({ sub: 'admin@example.com', role: 'ADMIN', iat: Math.floor(Date.now() / 1000) })).toString('base64url');
    const fakeSig   = Buffer.from('thisisnotavalidsignatureforthissecret').toString('base64url');
    const wrongSecretToken = `${hsHeader}.${hsPayload}.${fakeSig}`;

    const res2 = await request.get(`${API_URL}/api/turbines`, {
      headers: { Authorization: `Bearer ${wrongSecretToken}` },
    });
    expect(res2.status()).toBe(401);
    const body2 = await res2.json();
    expect(body2.statusCode).toBe(401);
    expect(body2.message).toBeTruthy();

    // Malformed string as Bearer
    const res3 = await request.get(`${API_URL}/api/turbines`, {
      headers: { Authorization: 'Bearer notavalidtoken' },
    });
    expect(res3.status()).toBe(401);
    const body3 = await res3.json();
    expect(body3.statusCode).toBe(401);
    expect(body3.message).toBeTruthy();

    // No Authorization header
    const res4 = await request.get(`${API_URL}/api/turbines`);
    expect(res4.status()).toBe(401);
    const body4 = await res4.json();
    expect(body4.statusCode).toBe(401);
    expect(body4.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-028 Unauthenticated requests to all protected routes return 401
  // -------------------------------------------------------------------------

  test('TC-028 Unauthenticated requests to all protected routes return 401 @regression', async ({ request }) => {
    const protectedRoutes = [
      { method: 'get',    path: '/api/turbines' },
      { method: 'get',    path: '/api/inspections' },
      { method: 'get',    path: '/api/repair-plans/some-id' },
      { method: 'post',   path: '/api/turbines' },
      { method: 'post',   path: '/api/inspections' },
      { method: 'delete', path: '/api/turbines/some-id' },
    ];

    for (const { method, path } of protectedRoutes) {
      /** @type {import('@playwright/test').APIResponse} */
      let res;
      if (method === 'get') {
        res = await request.get(`${API_URL}${path}`);
      } else if (method === 'post') {
        res = await request.post(`${API_URL}${path}`, { data: {} });
      } else {
        res = await request.delete(`${API_URL}${path}`);
      }
      expect(res.status(), `${method.toUpperCase()} ${path} without token`).toBe(401);
      const body = await res.json();
      expect(body.statusCode, `${path} error body statusCode`).toBe(401);
      expect(body.message,    `${path} error body message`).toBeTruthy();
    }
  });

  // -------------------------------------------------------------------------
  // TC-038 SQL injection in login body and turbine name handled safely
  // -------------------------------------------------------------------------

  test('TC-038 SQL injection in login body and turbine name handled safely @regression', async ({ request, adminRequest }) => {
    // SQL injection in login — must not return 500 or leak DB error text
    const loginRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: "' OR '1'='1", password: "' OR '1'='1" },
    });
    expect(loginRes.status()).toBe(400); // DTO validation rejects malformed email before auth logic
    expect(loginRes.status()).not.toBe(500);
    const loginBody = await loginRes.json();
    expect(loginBody.message).toBeTruthy();
    expect(JSON.stringify(loginBody)).not.toMatch(/sql|syntax|database|ORM|prisma/i);

    // SQL injection in turbine name — ORM parameterises; no 500
    const turbineRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-'; DROP TABLE turbines; --` },
    });
    expect(turbineRes.status()).toBe(201);
    expect(turbineRes.status()).not.toBe(500);
    if (turbineRes.status() === 201) turbineIds.push((await turbineRes.json()).id);

    // GET /api/turbines must still return 200 — table not dropped
    const listRes = await adminRequest.get('/api/turbines');
    expect(listRes.status()).toBe(200);
    expect(Array.isArray(await listRes.json())).toBe(true);
  });

  // -------------------------------------------------------------------------
  // TC-039 XSS payload in finding notes stored as plain text; not executed
  // -------------------------------------------------------------------------

  test('TC-039 XSS payload in finding notes stored as plain text; not executed @regression', async ({ adminRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-XSS-${Date.now()}` },
    });
    expect(tRes.status()).toBe(201);
    turbineIds.push((await tRes.json()).id);

    const d = new Date();
    d.setDate(d.getDate() - 10);
    const iRes = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIds[0], date: d.toISOString().split('T')[0], inspectorName: 'XSS Test', dataSource: 'DRONE' },
    });
    expect(iRes.status()).toBe(201);
    inspectionIds.push((await iRes.json()).id);

    const xssPayload = '<script>alert(1)</script>';
    const fRes = await adminRequest.post(`/api/inspections/${inspectionIds[0]}/findings`, {
      data: { category: 'EROSION', severity: 2, estimatedCost: 100, notes: xssPayload },
    });
    expect(fRes.status()).toBe(201);
    const finding = await fRes.json();
    findingIds.push(finding.id);

    // Notes stored verbatim — not sanitised or executed
    expect(finding.notes).toBe(xssPayload);

    // Round-trip: GET confirms the raw string persists unchanged
    const getRes = await adminRequest.get(`/api/inspections/${inspectionIds[0]}/findings`);
    expect(getRes.status()).toBe(200);
    const findings = await getRes.json();
    const stored = findings.find(/** @param {any} f */ f => f.id === finding.id);
    expect(stored.notes).toBe(xssPayload);
  });

  // -------------------------------------------------------------------------
  // TC-040 Mass assignment — extra fields rejected (forbidNonWhitelisted)
  // -------------------------------------------------------------------------

  test('TC-040 Mass assignment — extra fields on create rejected with 400 @regression', async ({ adminRequest }) => {
    const res = await adminRequest.post('/api/turbines', {
      data: {
        name:         `WT-MASS-${Date.now()}`,
        role:         'ADMIN',
        isAdmin:      true,
        passwordHash: 'injected-hash',
      },
    });
    // ValidationPipe forbidNonWhitelisted:true rejects unknown fields with 400
    // TC-040 original expected 201 (stripped) — actual is 400 (rejected).
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.statusCode).toBe(400);
    expect(body.message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-041 rawPackageUrl accepts invalid URL — no @IsUrl validation
  // -------------------------------------------------------------------------

  test('TC-041 rawPackageUrl accepts invalid URL — no server-side validation @regression', async ({ adminRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-URL-${Date.now()}` },
    });
    expect(tRes.status()).toBe(201);
    turbineIds.push((await tRes.json()).id);

    const d = new Date();
    d.setDate(d.getDate() - 5);
    const iRes = await adminRequest.post('/api/inspections', {
      data: {
        turbineId:     turbineIds[0],
        date:          d.toISOString().split('T')[0],
        inspectorName: 'URL Test',
        dataSource:    'DRONE',
        rawPackageUrl: 'not-a-url',   // no @IsUrl() on DTO
      },
    });

    // no @IsUrl() on DTO — currently accepted as 201 (expected 400)
    expect.soft(iRes.status()).toBe(400);
    if (iRes.status() === 201) inspectionIds.push((await iRes.json()).id);
  });

  // -------------------------------------------------------------------------
  // TC-042 Login error message identical for wrong password and non-existent email
  // -------------------------------------------------------------------------

  test('TC-042 Login error message identical for wrong password and non-existent email @regression', async ({ request }) => {
    const wrongPasswordRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'wrongpassword' },
    });
    expect(wrongPasswordRes.status()).toBe(401);
    const wrongBody = await wrongPasswordRes.json();
    expect(wrongBody.statusCode).toBe(401);
    expect(wrongBody.message).toBeTruthy();

    const nonExistentRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'ghost@example.com', password: 'anypassword' },
    });
    expect(nonExistentRes.status()).toBe(401);
    const nonExistBody = await nonExistentRes.json();
    expect(nonExistBody.statusCode).toBe(401);
    expect(nonExistBody.message).toBeTruthy();

    // Identical message — prevents user enumeration
    expect(wrongBody.message).toBe(nonExistBody.message);
  });

  // -------------------------------------------------------------------------
  // TC-043 Server not fingerprinted — X-Powered-By absent
  // -------------------------------------------------------------------------

  test('TC-043 Server not fingerprinted — X-Powered-By absent from response headers @regression', async ({ request }) => {
    const res = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'admin123' },
    });
    expect.soft(res.status()).toBe(200);

    const poweredBy = res.headers()['x-powered-by'];
    expect(poweredBy, 'X-Powered-By header must not be present').toBeUndefined();
  });

  // -------------------------------------------------------------------------
  // TC-045 Security response headers — X-Content-Type-Options; X-Frame-Options; CORS
  // -------------------------------------------------------------------------

  test('TC-045 Security response headers — X-Content-Type-Options; X-Frame-Options; CORS origin @regression', async ({ request }) => {
    const res = await request.get(`${API_URL}/api/turbines`, {
      headers: { Origin: 'http://evil.example.com' },
    });
    // Endpoint is protected — will return 401; headers still present on the response
    const headers = res.headers();

    // X-Content-Type-Options: nosniff — prevents MIME sniffing attacks
    expect(
      headers['x-content-type-options'],
      'X-Content-Type-Options: nosniff must be set',
    ).toBe('nosniff');

    // X-Frame-Options — prevents clickjacking
    const xfo = headers['x-frame-options'];
    expect(
      xfo === 'DENY' || xfo === 'SAMEORIGIN',
      `X-Frame-Options must be DENY or SAMEORIGIN — received: ${xfo}`,
    ).toBe(true);

    // CORS — Access-Control-Allow-Origin must not be wildcard (*) on an authenticated endpoint
    const acao = headers['access-control-allow-origin'];
    expect(
      acao !== '*',
      `Access-Control-Allow-Origin must not be wildcard on authenticated endpoints — received: ${acao}`,
    ).toBe(true);
  });

  // -------------------------------------------------------------------------
  // TC-044 NoSQL injection in finding notes — plain text; no crash
  // -------------------------------------------------------------------------

  test('TC-044 NoSQL injection in finding notes — treated as plain text; no crash @regression', async ({ adminRequest }) => {
    const tRes = await adminRequest.post('/api/turbines', {
      data: { name: `WT-NOSQL-${Date.now()}` },
    });
    expect(tRes.status()).toBe(201);
    turbineIds.push((await tRes.json()).id);

    const d = new Date();
    d.setDate(d.getDate() - 7);
    const iRes = await adminRequest.post('/api/inspections', {
      data: { turbineId: turbineIds[0], date: d.toISOString().split('T')[0], inspectorName: 'NoSQL Test', dataSource: 'DRONE' },
    });
    expect(iRes.status()).toBe(201);
    inspectionIds.push((await iRes.json()).id);

    const nosqlPayload = '{ "$gt": "" }';
    const fRes = await adminRequest.post(`/api/inspections/${inspectionIds[0]}/findings`, {
      data: { category: 'EROSION', severity: 2, estimatedCost: 100, notes: nosqlPayload },
    });
    // NoSQL payload treated as plain string — must not crash (500)
    expect(fRes.status()).toBe(201);
    const nosqlBody = await fRes.json();
    findingIds.push(nosqlBody.id);
    expect(nosqlBody.notes).toBe(nosqlPayload);
  });
});
