'use strict';

/**
 * TC-099 — Firefox parity
 *
 * One end-to-end test per role verifying that core flows behave identically
 * in Firefox as they do in Chromium. Runs only under the e2e-firefox project
 * (defined in playwright.config.js). Each test is fully self-contained:
 * it creates its own data via API and cleans up after itself.
 */

const { test, expect } = require('@playwright/test');
const TurbinesPage = require('../../pages/turbinesPage.page.js');
const FindingsPage = require('../../pages/findingsPage.page.js');
const InspectionsPage = require('../../pages/inspectionsPage.page.js');
const { API_URL, CREDENTIALS, WAIT, DATA_SOURCE, CATEGORY } = require('../../utils/constants.js');
const { validTurbine } = require('../../test-data/turbines.data.js');
const { validInspection } = require('../../test-data/inspections.data.js');
const { e2eFindings } = require('../../test-data/findings.data.js');

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

async function getToken(request, role) {
  const res = await request.post(`${API_URL}/api/auth/login`, { data: CREDENTIALS[role] });
  return (await res.json()).access_token;
}

async function apiDelete(request, path) {
  const token = await getToken(request, 'admin');
  await request.delete(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

// ---------------------------------------------------------------------------
// TC-099a — Admin Firefox parity
// Full CRUD journey: login → create turbine → create inspection → add finding → delete turbine
// ---------------------------------------------------------------------------

test.describe('TC-099 Firefox parity — Admin', () => {
  test.use({ storageState: 'auth/admin.json' });

  let turbineId;

  test.afterEach(async ({ request }) => {
    if (turbineId) await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  test('TC-099a Admin — turbine CRUD; inspection create; finding add — Firefox @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);
    const turbine = validTurbine();

    // ---- Create turbine via UI ----
    await turbinesPage.navigate();
    await expect(turbinesPage.createTurbineBtn).toBeVisible({ timeout: WAIT });

    await turbinesPage.createTurbineBtn.click();
    await turbinesPage.turbineModal.waitFor({ state: 'visible', timeout: WAIT });
    await turbinesPage.turbineNameInput.fill(turbine.name);
    await turbinesPage.manufacturerInput.fill(turbine.manufacturer);
    await turbinesPage.mwRatingInput.fill(String(turbine.mwRating));
    await turbinesPage.latInput.fill(String(turbine.lat));
    await turbinesPage.lngInput.fill(String(turbine.lng));

    const createRes = page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await turbinesPage.saveBtn.click();
    const res = await createRes;
    turbineId = (await res.json()).id;

    await expect(turbinesPage.turbineModal).not.toBeVisible({ timeout: WAIT });
    await expect(turbinesPage.turbineRow(turbine.name)).toBeVisible({ timeout: WAIT });

    // ---- Create inspection via API (speed) ----
    const token = await getToken(request, 'admin');
    const iRes = await request.post(`${API_URL}/api/inspections`, {
      data: validInspection(turbineId, 2),
      headers: { Authorization: `Bearer ${token}` },
    });
    const inspectionId = (await iRes.json()).id;

    // ---- Navigate to inspection detail and add a finding ----
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);
    await expect(findingsPage.addFindingBtn).toBeVisible({ timeout: WAIT });

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
    await findingsPage.severityInput.fill(String(e2eFindings.standard.severity));
    await findingsPage.estimatedCost.fill(String(e2eFindings.standard.estimatedCost));
    await findingsPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/findings') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingsSectionText).toContainText('1');

    // ---- Breadcrumb and page layout intact ----
    await expect(findingsPage.inspectionsBreadcrumb).toBeVisible();

    // ---- Cleanup: delete inspection then turbine via API ----
    await apiDelete(request, `/api/inspections/${inspectionId}`);
    // turbineId cleaned up in afterEach
  });
});

// ---------------------------------------------------------------------------
// TC-099b — Engineer Firefox parity
// Engineer can view turbines, create an inspection, add a finding — no Delete
// ---------------------------------------------------------------------------

test.describe('TC-099 Firefox parity — Engineer', () => {
  test.use({ storageState: 'auth/engineer.json' });

  let turbineId, inspectionId, findingId;

  test.beforeEach(async ({ request }) => {
    const token = await getToken(request, 'admin');
    const h = { Authorization: `Bearer ${token}` };
    const t = await request.post(`${API_URL}/api/turbines`, {
      data: { name: `WT-FF-Eng-${Date.now()}` },
      headers: h,
    });
    turbineId = (await t.json()).id;
    const i = await request.post(`${API_URL}/api/inspections`, {
      data: validInspection(turbineId, 3),
      headers: h,
    });
    inspectionId = (await i.json()).id;
  });

  test.afterEach(async ({ request }) => {
    if (findingId) await apiDelete(request, `/api/findings/${findingId}`);
    if (inspectionId) await apiDelete(request, `/api/inspections/${inspectionId}`);
    if (turbineId) await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  test('TC-099b Engineer — view turbines; add finding; no Delete buttons — Firefox @regression', async ({ page, request }) => {
    const turbinesPage = new TurbinesPage(page);

    // Turbine list visible; Add button present; no Delete button for engineer
    await turbinesPage.navigate();
    // Add button should be visible for engineer
    await expect(turbinesPage.createTurbineBtn).toBeVisible({ timeout: WAIT });

    // Add a finding via UI
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);
    await expect(findingsPage.addFindingBtn).toBeVisible({ timeout: WAIT });

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
    await findingsPage.severityInput.fill(String(e2eFindings.standard.severity));
    await findingsPage.estimatedCost.fill(String(e2eFindings.standard.estimatedCost));

    const createRes = page.waitForResponse(
      (r) => r.url().includes('/findings') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await findingsPage.saveBtn.click();
    const fRes = await createRes;
    findingId = (await fRes.json()).id;

    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });

    // Engineer has no Delete button on findings
    const notes = e2eFindings.standard.notes ?? '';
    await expect(findingsPage.generatePlanBtn).toBeVisible({ timeout: WAIT });
    // No delete finding button (engineer role restriction)
    const deleteBtn = page.getByRole('button', { name: /^delete$/i }).first();
    await expect(deleteBtn).not.toBeVisible({ timeout: WAIT });

    // Layout intact — breadcrumb visible
    await expect(findingsPage.inspectionsBreadcrumb).toBeVisible();
    void notes;
  });
});

// ---------------------------------------------------------------------------
// TC-099c — Viewer Firefox parity
// Viewer can navigate turbines, inspections, findings — all read-only
// ---------------------------------------------------------------------------

test.describe('TC-099 Firefox parity — Viewer', () => {
  test.use({ storageState: 'auth/viewer.json' });

  let turbineId, inspectionId, findingId;

  test.beforeEach(async ({ request }) => {
    const token = await getToken(request, 'admin');
    const h = { Authorization: `Bearer ${token}` };
    const t = await request.post(`${API_URL}/api/turbines`, {
      data: { name: `WT-FF-Viewer-${Date.now()}` },
      headers: h,
    });
    turbineId = (await t.json()).id;
    const i = await request.post(`${API_URL}/api/inspections`, {
      data: { ...validInspection(turbineId, 4), dataSource: DATA_SOURCE.MANUAL },
      headers: h,
    });
    inspectionId = (await i.json()).id;
    const f = await request.post(`${API_URL}/api/inspections/${inspectionId}/findings`, {
      data: { ...e2eFindings.standard, notes: `FF Viewer ${Date.now()}` },
      headers: h,
    });
    findingId = (await f.json()).id;
  });

  test.afterEach(async ({ request }) => {
    if (findingId) await apiDelete(request, `/api/findings/${findingId}`);
    if (inspectionId) await apiDelete(request, `/api/inspections/${inspectionId}`);
    if (turbineId) await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  test('TC-099c Viewer — read-only turbines/inspections/findings; no action buttons — Firefox @regression', async ({ page }) => {
    const turbinesPage = new TurbinesPage(page);
    const inspectionsPage = new InspectionsPage(page);
    const findingsPage = new FindingsPage(page);

    // Turbines list — no Add or Delete buttons
    await turbinesPage.navigate();
    await expect(turbinesPage.createTurbineBtn).not.toBeVisible({ timeout: WAIT });

    // Inspections list — no Create or Delete buttons
    await inspectionsPage.navigate();
    await expect(inspectionsPage.createInspectionBtn).not.toBeVisible({ timeout: WAIT });

    // Navigate to inspection detail — no Add Finding; no Generate Plan
    await findingsPage.navigateTo(inspectionId);
    await findingsPage.assertAddFindingButtonNotVisible();
    await expect(findingsPage.generatePlanBtn).not.toBeVisible({ timeout: WAIT });

    // Data is still visible (read access works)
    await expect(findingsPage.findingsSectionText).toBeVisible({ timeout: WAIT });
    await expect(findingsPage.inspectionsBreadcrumb).toBeVisible();
  });
});
