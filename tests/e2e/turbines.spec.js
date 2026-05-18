'use strict';

const { test, expect } = require('@playwright/test');
const TurbinesPage      = require('../../pages/turbinesPage.page.js');
const TurbineDetailPage = require('../../pages/turbineDetailPage.page.js');
const { API_URL, CREDENTIALS, WAIT } = require('../../utils/constants.js');
const { validTurbine, fullTurbine }     = require('../../test-data/turbines.data.js');
const { validInspection } = require('../../test-data/inspections.data.js');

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

async function apiDeleteTurbine(request, id) {
  const token = await getToken(request, 'admin');
  await request.delete(`${API_URL}/api/turbines/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

// ---------------------------------------------------------------------------
// Admin turbine tests
// ---------------------------------------------------------------------------

test.describe('Turbines — Admin full lifecycle', () => {
  test.use({ storageState: 'auth/admin.json' });

  /** @type {string[]} */ let turbineIds;

  test.beforeEach(() => { turbineIds = []; });
  test.afterEach(async ({ request }) => {
    for (const id of turbineIds) await apiDeleteTurbine(request, id);
  });

  // -------------------------------------------------------------------------
  // TC-047 List structure — column headers; Add Turbine; row click to detail;
  //         breadcrumb; create with all fields
  // -------------------------------------------------------------------------
  test('TC-047 Turbine list structure — headers; Add Turbine; row click to detail; all-field create; empty state @smoke @regression', async ({ page, request }) => {
    const turbinesPage      = new TurbinesPage(page);
    const turbineDetailPage = new TurbineDetailPage(page);

    const name = `WT-047-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));
    await turbinesPage.navigate();

    await expect(turbinesPage.createTurbineBtn).toBeVisible();
    await expect(turbinesPage.nameColumnHeader).toBeVisible();
    await expect(turbinesPage.manufacturerColumnHeader).toBeVisible();
    await expect(turbinesPage.mwRatingColumnHeader).toBeVisible();
    await expect(turbinesPage.locationColumnHeader).toBeVisible();
    await expect(turbinesPage.actionsColumnHeader).toBeVisible();

    await expect(turbinesPage.turbineRow(name)).toBeVisible();
    await expect(turbinesPage.editButtonFor(name)).toBeVisible();
    await expect(turbinesPage.deleteButtonFor(name)).toBeVisible();

    await turbinesPage.turbineNameLink(name).click();
    await page.waitForURL('**/turbines/**', { timeout: WAIT });
    await expect(turbineDetailPage.turbinesBreadcrumb).toBeVisible();

    // Create with all fields using data from fullTurbine()
    await turbinesPage.navigate();
    const td = fullTurbine();
    td.name = `WT-047-full-${Date.now()}`;
    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill(td.name);
    await turbinesPage.manufacturerInput.fill(td.manufacturer);
    await turbinesPage.mwRatingInput.fill(String(td.mwRating));
    await turbinesPage.latInput.fill(String(td.lat));
    await turbinesPage.lngInput.fill(String(td.lng));
    await turbinesPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await expect(turbinesPage.turbineRow(td.name)).toBeVisible({ timeout: WAIT });
    await turbinesPage.deleteButtonFor(td.name).click();
    await turbinesPage.confirmDeleteBtn.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.confirmDeleteBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
  });

  // -------------------------------------------------------------------------
  // TC-048 Add modal — empty submit; Name required error; Cancel closes modal
  // -------------------------------------------------------------------------
  test('TC-048 Add turbine modal — Name required on empty submit; Cancel closes @sanity @regression', async ({ page }) => {
    const turbinesPage = new TurbinesPage(page);
    await turbinesPage.navigate();

    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await expect(turbinesPage.turbineModal).toBeVisible();

    await turbinesPage.saveBtn.click();
    await expect(turbinesPage.nameRequiredError).toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineModal).toBeVisible();

    await turbinesPage.cancelBtn.click();
    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-048b Add modal — close via × icon
  // -------------------------------------------------------------------------
  test('TC-048b Add turbine modal — close via × icon closes modal @regression', async ({ page }) => {
    const turbinesPage = new TurbinesPage(page);
    await turbinesPage.navigate();

    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineModalCloseBtn.click();
    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-048c Add modal — duplicate name shows API error; modal stays open
  // -------------------------------------------------------------------------
  test('TC-048c Add turbine modal — duplicate name shows API error; modal stays open @sanity @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-048c-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill(name);
    await turbinesPage.saveBtn.click();
    await expect(turbinesPage.formError).toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineModal).toBeVisible();
    await turbinesPage.cancelBtn.click();
  });

  // -------------------------------------------------------------------------
  // TC-093 Whitespace-only name — Name required; no turbine created
  // -------------------------------------------------------------------------
  test('TC-093 Whitespace-only turbine name — Name required error; modal stays open @regression', async ({ page }) => {
    const turbinesPage = new TurbinesPage(page);
    await turbinesPage.navigate();

    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill('   ');
    await turbinesPage.saveBtn.click();
    await expect(turbinesPage.nameRequiredError).toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineModal).toBeVisible();
    await turbinesPage.cancelBtn.click();
  });

  // -------------------------------------------------------------------------
  // TC-049 Edit modal — prefilled values; save updates row in list
  // -------------------------------------------------------------------------
  test('TC-049 Edit turbine modal — prefilled values; save updates list @sanity @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-049-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.editButtonFor(name).click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await expect(turbinesPage.turbineNameInput).toHaveValue(name);

    const updatedName = `${name}-UPD`;
    await turbinesPage.turbineNameInput.fill(updatedName);
    await turbinesPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'PUT',
      { timeout: WAIT }
    );
    await expect(turbinesPage.turbineRow(updatedName)).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-049b Edit modal — Cancel keeps original name unchanged
  // -------------------------------------------------------------------------
  test('TC-049b Edit turbine modal — Cancel keeps original name @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-049b-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.editButtonFor(name).click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill('SHOULD-NOT-SAVE');
    await turbinesPage.cancelBtn.click();
    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineRow(name)).toBeVisible();
    await expect(turbinesPage.turbineRow('SHOULD-NOT-SAVE')).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-050 Delete — exact confirm text; Cancel keeps row; confirm removes
  // -------------------------------------------------------------------------
  test('TC-050 Delete turbine — confirm text; Cancel keeps; confirm removes row @sanity @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-050-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.deleteButtonFor(name).click();
    await turbinesPage.deleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await expect(turbinesPage.deleteConfirmModal).toContainText(name);
    await expect(turbinesPage.deleteConfirmModal).toContainText(/cannot be undone/i);

    await turbinesPage.deleteConfirmCancelBtn.click();
    await expect(turbinesPage.turbineRow(name)).toBeVisible({ timeout: WAIT });

    await turbinesPage.deleteButtonFor(name).click();
    await turbinesPage.confirmDeleteBtn.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.confirmDeleteBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
    await turbinesPage.assertTurbineNotVisible(name);
    turbineIds.pop();
  });

  // -------------------------------------------------------------------------
  // TC-050b Delete modal — close via × icon; row unchanged
  // -------------------------------------------------------------------------
  test('TC-050b Delete modal — close via × icon; row still visible @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-050b-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.deleteButtonFor(name).click();
    await turbinesPage.deleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.deleteConfirmCloseBtn.click();
    await expect(turbinesPage.deleteConfirmModal).not.toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineRow(name)).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-080 Emoji and special characters in turbine name
  // -------------------------------------------------------------------------
  test('TC-080 Emoji and special chars in turbine name — creates and appears in list @regression', async ({ page }) => {
    const turbinesPage = new TurbinesPage(page);
    const specialName = `🌀 Türb!ne #${Date.now()}`;

    await turbinesPage.navigate();
    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill(specialName);
    await turbinesPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await expect(turbinesPage.turbineRow(specialName)).toBeVisible({ timeout: WAIT });

    await turbinesPage.deleteButtonFor(specialName).click();
    await turbinesPage.confirmDeleteBtn.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.confirmDeleteBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
    await turbinesPage.assertTurbineNotVisible(specialName);
  });

  // -------------------------------------------------------------------------
  // TC-053 Turbine detail — info card; inspection columns; row click to inspection
  // -------------------------------------------------------------------------
  test('TC-053 Turbine detail — breadcrumb; info card; inspection columns; row click to inspection @sanity @regression', async ({ page, request }) => {
    const turbineDetailPage = new TurbineDetailPage(page);
    const td = fullTurbine();
    td.name = `WT-053-${Date.now()}`;

    const token = await getToken(request, 'admin');
    const tRes = await request.post(`${API_URL}/api/turbines`, {
      data: td,
      headers: { Authorization: `Bearer ${token}` },
    });
    const turbineId = (await tRes.json()).id;
    turbineIds.push(turbineId);

    const iData = validInspection(turbineId, 1);
    const iRes = await request.post(`${API_URL}/api/inspections`, {
      data: iData,
      headers: { Authorization: `Bearer ${token}` },
    });
    const inspectionId = (await iRes.json()).id;

    await turbineDetailPage.navigateTo(turbineId);
    await expect(turbineDetailPage.turbinesBreadcrumb).toBeVisible();
    await expect(turbineDetailPage.turbineHeading(td.name)).toBeVisible();
    await expect(turbineDetailPage.manufacturerLabel).toBeVisible();
    await expect(turbineDetailPage.mwRatingLabel).toBeVisible();
    await expect(turbineDetailPage.latitudeLabel).toBeVisible();
    await expect(turbineDetailPage.longitudeLabel).toBeVisible();
    await expect(turbineDetailPage.inspectionsSectionText).toBeVisible();
    await expect(turbineDetailPage.dateColHeader).toBeVisible();
    await expect(turbineDetailPage.inspectorColHeader).toBeVisible();
    await expect(turbineDetailPage.dataSourceColHeader).toBeVisible();

    await turbineDetailPage.firstInspectionRow.click();
    await page.waitForURL('**/inspections/**', { timeout: WAIT });

    await turbineDetailPage.navigateTo(turbineId);
    await expect(turbineDetailPage.editBtn).not.toBeVisible({ timeout: WAIT });
    await expect(turbineDetailPage.deleteBtn).not.toBeVisible({ timeout: WAIT });
    await expect(turbineDetailPage.newInspectionBtn).toBeVisible();

    await request.delete(`${API_URL}/api/inspections/${inspectionId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  });

  // -------------------------------------------------------------------------
  // TC-054 Turbine detail — empty state; date required; happy path create inspection
  // -------------------------------------------------------------------------
  test('TC-054 Turbine detail — empty state; date required error; happy path create inspection @sanity @regression', async ({ page, request }) => {
    const turbineDetailPage = new TurbineDetailPage(page);
    const name = `WT-054-${Date.now()}`;
    const id = await apiCreateTurbine(request, name);
    turbineIds.push(id);

    await turbineDetailPage.navigateTo(id);
    await expect(turbineDetailPage.noInspectionsText).toBeVisible();

    await turbineDetailPage.newInspectionBtn.click();
    await expect(turbineDetailPage.newInspectionHeading).toBeVisible({ timeout: WAIT });
    await turbineDetailPage.createInspectionBypassHtml5();
    await expect(turbineDetailPage.dateRequiredError).toBeVisible({ timeout: WAIT });

    await turbineDetailPage.newInspectionCancelBtn.click();
    await expect(turbineDetailPage.newInspectionHeading).not.toBeVisible({ timeout: WAIT });

    // Happy path using validInspection data
    const iData = validInspection(id, 2);
    await turbineDetailPage.newInspectionBtn.click();
    await turbineDetailPage.newInspectionModal.waitFor({ state: 'visible', timeout: WAIT });
    await turbineDetailPage.newInspectionDateInput.fill(iData.date);
    await turbineDetailPage.newInspectionDataSourceSelect.selectOption(iData.dataSource);
    const createRes = page.waitForResponse(
      (r) => r.url().includes('/api/inspections') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await turbineDetailPage.newInspectionCreateBtn.click();
    const res = await createRes;
    const inspectionId = (await res.json()).id;

    await expect(turbineDetailPage.newInspectionHeading).not.toBeVisible({ timeout: WAIT });
    await expect(turbineDetailPage.firstInspectionRow).toBeVisible({ timeout: WAIT });
    await expect(turbineDetailPage.inspectionsSectionText).toContainText('1');

    const token = await getToken(request, 'admin');
    await request.delete(`${API_URL}/api/inspections/${inspectionId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  });

  // -------------------------------------------------------------------------
  // TC-077 Hard refresh with modal open — modal gone; data intact
  // -------------------------------------------------------------------------
  test('TC-077 Hard refresh with Add Turbine modal open — modal gone after reload; list intact @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-077-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill('PARTIAL-ENTRY');

    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineRow(name)).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-078 Navigate away with modal open — no crash; modal gone on return
  // -------------------------------------------------------------------------
  test('TC-078 Navigate away from open modal — no crash; modal absent on return @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const name = `WT-078-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });

    await page.goto('/inspections');
    await page.waitForLoadState('domcontentloaded');

    await turbinesPage.navigate();
    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineRow(name)).toBeVisible({ timeout: WAIT });
  });
});

// ---------------------------------------------------------------------------
// Engineer RBAC
// ---------------------------------------------------------------------------

test.describe('Turbines — Engineer RBAC', () => {
  test.use({ storageState: 'auth/engineer.json' });

  /** @type {string[]} */ let turbineIds;
  test.beforeEach(() => { turbineIds = []; });
  test.afterEach(async ({ request }) => {
    for (const id of turbineIds) await apiDeleteTurbine(request, id);
  });

  // -------------------------------------------------------------------------
  // TC-051 Engineer — Add/Edit visible; Delete absent; detail navigation
  // -------------------------------------------------------------------------
  test('TC-051 Engineer — Add/Edit visible; Delete absent; can navigate to detail @smoke @regression', async ({ page, request }) => {
    const turbinesPage      = new TurbinesPage(page);
    const turbineDetailPage = new TurbineDetailPage(page);
    const name = `WT-051-${Date.now()}`;
    turbineIds.push(await apiCreateTurbine(request, name));

    await turbinesPage.navigate();
    await expect(turbinesPage.createTurbineBtn).toBeVisible();
    await expect(turbinesPage.editButtonFor(name)).toBeVisible();
    await turbinesPage.assertDeleteButtonNotVisible(name);

    await turbinesPage.turbineNameLink(name).click();
    await page.waitForURL('**/turbines/**', { timeout: WAIT });
    await expect(turbineDetailPage.turbinesBreadcrumb).toBeVisible();
    await expect(turbineDetailPage.newInspectionBtn).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// Viewer RBAC
// ---------------------------------------------------------------------------

test.describe('Turbines — Viewer RBAC', () => {
  test.use({ storageState: 'auth/viewer.json' });

  /** @type {string[]} */ let turbineIds;
  test.beforeEach(() => { turbineIds = []; });
  test.afterEach(async ({ request }) => {
    for (const id of turbineIds) await apiDeleteTurbine(request, id);
  });

  // -------------------------------------------------------------------------
  // TC-052 Viewer — no Add/Edit/Delete; name link navigates; no New Inspection on detail
  // -------------------------------------------------------------------------
  test('TC-052 Viewer — no Add/Edit/Delete; name link navigates; no New Inspection on detail @smoke @regression', async ({ page, request }) => {
    const turbinesPage      = new TurbinesPage(page);
    const turbineDetailPage = new TurbineDetailPage(page);
    const name = `WT-052-${Date.now()}`;
    const id = await apiCreateTurbine(request, name);
    turbineIds.push(id);

    await turbinesPage.navigate();
    await turbinesPage.assertCreateButtonNotVisible();
    await expect(turbinesPage.editButtonFor(name)).not.toBeVisible({ timeout: WAIT });
    await turbinesPage.assertDeleteButtonNotVisible(name);

    await turbinesPage.turbineNameLink(name).click();
    await page.waitForURL(`**/turbines/${id}`, { timeout: WAIT });
    await expect(turbineDetailPage.newInspectionBtn).not.toBeVisible({ timeout: WAIT });
  });
});
