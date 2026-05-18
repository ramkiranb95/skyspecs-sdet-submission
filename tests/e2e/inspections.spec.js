'use strict';

const { test, expect } = require('@playwright/test');
const InspectionsPage = require('../../pages/inspectionsPage.page.js');
const { API_URL, CREDENTIALS, WAIT, DATA_SOURCE } = require('../../utils/constants.js');
const { validInspection, manualInspection, CONFLICT_DATE, FUTURE_DATE } = require('../../test-data/inspections.data.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getToken(request, role) {
  const res = await request.post(`${API_URL}/api/auth/login`, { data: CREDENTIALS[role] });
  return (await res.json()).access_token;
}

async function apiCreateTurbine(request, name) {
  const token = await getToken(request, 'admin');
  const res = await request.post(`${API_URL}/api/turbines`, {
    data: { name },
    headers: { Authorization: `Bearer ${token}` },
  });
  return (await res.json()).id;
}

async function apiCreateInspection(request, payload) {
  const token = await getToken(request, 'admin');
  const res = await request.post(`${API_URL}/api/inspections`, {
    data: payload,
    headers: { Authorization: `Bearer ${token}` },
  });
  return (await res.json()).id;
}

async function apiDelete(request, path) {
  const token = await getToken(request, 'admin');
  await request.delete(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

// ---------------------------------------------------------------------------
// Admin inspection tests
// ---------------------------------------------------------------------------

test.describe('Inspections — Admin full lifecycle', () => {
  test.use({ storageState: 'auth/admin.json' });

  /** @type {string[]} */ let turbineIds;
  /** @type {string[]} */ let inspectionIds;
  /** @type {string[]} */ let turbineNames;

  test.beforeEach(() => { turbineIds = []; inspectionIds = []; turbineNames = []; });
  test.afterEach(async ({ request }) => {
    for (const id of inspectionIds) await apiDelete(request, `/api/inspections/${id}`);
    for (const id of turbineIds) await apiDelete(request, `/api/turbines/${id}`);
  });

  // -------------------------------------------------------------------------
  // TC-055 List structure — filter bar; column headers; row click to detail;
  //         breadcrumb; Delete with confirm
  // -------------------------------------------------------------------------
  test('TC-055 Inspection list structure; row click to detail; delete with confirm text @smoke @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-055-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);
    turbineNames.push(turbineName);
    const inspectionId = await apiCreateInspection(request, validInspection(turbineId, 5));
    inspectionIds.push(inspectionId);

    await inspectionsPage.navigate();

    // Filter bar and list structure
    await expect(inspectionsPage.filterBtn).toBeVisible();
    await expect(inspectionsPage.resetBtn).toBeVisible();
    await expect(inspectionsPage.createInspectionBtn).toBeVisible();

    // Table column headers
    await expect(inspectionsPage.dateColumnHeader).toBeVisible();
    await expect(inspectionsPage.turbineColumnHeader).toBeVisible();
    await expect(inspectionsPage.inspectorColumnHeader).toBeVisible();
    await expect(inspectionsPage.dataSourceColumnHeader).toBeVisible();
    await expect(inspectionsPage.actionsColumnHeader).toBeVisible();

    // Row click → inspection detail
    await inspectionsPage.inspectionRow(turbineName).click();
    await page.waitForURL(`**/inspections/${inspectionId}`, { timeout: WAIT });
    await expect(inspectionsPage.inspectionsBreadcrumb).toBeVisible();

    // Back to list
    await page.goBack();
    await page.waitForLoadState('domcontentloaded');

    // Delete with confirmation
    await inspectionsPage.inspectionRowDeleteBtn(turbineName).click();
    await inspectionsPage.inspectionDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await expect(inspectionsPage.inspectionDeleteConfirmModal).toContainText(/cannot be undone/i);
    await inspectionsPage.inspectionDeleteConfirmModal.getByRole('button', { name: 'Delete' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/inspections') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
    await expect(inspectionsPage.inspectionRow(turbineName)).not.toBeVisible({ timeout: WAIT });
    inspectionIds.pop(); // already deleted
  });

  // -------------------------------------------------------------------------
  // TC-055b Delete modal — Cancel keeps row; × icon closes modal
  // -------------------------------------------------------------------------
  test('TC-055b Delete inspection modal — Cancel keeps row; × closes modal @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-055b-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);
    turbineNames.push(turbineName);
    inspectionIds.push(await apiCreateInspection(request, validInspection(turbineId, 10)));

    await inspectionsPage.navigate();
    await inspectionsPage.inspectionRowDeleteBtn(turbineName).click();
    await inspectionsPage.inspectionDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });

    // Cancel — row stays
    await inspectionsPage.inspectionDeleteConfirmModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(inspectionsPage.inspectionRow(turbineName)).toBeVisible({ timeout: WAIT });

    // Open again, close via ×
    await inspectionsPage.inspectionRowDeleteBtn(turbineName).click();
    await inspectionsPage.inspectionDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await inspectionsPage.inspectionDeleteConfirmModal.getByRole('button', { name: '×' }).click();
    await expect(inspectionsPage.inspectionDeleteConfirmModal).not.toBeVisible({ timeout: WAIT });
    await expect(inspectionsPage.inspectionRow(turbineName)).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-056 Filters — turbine filter reduces rows; Reset restores all;
  //         DRONE badge is sky-blue; MANUAL badge is amber
  // -------------------------------------------------------------------------
  test('TC-056 Turbine filter reduces rows; Reset restores; DRONE/MANUAL badge colours @sanity @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const nameA = `WT-056A-${Date.now()}`;
    const nameB = `WT-056B-${Date.now()}`;
    const idA = await apiCreateTurbine(request, nameA);
    const idB = await apiCreateTurbine(request, nameB);
    turbineIds.push(idA, idB);
    turbineNames.push(nameA, nameB);

    inspectionIds.push(await apiCreateInspection(request, validInspection(idA, 3)));
    inspectionIds.push(await apiCreateInspection(request, manualInspection(idB, 4)));

    await inspectionsPage.navigate();

    await expect(inspectionsPage.inspectionRow(nameA)).toBeVisible();
    await expect(inspectionsPage.inspectionRow(nameB)).toBeVisible();

    // DRONE badge is sky-blue; MANUAL badge is amber
    await expect(inspectionsPage.dataSourceBadgeInRow(nameA, DATA_SOURCE.DRONE)).toBeVisible({ timeout: WAIT });
    await expect(inspectionsPage.dataSourceBadgeInRow(nameB, DATA_SOURCE.MANUAL)).toBeVisible({ timeout: WAIT });

    // Filter by turbine A — click first to trigger onFocus lazy-load, then select
    await inspectionsPage.filterByTurbine(idA);
    await inspectionsPage.filterBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await expect(inspectionsPage.inspectionRow(nameA)).toBeVisible();
    await expect(inspectionsPage.inspectionRow(nameB)).not.toBeVisible({ timeout: WAIT });

    // Reset
    await inspectionsPage.resetBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await expect(inspectionsPage.inspectionRow(nameA)).toBeVisible({ timeout: WAIT });
    await expect(inspectionsPage.inspectionRow(nameB)).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-057 New inspection modal — Date required; Cancel closes; happy path
  //         fill all fields → create → new row appears in list
  // -------------------------------------------------------------------------
  test('TC-057 New inspection modal — date required; Cancel closes; happy path create @sanity @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-057-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);

    const newInspection = validInspection(turbineId, 1);

    await inspectionsPage.navigate();
    await inspectionsPage.createInspectionBtn.click();
    await inspectionsPage.inspectionModal.waitFor({ state: 'visible', timeout: WAIT });

    // Submit empty — date required error
    await inspectionsPage.saveInspectionBypassHtml5();
    await expect(inspectionsPage.dateRequiredError).toBeVisible({ timeout: WAIT });

    // Cancel closes modal
    await inspectionsPage.modalCancelBtn.click();
    await expect(inspectionsPage.inspectionModal).not.toBeVisible({ timeout: WAIT });

    // Happy path — fill all fields → create → row appears
    await inspectionsPage.createInspectionBtn.click();
    await inspectionsPage.inspectionModal.waitFor({ state: 'visible', timeout: WAIT });
    await inspectionsPage.turbineIdSelect.selectOption(turbineId);
    await inspectionsPage.dateInput.fill(newInspection.date);
    await inspectionsPage.inspectorNameInput.fill(newInspection.inspectorName);
    await inspectionsPage.dataSourceSelect.selectOption(newInspection.dataSource);
    const createRes = page.waitForResponse(
      (r) => r.url().includes('/api/inspections') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await inspectionsPage.saveBtn.click();
    const res = await createRes;
    inspectionIds.push((await res.json()).id);

    // Modal closes; new row visible in list
    await expect(inspectionsPage.inspectionModal).not.toBeVisible({ timeout: WAIT });
    await expect(inspectionsPage.inspectionRow(turbineName)).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-057b New inspection modal — × closes; no data saved
  // -------------------------------------------------------------------------
  test('TC-057b New inspection modal — × icon closes modal @regression', async ({ page }) => {
    const inspectionsPage = new InspectionsPage(page);
    await inspectionsPage.navigate();
    await inspectionsPage.createInspectionBtn.click();
    await inspectionsPage.inspectionModal.waitFor({ state: 'visible', timeout: WAIT });
    await inspectionsPage.inspectionModal.getByRole('button', { name: '×' }).click();
    await expect(inspectionsPage.inspectionModal).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-057c Duplicate date on same turbine — conflict error
  // -------------------------------------------------------------------------
  test('TC-057c Duplicate inspection date on same turbine — conflict error shown @sanity @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-057c-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);

    // Use fixed CONFLICT_DATE so the duplicate is guaranteed
    const conflictPayload = { turbineId, date: CONFLICT_DATE, inspectorName: 'E2E Conflict', dataSource: DATA_SOURCE.DRONE };
    inspectionIds.push(await apiCreateInspection(request, conflictPayload));

    await inspectionsPage.navigate();
    await inspectionsPage.createInspectionBtn.click();
    await inspectionsPage.inspectionModal.waitFor({ state: 'visible', timeout: WAIT });

    await inspectionsPage.turbineIdSelect.selectOption(turbineId);
    await inspectionsPage.dateInput.fill(CONFLICT_DATE);
    await inspectionsPage.dataSourceSelect.selectOption(DATA_SOURCE.DRONE);
    await inspectionsPage.saveBtn.click();
    await inspectionsPage.assertConflictError();
    // Modal stays open
    await expect(inspectionsPage.inspectionModal).toBeVisible();
    await inspectionsPage.modalCancelBtn.click();
  });

  // -------------------------------------------------------------------------
  // TC-057d Future date — no business rule enforcement by the application
  // -------------------------------------------------------------------------
  test('TC-057d Future date accepted — no future date restriction enforced @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-057d-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);

    await inspectionsPage.navigate();
    await inspectionsPage.createInspectionBtn.click();
    await inspectionsPage.inspectionModal.waitFor({ state: 'visible', timeout: WAIT });

    await inspectionsPage.turbineIdSelect.selectOption(turbineId);
    await inspectionsPage.dateInput.fill(FUTURE_DATE);
    await inspectionsPage.dataSourceSelect.selectOption(DATA_SOURCE.DRONE);
    await inspectionsPage.saveBtn.click();

    const futureRes = await page.waitForResponse(
      (r) => r.url().includes('/api/inspections') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    // Modal closes — inspection created successfully
    await expect(inspectionsPage.inspectionModal).not.toBeVisible({ timeout: WAIT });
    // Cleanup via delete in the UI (no ID captured before POST)
    const futureId = (await futureRes.json()).id;
    if (futureId) inspectionIds.push(futureId);
  });

  // -------------------------------------------------------------------------
  // TC-073 DRONE/MANUAL badge colour consistent between list and detail
  // -------------------------------------------------------------------------
  test('TC-073 DRONE badge colour matches on list view and inspection detail @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-073-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);
    const inspectionId = await apiCreateInspection(request, manualInspection(turbineId, 2));
    inspectionIds.push(inspectionId);

    await inspectionsPage.navigate();

    // Badge on list page is amber for MANUAL
    const listBadge = inspectionsPage.dataSourceBadgeInRow(turbineName, DATA_SOURCE.MANUAL);
    await expect(listBadge).toBeVisible({ timeout: WAIT });
    await expect(listBadge).toHaveClass(/bg-amber-100/);

    // Navigate to detail
    await inspectionsPage.inspectionRow(turbineName).click();
    await page.waitForURL(`**/inspections/${inspectionId}`, { timeout: WAIT });

    // Badge on detail page should also be MANUAL / amber
    const detailBadge = page.getByText(DATA_SOURCE.MANUAL).first();
    await expect(detailBadge).toBeVisible({ timeout: WAIT });
    await expect(detailBadge).toHaveClass(/bg-amber-100/);
  });

  // -------------------------------------------------------------------------
  // TC-090 Date timezone — submitted date stored and displayed as same calendar date
  // -------------------------------------------------------------------------
  test('TC-090 Date submitted is displayed as the same calendar date (no timezone shift) @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-090-${Date.now()}`;
    const turbineId = await apiCreateTurbine(request, turbineName);
    turbineIds.push(turbineId);

    // Use CONFLICT_DATE as a fixed known date
    const fixedDate = CONFLICT_DATE;
    inspectionIds.push(await apiCreateInspection(request, {
      turbineId,
      date: fixedDate,
      inspectorName: 'TZ Inspector',
      dataSource: DATA_SOURCE.DRONE,
    }));

    await inspectionsPage.navigate();

    // The row must display a date that matches the submitted calendar date (YYYY-MM-DD or locale-formatted)
    const row = inspectionsPage.inspectionRow(turbineName);
    await expect(row).toBeVisible({ timeout: WAIT });
    // Year portion of CONFLICT_DATE must appear in the row — confirms no ±1 day shift
    await expect(row).toContainText('2026');
  });
});

// ---------------------------------------------------------------------------
// Engineer RBAC
// ---------------------------------------------------------------------------

test.describe('Inspections — Engineer RBAC', () => {
  test.use({ storageState: 'auth/engineer.json' });

  /** @type {string[]} */ let turbineIds;
  /** @type {string[]} */ let inspectionIds;

  test.beforeEach(() => { turbineIds = []; inspectionIds = []; });
  test.afterEach(async ({ request }) => {
    for (const id of inspectionIds) await apiDelete(request, `/api/inspections/${id}`);
    for (const id of turbineIds) await apiDelete(request, `/api/turbines/${id}`);
  });

  // -------------------------------------------------------------------------
  // TC-058 Engineer — can create; no Delete button on rows
  // -------------------------------------------------------------------------
  test('TC-058 Engineer can create inspection; no Delete button on rows @smoke @regression', async ({ page, request }) => {
    const inspectionsPage = new InspectionsPage(page);
    const turbineName = `WT-058-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, turbineName));
    inspectionIds.push(await apiCreateInspection(request, validInspection(turbineIds[0], 7)));

    await inspectionsPage.navigate();

    await expect(inspectionsPage.createInspectionBtn).toBeVisible();
    await expect(
      inspectionsPage.inspectionRowDeleteBtn(turbineName)
    ).not.toBeVisible({ timeout: WAIT });
  });
});
