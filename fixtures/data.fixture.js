// @ts-check
'use strict';

const { test: base } = require('@playwright/test');
const {
  loginAndGetToken,
  createTurbine,
  deleteTurbine,
  createInspection,
  deleteInspection,
  createFinding,
} = require('../utils/api-helpers.js');
const { CATEGORY } = require('../utils/constants.js');

/**
 * Extended fixture that provides pre-created test entities (turbine, inspection, finding)
 * via API, with automatic cleanup in afterEach.
 *
 * Usage:
 *   const { test } = require('../fixtures/data.fixture.js');
 *
 *   test('example', async ({ turbine, inspection, adminToken, request }) => {
 *     // turbine and inspection already exist, cleaned up after test
 *   });
 */
const test = base.extend({
  adminToken: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'admin');
    await use(token);
  },

  /** A fresh turbine per test — auto-deleted after */
  turbine: async ({ request, adminToken }, use) => {
    const data = await createTurbine(request, adminToken, {
      name:         `WT-Test-${Date.now()}`,
      manufacturer: 'Vestas',
      mwRating:     3.5,
      lat:          55.6761,
      lng:          12.5683,
    });
    await use(data);
    await deleteTurbine(request, adminToken, data.id);
  },

  /** A fresh inspection on the turbine fixture — auto-deleted after */
  inspection: async ({ request, adminToken, turbine }, use) => {
    // Use a date offset to avoid overlap conflicts when tests run multiple times same day
    const dateStr = new Date(Date.now() - Math.random() * 1000 * 60 * 60 * 24 * 30)
      .toISOString()
      .split('T')[0];
    const data = await createInspection(request, adminToken, {
      turbineId:     turbine.id,
      date:          dateStr,
      inspectorName: 'Test Inspector',
      dataSource:    'DRONE',
      rawPackageUrl: 'https://storage.example.com/test-scan.zip',
    });
    await use(data);
    await deleteInspection(request, adminToken, data.id);
  },

  /** A fresh finding on the inspection fixture — auto-deleted via inspection cascade (or explicit) */
  finding: async ({ request, adminToken, inspection }, use) => {
    const data = await createFinding(request, adminToken, inspection.id, {
      category:      CATEGORY.EROSION,
      severity:      2,
      estimatedCost: 3000,
      notes:         'Minor surface wear on tower blade',
    });
    await use(data);
    // Finding is deleted when inspection is deleted (cascade) — no explicit delete needed
  },
});

const { expect } = base;

module.exports = { test, expect };
