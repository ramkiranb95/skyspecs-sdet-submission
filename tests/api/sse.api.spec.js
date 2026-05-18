// @ts-check
'use strict';

const http  = require('http');
const { test, expect } = require('../../fixtures/api.fixture.js');
const { CATEGORY, API_URL } = require('../../utils/constants.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

// ---------------------------------------------------------------------------
// SSE stream helper — returns a Promise that resolves with the first parsed
// data payload whose event name matches `eventName`, or rejects on timeout.
// ---------------------------------------------------------------------------

/**
 * @param {string} token        Bearer token for Authorization header
 * @param {string} eventName    SSE event: name to match (e.g. 'plan_generated')
 * @param {number} [timeoutMs]
 * @returns {Promise<any>}
 */
function captureSSEEvent(token, eventName, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${API_URL}/api/events`);
    const options = {
      hostname: url.hostname,
      port:     Number(url.port) || 80,
      path:     url.pathname,
      method:   'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:        'text/event-stream',
      },
    };

    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error(`SSE timeout: '${eventName}' not received within ${timeoutMs}ms`));
    }, timeoutMs);

    const req = http.request(options, (res) => {
      /** @type {string} */ let currentEvent = '';
      /** @type {string} */ let buffer = '';

      res.setEncoding('utf8');
      res.on('data', (/** @type {string} */ chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.replace('event:', '').trim();
          } else if (line.startsWith('data:') && currentEvent === eventName) {
            try {
              const payload = JSON.parse(line.replace('data:', '').trim());
              clearTimeout(timer);
              req.destroy();
              resolve(payload);
            } catch {
              // non-JSON data line — keep reading
            }
          } else if (line === '') {
            currentEvent = ''; // reset after blank line (end of SSE message block)
          }
        }
      });

      res.on('error', (err) => { clearTimeout(timer); reject(err); });
    });

    req.on('error', (err) => { clearTimeout(timer); reject(err); });
    req.end();
  });
}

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
      name:         `WT-SSE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
 * @returns {Promise<string>}
 */
async function setupInspection(adminRequest, turbineId) {
  const d = new Date();
  d.setDate(d.getDate() - (Math.floor(Math.random() * 300) + 1));
  const res = await adminRequest.post('/api/inspections', {
    data: {
      turbineId,
      date:          d.toISOString().split('T')[0],
      inspectorName: 'SSE Inspector',
      dataSource:    'DRONE',
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// ---------------------------------------------------------------------------

test.describe('SSE - API', () => {
  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ adminRequest }) => {
    findingIds   = [];
    turbineId    = await setupTurbine(adminRequest);
    inspectionId = await setupInspection(adminRequest, turbineId);
  });

  test.afterEach(async ({ adminRequest }) => {
    for (const id of findingIds) {
      await adminRequest.delete(`/api/findings/${id}`);
    }
    await adminRequest.delete(`/api/inspections/${inspectionId}`);
    await adminRequest.delete(`/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-029
  // -------------------------------------------------------------------------

  test('TC-029 SSE /api/events — event structure and payload on plan generation @regression', async ({ adminRequest, adminToken }) => {
    // Seed a finding so the plan is non-trivial
    const fRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 500, notes: 'SSE probe' },
    });
    expect(fRes.status()).toBe(201);
    findingIds.push((await fRes.json()).id);

    // Start listening before triggering the plan
    const eventPromise = captureSSEEvent(adminToken, 'plan_generated');

    // Trigger plan generation
    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect(planRes.status()).toBe(201);

    const event = await eventPromise;

    // Payload shape from broadcastPlanGenerated() in repair-plans.service.ts: inspectionId, priority, total
    expect(event).toHaveProperty('inspectionId', inspectionId);
    expect(event).toHaveProperty('priority');
    expect(event).toHaveProperty('total'); // field is `total` not `totalEstimatedCost` per service source
  });

  // -------------------------------------------------------------------------
  // TC-030
  // -------------------------------------------------------------------------

  test('TC-030 SSE /api/events — unauthenticated access returns 401 @regression', async () => {
    // Must use http.request — Playwright request.get() keeps SSE connection open indefinitely
    // SSE endpoint has no auth guard; expected 401, actual 200 (stream opens without auth)
    await new Promise((resolve, reject) => {
      const url = new URL(`${API_URL}/api/events`);
      const req = require('http').request(
        {
          hostname: url.hostname,
          port:     Number(url.port) || 80,
          path:     url.pathname,
          method:   'GET',
          headers:  { Accept: 'text/event-stream' },
        },
        (res) => {
          req.destroy();
          try {
            expect(res.statusCode).toBe(401);
            resolve(undefined);
          } catch (e) {
            reject(e);
          }
        },
      );
      req.on('error', reject);
      req.end();
    });
  });

  // -------------------------------------------------------------------------
  // TC-103
  // -------------------------------------------------------------------------

  test('TC-103 SSE — two simultaneous clients both receive the same plan_generated event @regression', async ({ adminRequest, adminToken, engineerToken }) => {
    const fRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 4, estimatedCost: 800, notes: 'multi-client SSE' },
    });
    expect(fRes.status()).toBe(201);
    findingIds.push((await fRes.json()).id);

    // Two clients listening simultaneously alongside the trigger
    // Server has no event buffer — if connections are not established before broadcast
    // fires, one or both clients will miss the event and this test will time out
    const [event1, event2] = await Promise.all([
      captureSSEEvent(adminToken,    'plan_generated'),
      captureSSEEvent(engineerToken, 'plan_generated'),
      adminRequest.post(`/api/repair-plans/${inspectionId}/generate`).then(r => {
        expect(r.status()).toBe(201);
      }),
    ]);

    // Both clients receive identical inspectionId
    expect(event1.inspectionId).toBe(inspectionId);
    expect(event2.inspectionId).toBe(inspectionId);
    expect(event1.priority).toBe(event2.priority);
  });

  // -------------------------------------------------------------------------
  // TC-114
  // -------------------------------------------------------------------------

  test('TC-114 SSE reconnect — client disconnects and reconnects; new events delivered after reconnect @regression', async ({ adminRequest, adminToken }) => {
    const fRes = await adminRequest.post(`/api/inspections/${inspectionId}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 2, estimatedCost: 300, notes: 'reconnect probe' },
    });
    expect(fRes.status()).toBe(201);
    findingIds.push((await fRes.json()).id);

    // First connection: receive event, then disconnect
    const event1 = await Promise.race([
      captureSSEEvent(adminToken, 'plan_generated'),
      adminRequest.post(`/api/repair-plans/${inspectionId}/generate`).then(r => {
        expect(r.status()).toBe(201);
        return null;
      }),
    ]);
    expect(event1).not.toBeNull();

    // Second inspection for reconnect test (same turbine, different date)
    const inspectionId2 = await setupInspection(adminRequest, turbineId);
    const fRes2 = await adminRequest.post(`/api/inspections/${inspectionId2}/findings`, {
      data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 400, notes: 'reconnect second event' },
    });
    expect(fRes2.status()).toBe(201);
    findingIds.push((await fRes2.json()).id);

    // Reconnect and verify new event is delivered
    const event2 = await Promise.race([
      captureSSEEvent(adminToken, 'plan_generated'),
      adminRequest.post(`/api/repair-plans/${inspectionId2}/generate`).then(r => {
        expect(r.status()).toBe(201);
        return null;
      }),
    ]);
    expect(event2).not.toBeNull();
    // @ts-ignore
    expect(event2.inspectionId).toBe(inspectionId2);

    // Cleanup sub-inspection
    await adminRequest.delete(`/api/inspections/${inspectionId2}`);
  });
});
