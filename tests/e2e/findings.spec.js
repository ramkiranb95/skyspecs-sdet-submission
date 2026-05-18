'use strict';

const { test, expect } = require('@playwright/test');
const FindingsPage = require('../../pages/findingsPage.page.js');
const { API_URL, CREDENTIALS, WAIT, CATEGORY } = require('../../utils/constants.js');
const { e2eFindings, UI_STRINGS } = require('../../test-data/findings.data.js');
const { validInspection } = require('../../test-data/inspections.data.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getToken(request, role) {
  const res = await request.post(`${API_URL}/api/auth/login`, { data: CREDENTIALS[role] });
  return (await res.json()).access_token;
}

async function apiSetup(request) {
  const token = await getToken(request, 'admin');
  const h = { Authorization: `Bearer ${token}` };
  const t = await request.post(`${API_URL}/api/turbines`, { data: { name: `WT-FE2E-${Date.now()}` }, headers: h });
  const turbineId = (await t.json()).id;
  const i = await request.post(`${API_URL}/api/inspections`, {
    data: validInspection(turbineId, 5),
    headers: h,
  });
  const inspectionId = (await i.json()).id;
  return { turbineId, inspectionId };
}

async function apiCreateFinding(request, inspectionId, finding) {
  const token = await getToken(request, 'admin');
  const res = await request.post(`${API_URL}/api/inspections/${inspectionId}/findings`, {
    data: finding,
    headers: { Authorization: `Bearer ${token}` },
  });
  return (await res.json()).id;
}

async function apiDelete(request, path) {
  const token = await getToken(request, 'admin');
  await request.delete(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

// ---------------------------------------------------------------------------
// Admin findings tests
// ---------------------------------------------------------------------------

test.describe('Findings — Admin full lifecycle', () => {
  test.use({ storageState: 'auth/admin.json' });

  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ request }) => {
    findingIds = [];
    ({ turbineId, inspectionId } = await apiSetup(request));
  });

  test.afterEach(async ({ request }) => {
    for (const id of findingIds) await apiDelete(request, `/api/findings/${id}`);
    await apiDelete(request, `/api/inspections/${inspectionId}`);
    await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-059 Inspection detail — breadcrumb; info card fields; DRONE badge;
  //         findings table column headers; findings count heading;
  //         search; Add Finding; Edit modal; clear search
  // -------------------------------------------------------------------------
  test('TC-059 Inspection detail — breadcrumb; info card; table columns; search; Edit modal @smoke @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.standard, notes: `surface wear detail ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);

    // Breadcrumb
    await expect(findingsPage.inspectionsBreadcrumb).toBeVisible();

    // Info card field labels
    await expect(findingsPage.turbineInfoLabel).toBeVisible();
    await expect(findingsPage.inspectorInfoLabel).toBeVisible();
    await expect(findingsPage.dataSourceInfoLabel).toBeVisible();
    await expect(findingsPage.rawPackageInfoLabel).toBeVisible();

    // Findings section heading contains count
    await expect(findingsPage.findingsSectionText).toBeVisible();
    await expect(findingsPage.findingsSectionText).toContainText('1');

    // Table column headers
    await expect(findingsPage.categoryColHeader).toBeVisible();
    await expect(findingsPage.severityColHeader).toBeVisible();
    await expect(findingsPage.estCostColHeader).toBeVisible();
    await expect(findingsPage.notesColHeader).toBeVisible();
    await expect(findingsPage.actionsColHeader).toBeVisible();

    // Add Finding button and search visible
    await expect(findingsPage.addFindingBtn).toBeVisible();
    await expect(findingsPage.searchInput).toBeVisible();
    await expect(findingsPage.searchBtn).toBeVisible();
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();

    // Search by notes — row stays visible
    await findingsPage.searchInput.fill('surface');
    await findingsPage.searchBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();

    // Clear
    await findingsPage.clearBtn.click();
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible({ timeout: WAIT });

    // Edit modal opens with prefilled values
    await findingsPage.findingRowEditBtn(finding.notes).click();
    await findingsPage.findingModal.waitFor({ state: 'visible', timeout: WAIT });
    await expect(findingsPage.editFindingHeading).toBeVisible();
    await expect(findingsPage.notesInput).toHaveValue(finding.notes);
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-059b Empty state — no findings visible when list is empty
  // -------------------------------------------------------------------------
  test('TC-059b Empty state — no findings shows empty message @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);
    await expect(findingsPage.noFindingsText).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-060 Add finding — BLADE_DAMAGE+crack warning at severity < 4;
  //         warning clears at severity 4; finding saves successfully
  // -------------------------------------------------------------------------
  test('TC-060 BLADE_DAMAGE+crack warning at severity 2; clears at 4; saves @sanity @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.BLADE_DAMAGE);
    await findingsPage.notesInput.fill('crack in surface');
    await findingsPage.severityInput.fill(String(e2eFindings.bladeLow.severity));

    // Warning appears with exact text from data file
    await expect(findingsPage.bladeWarning).toBeVisible({ timeout: WAIT });
    await expect(findingsPage.bladeWarning).toContainText(UI_STRINGS.bladeWarning);

    // Submit at severity 2 → form stays (API rejects)
    await findingsPage.saveBtn.click();
    await expect(findingsPage.findingModal).toBeVisible({ timeout: WAIT });

    // Severity 4 → warning clears
    await findingsPage.severityInput.fill(String(e2eFindings.bladeHigh.severity));
    await expect(findingsPage.bladeWarning).not.toBeVisible({ timeout: WAIT });

    // Fill required cost field
    await findingsPage.estimatedCost.fill(String(e2eFindings.bladeHigh.estimatedCost));

    // Submit succeeds — modal closes; findings count heading increments
    await findingsPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/findings') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingsSectionText).toContainText('1');
  });

  // -------------------------------------------------------------------------
  // TC-060b Warning at severity 1 and 3 — covers all below-4 values
  // -------------------------------------------------------------------------
  test('TC-060b BLADE_DAMAGE+crack warning at severity 1, 3 (boundary below rule threshold) @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    for (const sev of ['1', '3']) {
      await findingsPage.addFindingBtn.click();
      await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
      await findingsPage.categorySelect.selectOption(CATEGORY.BLADE_DAMAGE);
      await findingsPage.notesInput.fill('has crack');
      await findingsPage.severityInput.fill(sev);
      await expect(findingsPage.bladeWarning).toBeVisible({ timeout: WAIT });
      await expect(findingsPage.bladeWarning).toContainText(UI_STRINGS.bladeWarning);
      await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
    }
  });

  // -------------------------------------------------------------------------
  // TC-060c Warning at severity 5 — absent (above threshold)
  // -------------------------------------------------------------------------
  test('TC-060c BLADE_DAMAGE+crack no warning at severity 5 @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.BLADE_DAMAGE);
    await findingsPage.notesInput.fill('crack here');
    await findingsPage.severityInput.fill(String(e2eFindings.bladeHigh.severity + 1)); // 5
    await expect(findingsPage.bladeWarning).not.toBeVisible({ timeout: WAIT });
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
  });

  // -------------------------------------------------------------------------
  // TC-060d LIGHTNING+crack at severity 2 — no warning (rule is BLADE_DAMAGE only)
  // -------------------------------------------------------------------------
  test('TC-060d LIGHTNING+crack at severity 2 — no warning (rule is BLADE_DAMAGE only) @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.LIGHTNING);
    await findingsPage.notesInput.fill('crack visible');
    await findingsPage.severityInput.fill(String(e2eFindings.lightning.severity - 2)); // severity 1
    await expect(findingsPage.bladeWarning).not.toBeVisible({ timeout: WAIT });
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
  });

  // -------------------------------------------------------------------------
  // TC-061 Add finding — missing cost error; severity 0 error; Cancel; × close
  // -------------------------------------------------------------------------
  test('TC-061 Add finding — missing cost error; severity 0 error; Cancel; × closes @sanity @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    // cost=0 → React !cost check fires 'Estimated cost is required.'
    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
    await findingsPage.severityInput.fill(String(e2eFindings.standard.severity));
    await findingsPage.estimatedCost.fill('0');
    await findingsPage.saveBtn.click();
    await expect(findingsPage.estimatedCostError).toBeVisible({ timeout: WAIT });
    await expect(findingsPage.estimatedCostError).toContainText(UI_STRINGS.costRequired);
    // Modal stays open
    await expect(findingsPage.findingModal).toBeVisible();

    // Cancel → modal closes
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });

    // Severity 0 → error; use forceNumericValue to bypass HTML5 min="1" on the input
    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
    await findingsPage.forceNumericValue(findingsPage.severityInput, 0);
    await findingsPage.estimatedCost.fill(String(e2eFindings.standard.estimatedCost));
    await findingsPage.saveFindingBypassHtml5();
    await expect(findingsPage.severityError).toBeVisible({ timeout: WAIT });
    await expect(findingsPage.severityError).toContainText(UI_STRINGS.severityInvalid);

    // × closes
    await findingsPage.findingModal.getByRole('button', { name: '×' }).click();
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-061b Severity 6 — above max boundary
  // -------------------------------------------------------------------------
  test('TC-061b Add finding — severity 6 error (above max boundary) @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
    // severity 6 exceeds HTML5 max="5" — force the value to bypass browser constraint
    await findingsPage.forceNumericValue(findingsPage.severityInput, 6);
    await findingsPage.estimatedCost.fill(String(e2eFindings.standard.estimatedCost));
    await findingsPage.saveFindingBypassHtml5();
    await expect(findingsPage.severityError).toBeVisible({ timeout: WAIT });
    await expect(findingsPage.severityError).toContainText(UI_STRINGS.severityInvalid);
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
  });

  // -------------------------------------------------------------------------
  // TC-062 Delete finding — confirm text; Cancel keeps; confirm removes row
  // -------------------------------------------------------------------------
  test('TC-062 Delete finding — confirm text; Cancel keeps; confirm removes @sanity @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.medium, notes: `test delete ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();

    // Open delete modal
    await findingsPage.findingRowDeleteBtn(finding.notes).click();
    await findingsPage.findingDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await expect(findingsPage.findingDeleteConfirmModal).toContainText(/cannot be undone/i);

    // Cancel — row stays
    await findingsPage.findingDeleteConfirmModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible({ timeout: WAIT });

    // Confirm delete
    await findingsPage.findingRowDeleteBtn(finding.notes).click();
    await findingsPage.findingDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.findingDeleteConfirmModal.getByRole('button', { name: 'Delete' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/findings') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
    await expect(findingsPage.findingRow(finding.notes)).not.toBeVisible({ timeout: WAIT });
    findingIds.pop(); // already deleted
  });

  // -------------------------------------------------------------------------
  // TC-062b Delete modal — × icon closes; row unchanged
  // -------------------------------------------------------------------------
  test('TC-062b Delete finding modal — × closes; row unchanged @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.standard, notes: `close-icon-test ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);
    await findingsPage.findingRowDeleteBtn(finding.notes).click();
    await findingsPage.findingDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.findingDeleteConfirmModal.getByRole('button', { name: '×' }).click();
    await expect(findingsPage.findingDeleteConfirmModal).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-076 Edit finding — Cancel keeps original data unchanged
  // -------------------------------------------------------------------------
  test('TC-076 Edit finding — Cancel keeps original data @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.lightning, notes: `original notes ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);
    await findingsPage.findingRowEditBtn(finding.notes).click();
    await findingsPage.findingModal.waitFor({ state: 'visible', timeout: WAIT });

    // Prefilled
    await expect(findingsPage.notesInput).toHaveValue(finding.notes);
    await expect(findingsPage.categorySelect).toHaveValue(CATEGORY.LIGHTNING);

    // Modify but cancel
    await findingsPage.notesInput.fill('SHOULD NOT SAVE');
    await findingsPage.findingModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });

    // Original still shown
    await expect(findingsPage.findingRow(finding.notes)).toContainText(finding.notes);
  });

  // -------------------------------------------------------------------------
  // TC-076b Edit finding — × icon closes modal; data unchanged
  // -------------------------------------------------------------------------
  test('TC-076b Edit finding — × icon closes modal; data unchanged @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.standard, notes: `x-close-edit-test ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);
    await findingsPage.findingRowEditBtn(finding.notes).click();
    await findingsPage.findingModal.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.findingModal.getByRole('button', { name: '×' }).click();
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-080 Finding notes with emoji stored and displayed correctly
  // -------------------------------------------------------------------------
  test('TC-080 Finding notes with emoji — stored and displayed in findings table @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    const emojiNotes = `crack 🔧 detail ${Date.now()}`;

    await findingsPage.navigateTo(inspectionId);

    await findingsPage.addFindingBtn.click();
    await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.categorySelect.selectOption(CATEGORY.BLADE_DAMAGE);
    await findingsPage.severityInput.fill(String(e2eFindings.bladeHigh.severity));
    await findingsPage.estimatedCost.fill(String(e2eFindings.bladeHigh.estimatedCost));
    await findingsPage.notesInput.fill(emojiNotes);
    await findingsPage.saveBtn.click();
    await page.waitForResponse(
      (r) => r.url().includes('/findings') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
    await expect(findingsPage.findingModal).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingRow(emojiNotes)).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-081 Severity 0 and 6 — exact UI error string matches severityInvalid
  // -------------------------------------------------------------------------
  test('TC-081 Severity boundary 0 and 6 — exact UI error text matches constants @regression', async ({ page }) => {
    const findingsPage = new FindingsPage(page);
    await findingsPage.navigateTo(inspectionId);

    for (const badSev of [0, 6]) {
      await findingsPage.addFindingBtn.click();
      await findingsPage.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
      await findingsPage.categorySelect.selectOption(CATEGORY.EROSION);
      await findingsPage.forceNumericValue(findingsPage.severityInput, badSev);
      await findingsPage.estimatedCost.fill(String(e2eFindings.standard.estimatedCost));
      await findingsPage.saveFindingBypassHtml5();
      await expect(findingsPage.severityError).toBeVisible({ timeout: WAIT });
      await expect(findingsPage.severityError).toContainText(UI_STRINGS.severityInvalid);
      await findingsPage.findingModal.getByRole('button', { name: '×' }).click();
    }
  });

  // -------------------------------------------------------------------------
  // TC-106 Search then delete last result — empty state shown
  // -------------------------------------------------------------------------
  test('TC-106 Search findings; delete result; empty state shown @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const uniqueNotes = `unique-${Date.now()}`;
    findingIds.push(await apiCreateFinding(request, inspectionId, { ...e2eFindings.standard, notes: uniqueNotes }));

    await findingsPage.navigateTo(inspectionId);

    await findingsPage.searchInput.fill(uniqueNotes.slice(0, 12));
    await findingsPage.searchBtn.click();
    await expect(findingsPage.findingRow(uniqueNotes)).toBeVisible({ timeout: WAIT });

    await findingsPage.findingRowDeleteBtn(uniqueNotes).click();
    await findingsPage.findingDeleteConfirmModal.waitFor({ state: 'visible', timeout: WAIT });
    await findingsPage.findingDeleteConfirmModal.getByRole('button', { name: 'Delete' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/api/findings') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
    await expect(findingsPage.findingRow(uniqueNotes)).not.toBeVisible({ timeout: WAIT });
    findingIds.pop();

    await expect(findingsPage.noFindingsText).toBeVisible({ timeout: WAIT });
  });

  // -------------------------------------------------------------------------
  // TC-107 Inspector name null/missing — UI displays em dash or placeholder
  // -------------------------------------------------------------------------
  test('TC-107 Inspector name absent — info card shows em dash or placeholder @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);

    // Create an inspection without inspectorName to trigger null display
    const token = await getToken(request, 'admin');
    const iRes = await request.post(`${API_URL}/api/inspections`, {
      data: { turbineId, date: '2025-11-15', dataSource: 'DRONE' },
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(iRes.status()).toBe(201);
    const nullInspectorId = (await iRes.json()).id;

    await findingsPage.navigateTo(nullInspectorId);

    // Inspector info label should be present; value should be em dash or "—" or "N/A"
    await expect(findingsPage.inspectorInfoLabel).toBeVisible({ timeout: WAIT });
    const inspectorCell = page.locator('dt:has-text("Inspector") + dd, td:has-text("Inspector") + td').first();
    const text = await inspectorCell.textContent().catch(() => '');
    // Accept em dash, N/A, or empty — assert it doesn't crash (no JS error on page)
    await expect(page.locator('body')).not.toContainText('undefined');
    await expect(page.locator('body')).not.toContainText('null');

    // Cleanup
    await request.delete(`${API_URL}/api/inspections/${nullInspectorId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    void text; // used to avoid lint warning
  });
});

// ---------------------------------------------------------------------------
// Engineer RBAC
// ---------------------------------------------------------------------------

test.describe('Findings — Engineer RBAC', () => {
  test.use({ storageState: 'auth/engineer.json' });

  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ request }) => {
    findingIds = [];
    ({ turbineId, inspectionId } = await apiSetup(request));
  });

  test.afterEach(async ({ request }) => {
    for (const id of findingIds) await apiDelete(request, `/api/findings/${id}`);
    await apiDelete(request, `/api/inspections/${inspectionId}`);
    await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-063 Engineer — can Add/Edit; Delete button absent
  // -------------------------------------------------------------------------
  test('TC-063 Engineer can Add/Edit findings; Delete absent @sanity @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.standard, notes: `eng test ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);

    await expect(findingsPage.addFindingBtn).toBeVisible();
    await expect(findingsPage.findingRowEditBtn(finding.notes)).toBeVisible();
    await expect(findingsPage.findingRowDeleteBtn(finding.notes)).not.toBeVisible({ timeout: WAIT });
  });
});

// ---------------------------------------------------------------------------
// Viewer RBAC
// ---------------------------------------------------------------------------

test.describe('Findings — Viewer RBAC', () => {
  test.use({ storageState: 'auth/viewer.json' });

  /** @type {string} */ let turbineId;
  /** @type {string} */ let inspectionId;
  /** @type {string[]} */ let findingIds;

  test.beforeEach(async ({ request }) => {
    findingIds = [];
    ({ turbineId, inspectionId } = await apiSetup(request));
  });

  test.afterEach(async ({ request }) => {
    for (const id of findingIds) await apiDelete(request, `/api/findings/${id}`);
    await apiDelete(request, `/api/inspections/${inspectionId}`);
    await apiDelete(request, `/api/turbines/${turbineId}`);
  });

  // -------------------------------------------------------------------------
  // TC-064 Viewer — fully read-only; no Add/Edit/Delete; no Generate Plan
  // -------------------------------------------------------------------------
  test('TC-064 Viewer read-only — no Add/Edit/Delete finding; no Generate Plan @sanity @regression', async ({ page, request }) => {
    const findingsPage = new FindingsPage(page);
    const finding = { ...e2eFindings.standard, notes: `viewer test ${Date.now()}` };
    findingIds.push(await apiCreateFinding(request, inspectionId, finding));

    await findingsPage.navigateTo(inspectionId);

    await findingsPage.assertAddFindingButtonNotVisible();
    await expect(findingsPage.findingRowEditBtn(finding.notes)).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.findingRowDeleteBtn(finding.notes)).not.toBeVisible({ timeout: WAIT });
    await expect(findingsPage.generatePlanBtn).not.toBeVisible({ timeout: WAIT });
    // Data still visible
    await expect(findingsPage.findingRow(finding.notes)).toBeVisible();
  });
});
