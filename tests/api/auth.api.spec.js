// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { API_URL } = require('../../utils/constants.js');
const { AuthResponseSchema } = require('../../test-data/schemas.js');

test.describe('Auth - API', () => {

  // -------------------------------------------------------------------------
  // TC-001 All three roles login and receive a valid JWT with safe user object
  // -------------------------------------------------------------------------

  test('TC-001 All three roles login return valid JWT; user object contains only safe fields @smoke @regression', async ({ request }) => {
    // Admin login
    const adminRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'admin123' },
    });
    expect.soft(adminRes.status()).toBe(200);
    const adminBody = await adminRes.json();
    AuthResponseSchema.parse(adminBody); // shape + .strict() catches leaked password/passwordHash fields
    expect(adminBody.access_token.split('.').length).toBe(3); // JWT structure: header.payload.sig
    expect(adminBody.user.role).toBe('ADMIN');

    // Engineer login
    const engRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'eng@example.com', password: 'engineer123' },
    });
    expect.soft(engRes.status()).toBe(200);
    const engBody = await engRes.json();
    AuthResponseSchema.parse(engBody);
    expect(engBody.access_token.split('.').length).toBe(3);
    expect(engBody.user.role).toBe('ENGINEER');

    // Viewer login
    const viewerRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'viewer@example.com', password: 'viewer123' },
    });
    expect.soft(viewerRes.status()).toBe(200);
    const viewerBody = await viewerRes.json();
    AuthResponseSchema.parse(viewerBody);
    expect(viewerBody.access_token.split('.').length).toBe(3);
    expect(viewerBody.user.role).toBe('VIEWER');
  });

  // -------------------------------------------------------------------------
  // TC-002 Invalid credentials return 401 with no token and no user enumeration
  // -------------------------------------------------------------------------

  test('TC-002 Invalid credentials return 401 with no token; error message identical for wrong password and non-existent email @smoke @regression', async ({ request }) => {
    // Wrong password
    const wrongPassRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'wrongpassword' },
    });
    expect(wrongPassRes.status()).toBe(401);
    const wrongPassBody = await wrongPassRes.json();
    expect(wrongPassBody.statusCode).toBe(401);
    expect(wrongPassBody.message).toBeTruthy();
    expect(wrongPassBody.access_token).toBeUndefined();

    // Non-existent email
    const noUserRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'ghost@example.com', password: 'anypassword' },
    });
    expect(noUserRes.status()).toBe(401);
    const noUserBody = await noUserRes.json();
    expect(noUserBody.statusCode).toBe(401);
    expect(noUserBody.message).toBeTruthy();
    expect(noUserBody.access_token).toBeUndefined();

    // Identical message — prevents user enumeration
    expect(wrongPassBody.message).toBe(noUserBody.message);
  });

  // -------------------------------------------------------------------------
  // TC-003 Missing and malformed login fields return 400
  // -------------------------------------------------------------------------

  test('TC-003 Missing and malformed login fields return 400; no token issued @regression', async ({ request }) => {
    // Missing password
    const noPassRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com' },
    });
    expect(noPassRes.status()).toBe(400);
    const noPassBody = await noPassRes.json();
    expect(noPassBody.statusCode).toBe(400);
    expect(noPassBody.message).toBeTruthy();

    // Missing email
    const noEmailRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { password: 'admin123' },
    });
    expect(noEmailRes.status()).toBe(400);
    const noEmailBody = await noEmailRes.json();
    expect(noEmailBody.statusCode).toBe(400);
    expect(noEmailBody.message).toBeTruthy();

    // Empty body
    const emptyRes = await request.post(`${API_URL}/api/auth/login`, { data: {} });
    expect(emptyRes.status()).toBe(400);
    const emptyBody = await emptyRes.json();
    expect(emptyBody.statusCode).toBe(400);
    expect(emptyBody.message).toBeTruthy();

    // Invalid email format
    const badEmailRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'notanemail', password: 'admin123' },
    });
    expect(badEmailRes.status()).toBe(400);
    const badEmailBody = await badEmailRes.json();
    expect(badEmailBody.statusCode).toBe(400);
    expect(badEmailBody.message).toBeTruthy();

    // Whitespace-only email
    const wsEmailRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: '   ', password: 'admin123' },
    });
    expect(wsEmailRes.status()).toBe(400);
    const wsEmailBody = await wsEmailRes.json();
    expect(wsEmailBody.statusCode).toBe(400);
    expect(wsEmailBody.message).toBeTruthy();

    // Password exactly 5 chars — below @MinLength(6)
    const shortPassRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'abc12' },
    });
    expect(shortPassRes.status()).toBe(400);
    const shortPassBody = await shortPassRes.json();
    expect(shortPassBody.statusCode).toBe(400);
    expect(shortPassBody.message).toBeTruthy();

    // Password exactly 6 chars — at boundary; passes validation (may still 401)
    const boundaryRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@example.com', password: 'admin1' },
    });
    expect(boundaryRes.status()).not.toBe(400); // validation passes; 401 from wrong credentials is OK
  });

  // -------------------------------------------------------------------------
  // TC-004 JWT algorithm confusion and wrong secret both rejected on protected routes
  // -------------------------------------------------------------------------

  test('TC-004 JWT algorithm confusion and wrong secret both rejected on protected routes @regression', async ({ request }) => {
    // alg:none token
    const noneHeader  = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const nonePayload = Buffer.from(JSON.stringify({ sub: 'admin@example.com', role: 'ADMIN', iat: Math.floor(Date.now() / 1000) })).toString('base64url');
    const noneToken   = `${noneHeader}.${nonePayload}.`;

    const res1 = await request.get(`${API_URL}/api/turbines`, {
      headers: { Authorization: `Bearer ${noneToken}` },
    });
    expect(res1.status()).toBe(401);
    const body1 = await res1.json();
    expect(body1.statusCode).toBe(401);
    expect(body1.message).toBeTruthy();

    // HS256 signed with wrong secret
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
  // TC-005 Two parallel sessions for same user are both valid simultaneously
  // -------------------------------------------------------------------------

  test('TC-005 Two parallel sessions for same user both valid simultaneously @regression', async ({ request }) => {
    const [r1, r2] = await Promise.all([
      request.post(`${API_URL}/api/auth/login`, { data: { email: 'admin@example.com', password: 'admin123' } }),
      request.post(`${API_URL}/api/auth/login`, { data: { email: 'admin@example.com', password: 'admin123' } }),
    ]);
    expect.soft(r1.status()).toBe(200);
    expect.soft(r2.status()).toBe(200);
    const tokenA = (await r1.json()).access_token;
    const tokenB = (await r2.json()).access_token;

    const [resA, resB] = await Promise.all([
      request.get(`${API_URL}/api/turbines`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      request.get(`${API_URL}/api/turbines`, { headers: { Authorization: `Bearer ${tokenB}` } }),
    ]);
    expect(resA.status()).toBe(200);
    expect(resB.status()).toBe(200);
  });

  // -------------------------------------------------------------------------
  // Additional: valid JWT on protected route; SQL injection in login; health endpoint
  // -------------------------------------------------------------------------

  test('AUTH-PROTECTED valid JWT on protected route returns 200 @smoke @regression', async ({ adminRequest }) => {
    const res = await adminRequest.get('/api/turbines');
    expect(res.status()).toBe(200);
  });

  test('AUTH-SQL-INJECT SQL injection in login body handled safely — no 500; no DB error leak @regression', async ({ request }) => {
    const res = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: "' OR 1=1 --", password: 'anything' },
    });
    expect(res.status()).toBe(400); // DTO validation rejects malformed email before auth logic — 400 is correct
    const text = await res.text();
    expect(text).not.toMatch(/sql|syntax|database/i);
  });

  test('HEALTH-001 GET /api/healthz returns 200 without auth @regression', async ({ request }) => {
    const res = await request.get(`${API_URL}/api/healthz`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status ?? body.ok).toBeTruthy();
  });
});
