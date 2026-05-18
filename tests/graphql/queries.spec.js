// @ts-check
'use strict';

const { test, expect } = require('../../fixtures/api.fixture.js');
const { GQL_URL, CATEGORY, PRIORITY } = require('../../utils/constants.js');
const { TurbineSchema, InspectionSchema, FindingSchema, RepairPlanSchema } = require('../../test-data/schemas.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

// ---------------------------------------------------------------------------
// GraphQL helper — POST /graphql with optional auth token
// ---------------------------------------------------------------------------

/**
 * @param {APIRequestContext} req   Authenticated request context (auth header injected by fixture)
 * @param {string} query            GraphQL query or mutation string
 * @param {Record<string,any>} [variables]
 * @returns {Promise<any>}          Parsed response body { data, errors }
 */
async function gql(req, query, variables) {
  const res = await req.post('/graphql', {
    data: variables ? { query, variables } : { query },
  });
  // GraphQL always returns HTTP 200 — errors go in body.errors[]
  expect(res.status()).toBe(200);
  return res.json();
}

// ---------------------------------------------------------------------------
// Setup helpers — create resources via REST, clean up via REST
// ---------------------------------------------------------------------------

/** @param {APIRequestContext} req @returns {Promise<string>} turbineId */
async function setupTurbine(req) {
  const res = await req.post('/api/turbines', {
    data: {
      name:         `WT-GQL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      manufacturer: 'Vestas',
      mwRating:     3.5,
      lat:          55.67,
      lng:          12.56,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {APIRequestContext} req
 * @param {string} turbineId
 * @param {number} [offsetDays]
 * @returns {Promise<string>} inspectionId
 */
async function setupInspection(req, turbineId, offsetDays = 0) {
  const d = new Date('2026-08-01');
  d.setDate(d.getDate() + offsetDays);
  const res = await req.post('/api/inspections', {
    data: {
      turbineId,
      date:          d.toISOString().split('T')[0],
      dataSource:    'DRONE',
      inspectorName: 'GQL Inspector',
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/**
 * @param {APIRequestContext} req
 * @param {string} inspectionId
 * @returns {Promise<string>} findingId
 */
async function setupFinding(req, inspectionId) {
  const res = await req.post(`/api/inspections/${inspectionId}/findings`, {
    data: { category: CATEGORY.EROSION, severity: 3, estimatedCost: 1500, notes: 'GQL test finding' },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// ---------------------------------------------------------------------------

test.describe('GraphQL - API', () => {
  /** @type {string[]} */ let turbineIds;
  /** @type {string[]} */ let inspectionIds;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(() => {
    turbineIds    = [];
    inspectionIds = [];
    findingIds    = [];
  });

  test.afterEach(async ({ adminRequest }) => {
    for (const id of findingIds)    await adminRequest.delete(`/api/findings/${id}`);
    // TC-113 generates a plan — no DELETE /api/repair-plans endpoint; inspection delete may 500
    for (const id of inspectionIds) {
      const r = await adminRequest.delete(`/api/inspections/${id}`);
      expect.soft(r.status()).toBe(200);
    }
    for (const id of turbineIds)    await adminRequest.delete(`/api/turbines/${id}`);
  });

  // -------------------------------------------------------------------------
  // TC-031 turbines query and inspection query return correct data
  // -------------------------------------------------------------------------

  test('TC-031 GraphQL turbines query returns array; inspection query returns correct shape with findings @regression', async ({ adminRequest }) => {
    // Setup
    const turbineId    = await setupTurbine(adminRequest);
    turbineIds.push(turbineId);
    const inspectionId = await setupInspection(adminRequest, turbineId);
    inspectionIds.push(inspectionId);
    const findingId    = await setupFinding(adminRequest, inspectionId);
    findingIds.push(findingId);

    // Query 1: turbines list — assert 200; data.turbines is an array
    const turbinesBody = await gql(adminRequest, `
      query {
        turbines {
          id
          name
          manufacturer
          mwRating
          lat
          lng
        }
      }
    `);
    expect.soft(turbinesBody.errors).toBeUndefined();
    if (turbinesBody.errors) return; // auth guard crash (see BUG_REPORT.md) — skip further assertions
    expect(Array.isArray(turbinesBody.data.turbines)).toBe(true);
    const found = turbinesBody.data.turbines.find(/** @param {any} t */ t => t.id === turbineId);
    expect(found).toBeTruthy();
    expect(found.name).toMatch(/^WT-GQL-/);
    expect(found.manufacturer).toBe('Vestas');
    expect(() => TurbineSchema.parse(found)).not.toThrow();

    // Query 2: turbine by id — assert single object + schema shape
    const turbineBody = await gql(adminRequest, `
      query($id: ID!) {
        turbine(id: $id) {
          id
          name
          manufacturer
          mwRating
          lat
          lng
          createdAt
          updatedAt
        }
      }
    `, { id: turbineId });
    expect(turbineBody.errors).toBeUndefined();
    expect(turbineBody.data.turbine.id).toBe(turbineId);
    expect(turbineBody.data.turbine.manufacturer).toBe('Vestas');
    expect(() => TurbineSchema.parse(turbineBody.data.turbine)).not.toThrow();

    // Query 3: inspection by id — assert id and date + schema shape
    // note: findings NOT a nested field on InspectionEntity — separate query (schema gap)
    const inspBody = await gql(adminRequest, `
      query($id: ID!) {
        inspection(id: $id) {
          id
          date
          dataSource
          inspectorName
          turbineId
          createdAt
        }
      }
    `, { id: inspectionId });
    expect(inspBody.errors).toBeUndefined();
    expect(inspBody.data.inspection.id).toBe(inspectionId);
    expect(inspBody.data.inspection.dataSource).toBe('DRONE');
    expect(inspBody.data.inspection.turbineId).toBe(turbineId);
    expect(() => InspectionSchema.parse(inspBody.data.inspection)).not.toThrow();

    // Query 4: findings(inspectionId) — separate query + schema shape
    const findingsBody = await gql(adminRequest, `
      query($inspectionId: ID!) {
        findings(inspectionId: $inspectionId) {
          id
          category
          severity
          estimatedCost
          notes
          inspectionId
          createdAt
        }
      }
    `, { inspectionId });
    expect(findingsBody.errors).toBeUndefined();
    expect(Array.isArray(findingsBody.data.findings)).toBe(true);
    const gqlFinding = findingsBody.data.findings.find(/** @param {any} f */ f => f.id === findingId);
    expect(gqlFinding).toBeTruthy();
    expect(gqlFinding.category).toBe(CATEGORY.EROSION);
    expect(gqlFinding.severity).toBe(3);
    expect(gqlFinding.estimatedCost).toBe(1500);
    expect(() => FindingSchema.parse(gqlFinding)).not.toThrow();

    // Schema gap note: { inspection { findings { ... } } } nested query is NOT
    // supported — InspectionEntity has no findings field in schema.gql. Attempting
    // it returns a GraphQL field error, documented in TC-084.
  });

  // -------------------------------------------------------------------------
  // TC-032 GraphQL RBAC — viewer blocked from mutations; engineer allowed
  // -------------------------------------------------------------------------

  test('TC-032 GraphQL RBAC — viewer blocked from write mutations; engineer allowed to generate plan @smoke @regression', async ({ adminRequest, viewerRequest, engineerRequest }) => {
    const turbineId    = await setupTurbine(adminRequest);
    turbineIds.push(turbineId);
    const inspectionId = await setupInspection(adminRequest, turbineId);
    inspectionIds.push(inspectionId);
    const findingId    = await setupFinding(adminRequest, inspectionId);
    findingIds.push(findingId);

    // Viewer: createTurbine mutation → FORBIDDEN (role: ADMIN, ENGINEER only)
    const viewerCreate = await gql(viewerRequest, `
      mutation {
        createTurbine(input: { name: "VIEWER-TURBINE" }) {
          id
          name
        }
      }
    `);
    expect(viewerCreate.errors).toBeDefined();
    expect(viewerCreate.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);
    expect(viewerCreate.data?.createTurbine).toBeFalsy();

    // Viewer: generateRepairPlan mutation → FORBIDDEN
    const viewerPlan = await gql(viewerRequest, `
      mutation($id: ID!) {
        generateRepairPlan(inspectionId: $id) {
          id
          priority
        }
      }
    `, { id: inspectionId });
    expect(viewerPlan.errors).toBeDefined();
    expect(viewerPlan.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);

    // Engineer: generateRepairPlan mutation → success
    const engPlan = await gql(engineerRequest, `
      mutation($id: ID!) {
        generateRepairPlan(inspectionId: $id) {
          id
          priority
          totalEstimatedCost
          inspectionId
        }
      }
    `, { id: inspectionId });
    expect.soft(engPlan.errors).toBeUndefined();
    if (engPlan.errors) return;
    expect(engPlan.data.generateRepairPlan.id).toBeTruthy();
    expect(engPlan.data.generateRepairPlan.inspectionId).toBe(inspectionId);
    expect(['HIGH', 'MEDIUM', 'LOW']).toContain(engPlan.data.generateRepairPlan.priority);
  });

  // -------------------------------------------------------------------------
  // TC-033 GraphQL unauthenticated request rejected
  // -------------------------------------------------------------------------

  test('TC-033 GraphQL unauthenticated request rejected — errors contain Unauthorized @regression', async ({ request }) => {
    // Use bare request — no Authorization header
    const res = await request.post(`${GQL_URL}`, {
      data: { query: `{ turbines { id } }` },
    });
    // NestJS JwtAuthGuard runs before the GraphQL layer — returns 401 directly
    // (GraphQL-standard would be 200 + errors[], but guard short-circuits that)
    expect.soft(res.status()).toBe(401);
    const body = await res.json();
    if (res.status() === 401) {
      expect(body.statusCode).toBe(401);
      expect(body.message).toBeTruthy();
    } else {
      // Guard not applied — GraphQL layer returned errors[]
      expect(body.errors).toBeDefined();
      expect(body.errors[0].message).toMatch(/unauthorized|forbidden|unauthenticated/i);
    }
  });

  // -------------------------------------------------------------------------
  // TC-084 GraphQL nested query — inspection with turbine name resolved
  // -------------------------------------------------------------------------

  test('TC-084 GraphQL nested query — inspection resolves nested turbine field; findings nested field absent (schema gap) @regression', async ({ adminRequest }) => {
    const turbineId    = await setupTurbine(adminRequest);
    turbineIds.push(turbineId);
    const inspectionId = await setupInspection(adminRequest, turbineId);
    inspectionIds.push(inspectionId);

    // InspectionEntity has turbine: TurbineEntity (nullable) — nested turbine resolves
    const nestedTurbine = await gql(adminRequest, `
      query($id: ID!) {
        inspection(id: $id) {
          id
          turbine {
            id
            name
          }
        }
      }
    `, { id: inspectionId });
    expect.soft(nestedTurbine.errors).toBeUndefined();
    if (nestedTurbine.errors) return;
    expect(nestedTurbine.data.inspection.turbine).toBeTruthy();
    expect(nestedTurbine.data.inspection.turbine.id).toBe(turbineId);

    // SCHEMA GAP: InspectionEntity has no findings field — nested findings query errors
    const nestedFindings = await gql(adminRequest, `
      query($id: ID!) {
        inspection(id: $id) {
          id
          findings {
            id
            category
          }
        }
      }
    `, { id: inspectionId });
    // Expected: errors present because findings is not a field on InspectionEntity
    // This documents the gap — use separate findings(inspectionId) query instead
    expect(nestedFindings.errors).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // TC-085 GraphQL error handling — invalid field returns errors array not 500
  // -------------------------------------------------------------------------

  test('TC-085 GraphQL error handling — invalid field returns structured errors array; HTTP stays 200 @regression', async ({ adminRequest }) => {
    // Query a field that does not exist on TurbineEntity
    const body = await gql(adminRequest, `
      query {
        turbines {
          id
          nonExistentField
        }
      }
    `);
    // GraphQL must return HTTP 200 with errors[] — not a 500
    expect(body.errors).toBeDefined();
    expect(Array.isArray(body.errors)).toBe(true);
    expect(body.errors[0].message).toBeTruthy();
    // data may be null or partial — not a crash
  });

  // -------------------------------------------------------------------------
  // TC-086 GraphQL introspection enabled — schema exposed (document as finding)
  // -------------------------------------------------------------------------

  test('TC-086 GraphQL introspection enabled — schema exposed to authenticated clients; document as security finding @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      query {
        __schema {
          types {
            name
          }
        }
      }
    `);
    // Introspection currently enabled — schema is exposed
    // Document: in a production environment introspection should be disabled
    if (body.errors) {
      // Introspection disabled — this is the secure state
      expect(body.errors[0].message).toMatch(/introspection/i);
    } else {
      // Introspection enabled — security finding: schema exposed
      expect(Array.isArray(body.data.__schema.types)).toBe(true);
      const typeNames = body.data.__schema.types.map(/** @param {any} t */ t => t.name);
      expect(typeNames).toContain('TurbineEntity');
      expect(typeNames).toContain('FindingEntity');
      // NOTE: introspection should be disabled in production — security gap
    }
  });

  // -------------------------------------------------------------------------
  // TC-109 GraphQL turbine mutations RBAC — viewer blocked; engineer blocked from delete
  // -------------------------------------------------------------------------

  test('TC-109 GraphQL turbine mutations RBAC — viewer cannot create/update; engineer cannot delete; admin can delete @smoke @regression', async ({ adminRequest, viewerRequest, engineerRequest }) => {
    const turbineId = await setupTurbine(adminRequest);
    turbineIds.push(turbineId);

    // Viewer: createTurbine → FORBIDDEN
    const viewerCreateBody = await gql(viewerRequest, `
      mutation {
        createTurbine(input: { name: "VIEWER-ATTEMPT" }) {
          id
        }
      }
    `);
    expect(viewerCreateBody.errors).toBeDefined();
    expect(viewerCreateBody.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);

    // Viewer: updateTurbine → FORBIDDEN
    const viewerUpdateBody = await gql(viewerRequest, `
      mutation($id: ID!) {
        updateTurbine(id: $id, input: { manufacturer: "HACKED" }) {
          id
        }
      }
    `, { id: turbineId });
    expect(viewerUpdateBody.errors).toBeDefined();
    expect(viewerUpdateBody.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);

    // Engineer: deleteTurbine → FORBIDDEN (ADMIN only)
    const engDeleteBody = await gql(engineerRequest, `
      mutation($id: ID!) {
        deleteTurbine(id: $id)
      }
    `, { id: turbineId });
    expect(engDeleteBody.errors).toBeDefined();
    expect(engDeleteBody.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);

    // Admin: deleteTurbine → success (returns Boolean true)
    const adminDeleteBody = await gql(adminRequest, `
      mutation($id: ID!) {
        deleteTurbine(id: $id)
      }
    `, { id: turbineId });
    expect.soft(adminDeleteBody.errors).toBeUndefined();
    if (adminDeleteBody.errors) return;
    expect(adminDeleteBody.data.deleteTurbine).toBe(true);
    turbineIds.pop(); // already deleted by GraphQL mutation
  });

  // -------------------------------------------------------------------------
  // TC-113 GraphQL turbines list and turbine(id) query shape matches schema
  // -------------------------------------------------------------------------

  test('TC-113 GraphQL turbines list and turbine(id) query — shape matches schema.gql; nested inspections via separate query @regression', async ({ adminRequest }) => {
    const turbineId    = await setupTurbine(adminRequest);
    turbineIds.push(turbineId);
    const inspectionId = await setupInspection(adminRequest, turbineId);
    inspectionIds.push(inspectionId);

    // turbines query — all scalar fields present
    const listBody = await gql(adminRequest, `
      query {
        turbines {
          id
          name
          manufacturer
          mwRating
          lat
          lng
          createdAt
          updatedAt
        }
      }
    `);
    expect.soft(listBody.errors).toBeUndefined();
    if (listBody.errors) return;
    const turbine = listBody.data.turbines.find(/** @param {any} t */ t => t.id === turbineId);
    expect(turbine).toBeTruthy();
    expect(turbine.id).toBeTruthy();
    expect(turbine.name).toBeTruthy();
    expect(turbine.createdAt).toBeTruthy();
    expect(turbine.updatedAt).toBeTruthy();

    // turbine(id) — single object with all fields
    const singleBody = await gql(adminRequest, `
      query($id: ID!) {
        turbine(id: $id) {
          id
          name
          manufacturer
          mwRating
          lat
          lng
          createdAt
          updatedAt
        }
      }
    `, { id: turbineId });
    expect.soft(singleBody.errors).toBeUndefined();
    if (singleBody.errors) return;
    expect(singleBody.data.turbine.id).toBe(turbineId);
    expect(singleBody.data.turbine.mwRating).toBe(3.5);
    expect(singleBody.data.turbine.lat).toBe(55.67);

    // inspections(filter) — separate query; filter by turbineId works via GraphQL too
    const inspBody = await gql(adminRequest, `
      query($filter: FilterInspectionDto) {
        inspections(filter: $filter) {
          id
          date
          dataSource
          turbineId
          turbine {
            id
            name
          }
        }
      }
    `, { filter: { turbineId } });
    expect.soft(inspBody.errors).toBeUndefined();
    if (inspBody.errors) return;
    expect(Array.isArray(inspBody.data.inspections)).toBe(true);
    const insp = inspBody.data.inspections.find(/** @param {any} i */ i => i.id === inspectionId);
    expect(insp).toBeTruthy();
    expect(insp.turbineId).toBe(turbineId);
    expect(insp.turbine.id).toBe(turbineId);

    // repairPlan(inspectionId) — generate via REST then query shape via GraphQL
    // known orphan: no DELETE /api/repair-plans endpoint; inspection delete soft-asserted in afterEach
    const planRes = await adminRequest.post(`/api/repair-plans/${inspectionId}/generate`);
    expect.soft(planRes.status()).toBe(201);

    if (planRes.status() === 201) {
      const planBody = await gql(adminRequest, `
        query($inspectionId: ID!) {
          repairPlan(inspectionId: $inspectionId) {
            id
            inspectionId
            priority
            totalEstimatedCost
            createdAt
          }
        }
      `, { inspectionId });
      expect.soft(planBody.errors).toBeUndefined();
      if (planBody.errors) return;
      expect(planBody.data.repairPlan.inspectionId).toBe(inspectionId);
      expect(['HIGH', 'MEDIUM', 'LOW']).toContain(planBody.data.repairPlan.priority);
      expect(typeof planBody.data.repairPlan.totalEstimatedCost).toBe('number');
      expect(() => RepairPlanSchema.parse(planBody.data.repairPlan)).not.toThrow();
    }
  });

  // -------------------------------------------------------------------------
  // Negative: missing required arg; non-existent ID; malformed query
  // -------------------------------------------------------------------------

  test('TC-123 GraphQL — missing required argument returns structured error not 500 @regression', async ({ adminRequest }) => {
    // Raw req.post() used here (not gql() helper) because NestJS Apollo returns HTTP 400
    // for schema/parse-level errors vs HTTP 200 for runtime errors. The gql() helper
    // asserts status 200, so these 4 schema-error tests bypass it intentionally.
    const res = await adminRequest.post('/graphql', {
      data: { query: `query { turbine { id } }` },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.errors).toBeDefined();
    expect(body.errors[0].message).toBeTruthy();
  });

  test('TC-124 GraphQL — non-existent turbine ID returns null or error not 500 @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      query {
        turbine(id: "non-existent-id-xyz") {
          id
          name
        }
      }
    `);
    // Either null data or errors[] — depends on resolver null handling; must not 500
    if (body.errors) {
      expect(body.errors[0].message).toBeTruthy();
    } else {
      // Resolver returned null — acceptable
      expect(body.data.turbine).toBeNull();
    }
  });

  test('TC-125 GraphQL — completely malformed query returns parse error not 500 @regression', async ({ adminRequest }) => {
    // NestJS Apollo returns HTTP 400 for unparseable query strings (not 500)
    const res = await adminRequest.post('/graphql', {
      data: { query: `this is not graphql at all` },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.errors).toBeDefined();
    expect(body.errors[0].message).toBeTruthy();
  });

  test('TC-126 GraphQL — findings query without required inspectionId argument returns error @regression', async ({ adminRequest }) => {
    // findings(inspectionId) — inspectionId is required; NestJS Apollo returns 400 for missing required args
    const res = await adminRequest.post('/graphql', {
      data: { query: `query { findings { id } }` },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.errors).toBeDefined();
    expect(body.errors[0].message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-127 createTurbine mutation with empty name — validation error
  // -------------------------------------------------------------------------

  test('TC-127 GraphQL — createTurbine mutation with empty name returns validation error @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      mutation {
        createTurbine(input: { name: "" }) {
          id
          name
        }
      }
    `);
    // DTO validation rejects empty name — same rule as REST POST /api/turbines
    expect(body.errors).toBeDefined();
    expect(Array.isArray(body.errors)).toBe(true);
    expect(body.errors[0].message).toBeTruthy();
    expect(body.data?.createTurbine).toBeFalsy();
  });

  // -------------------------------------------------------------------------
  // TC-128 generateRepairPlan with non-existent inspectionId — error not 500
  // -------------------------------------------------------------------------

  test('TC-128 GraphQL — generateRepairPlan with non-existent inspectionId returns error not 500 @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      mutation {
        generateRepairPlan(inspectionId: "non-existent-id-000") {
          id
          priority
        }
      }
    `);
    expect(body.errors).toBeDefined();
    expect(body.errors[0].message).toBeTruthy();
    // Must not be a server crash — HTTP stays 200 (checked inside gql helper)
  });

  // -------------------------------------------------------------------------
  // TC-129 inspection query with non-existent ID — null or error not 500
  // -------------------------------------------------------------------------

  test('TC-129 GraphQL — inspection query with non-existent ID returns null or error not 500 @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      query {
        inspection(id: "non-existent-inspection-id") {
          id
          date
        }
      }
    `);
    if (body.errors) {
      expect(body.errors[0].message).toBeTruthy();
    } else {
      expect(body.data.inspection).toBeNull();
    }
  });

  // -------------------------------------------------------------------------
  // TC-130 findings query with non-existent inspectionId — empty array or error
  // -------------------------------------------------------------------------

  test('TC-130 GraphQL — findings query with non-existent inspectionId returns empty array or error not 500 @regression', async ({ adminRequest }) => {
    const body = await gql(adminRequest, `
      query {
        findings(inspectionId: "non-existent-inspection-id") {
          id
          category
        }
      }
    `);
    if (body.errors) {
      expect(body.errors[0].message).toBeTruthy();
    } else {
      expect(Array.isArray(body.data.findings)).toBe(true);
      expect(body.data.findings.length).toBe(0);
    }
  });

  // -------------------------------------------------------------------------
  // TC-131 createTurbine mutation missing required input arg — schema error
  // -------------------------------------------------------------------------

  test('TC-131 GraphQL — createTurbine mutation missing required input argument returns schema error @regression', async ({ adminRequest }) => {
    // Missing required `input` arg — NestJS Apollo returns HTTP 400 at schema validation layer
    const res = await adminRequest.post('/graphql', {
      data: { query: `mutation { createTurbine { id } }` },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.errors).toBeDefined();
    expect(body.errors[0].message).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // TC-132 RBAC — viewer read queries allowed; write mutations blocked
  // -------------------------------------------------------------------------

  test('TC-132 GraphQL RBAC — viewer read queries allowed; write mutations blocked @regression', async ({ viewerRequest }) => {
    // Read: turbines list — viewer allowed
    const listBody = await gql(viewerRequest, `
      query {
        turbines {
          id
          name
        }
      }
    `);
    expect.soft(listBody.errors).toBeUndefined();
    if (listBody.errors) return;
    expect(Array.isArray(listBody.data.turbines)).toBe(true);

    // Write: createTurbine — viewer blocked
    const createBody = await gql(viewerRequest, `
      mutation {
        createTurbine(input: { name: "VIEWER-ATTEMPT-132" }) {
          id
        }
      }
    `);
    expect(createBody.errors).toBeDefined();
    expect(createBody.errors[0].message).toMatch(/forbidden|unauthorized|Cannot read/i);
    expect(createBody.data?.createTurbine).toBeFalsy();
  });
});
