'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class InspectionsPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Locators verified via Playwright MCP DOM snapshot 2026-05-16
    // Form labels are plain <div> siblings — NOT <label> elements.
    // getByLabel() does not resolve them. All form inputs are scoped to their
    // modal/section container and addressed by role+nth index.
    // No data-testid attributes exist on this page.

    // Page-level button — exact text including the "+" prefix
    this.createInspectionBtn = page.getByRole('button', { name: '+ New Inspection' });

    // New Inspection modal
    // comboboxes: nth(0) = Turbine, nth(1) = Data Source
    // textboxes:  nth(0) = Date, nth(1) = Inspector Name, nth(2) = Raw Package URL
    this.inspectionModal    = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: 'New Inspection' }) });
    this.turbineIdSelect    = this.inspectionModal.getByRole('combobox').nth(0);
    // Date input has no accessible name — target by type attribute
    this.dateInput          = this.inspectionModal.locator('input[type="date"]');
    // date input[type=date] is role=textbox in Playwright/Chromium → nth(0)=date, nth(1)=inspector, nth(2)=rawPackageUrl
    this.inspectorNameInput = this.inspectionModal.getByRole('textbox').nth(1);
    this.dataSourceSelect   = this.inspectionModal.getByRole('combobox').nth(1);
    this.rawPackageUrlInput = this.inspectionModal.getByRole('textbox').nth(2);
    this.saveBtn            = this.inspectionModal.getByRole('button', { name: 'Create' });

    // Filter bar — identified by the presence of the Filter button
    // textboxes: nth(0) = From date, nth(1) = To date
    // comboboxes: nth(0) = Turbine filter, nth(1) = Data Source filter
    this.filterBar      = page.locator('div').filter({ has: page.getByRole('button', { name: 'Filter' }) });
    this.dateFromFilter = this.filterBar.getByRole('textbox').nth(0);
    this.dateToFilter   = this.filterBar.getByRole('textbox').nth(1);
    this.filterBtn      = page.getByRole('button', { name: 'Filter' });
    this.resetBtn       = page.getByRole('button', { name: 'Reset' });

    // Table column headers
    this.dateColumnHeader       = page.getByRole('columnheader', { name: /^date$/i });
    this.turbineColumnHeader    = page.getByRole('columnheader', { name: /turbine/i });
    this.inspectorColumnHeader  = page.getByRole('columnheader', { name: /inspector/i });
    this.dataSourceColumnHeader = page.getByRole('columnheader', { name: /data source/i });
    this.actionsColumnHeader    = page.getByRole('columnheader', { name: /actions/i });

    // Validation errors render as paragraph elements, not role=alert
    this.conflictError    = page.getByRole('paragraph').filter({ hasText: /already exists|conflict/i });
    this.dateRequiredError = page.getByText(/date is required/i);

    // Delete confirmation modal for inspections
    // Use .last() because multiple ConfirmDialogs can stack if the page re-renders
    this.inspectionDeleteConfirmModal = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: /confirm delete/i }) }).last();

    // Cancel button inside new inspection modal
    this.modalCancelBtn = this.inspectionModal.getByRole('button', { name: 'Cancel' });

    // Breadcrumb "Inspections" link — scoped to main to avoid navbar duplicate
    this.inspectionsBreadcrumb = page.locator('main').getByRole('link', { name: 'Inspections' });
  }

  async navigate() {
    await this.page.goto('/inspections');
    await this.page.waitForLoadState('domcontentloaded');
  }

  /**
   * Dynamic locator — inspection row matched by turbine name text.
   * No data-testid exists on rows; turbine name is unique per test run.
   * @param {string} turbineName
   */
  inspectionRow(turbineName) {
    return this.page.getByRole('row', { name: new RegExp(turbineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
  }

  /**
   * Delete button scoped to a specific inspection row.
   * @param {string} turbineName
   */
  inspectionRowDeleteBtn(turbineName) {
    return this.inspectionRow(turbineName).getByRole('button', { name: 'Delete' });
  }

  /**
   * Data source badge scoped to a specific inspection row.
   * DRONE = bg-sky-100, MANUAL = bg-amber-100 (verified via DOM 2026-05-18)
   * @param {string} turbineName
   * @param {'DRONE'|'MANUAL'} dataSource
   */
  dataSourceBadgeInRow(turbineName, dataSource) {
    const cls = dataSource === 'DRONE' ? 'bg-sky-100' : 'bg-amber-100';
    return this.inspectionRow(turbineName).locator(`span.${cls}, div.${cls}`);
  }

  async createInspection({ turbineId, date, inspectorName, dataSource, rawPackageUrl }) {
    await this.createInspectionBtn.waitFor({ state: 'visible', timeout: WAIT });
    await this.createInspectionBtn.click();
    await this.turbineIdSelect.waitFor({ state: 'visible', timeout: WAIT });
    await this.turbineIdSelect.selectOption(turbineId);
    await this.dateInput.fill(date);
    await this.inspectorNameInput.fill(inspectorName);
    await this.dataSourceSelect.selectOption(dataSource);
    if (rawPackageUrl) await this.rawPackageUrlInput.fill(rawPackageUrl);
    await this.saveBtn.click();
  }

  async assertConflictError() {
    await this.conflictError.waitFor({ state: 'visible', timeout: WAIT });
    await expect(this.conflictError).toContainText(/already exists/i);
  }

  async filterByDateRange(from, to) {
    if (from) await this.dateFromFilter.fill(from);
    if (to)   await this.dateToFilter.fill(to);
    await this.page.keyboard.press('Enter');
  }

  /**
   * The turbine filter select uses onFocus to lazily load turbine options.
   * Click it first to trigger focus+load, then select by turbine ID value.
   * @param {string} turbineId
   */
  async filterByTurbine(turbineId) {
    const turbineSelect = this.filterBar.getByRole('combobox').nth(0);
    await turbineSelect.click();
    await turbineSelect.waitFor({ state: 'visible', timeout: WAIT });
    // Wait for turbine options to load (onFocus triggers fetchTurbinesOnce)
    // Options length > 1 means turbines have loaded beyond the default "All" entry
    await this.page.waitForFunction(
      () => /** @type {HTMLSelectElement} */ (document.querySelectorAll('form select')[0])?.options?.length > 1,
      { timeout: WAIT }
    );
    await turbineSelect.selectOption(turbineId);
  }

  async assertCreateButtonNotVisible() {
    await expect(this.createInspectionBtn).not.toBeVisible({ timeout: WAIT });
  }

  /**
   * Click the Create button after stripping all HTML5 `required`/`min`/`max` attributes
   * from inputs inside the inspection modal.  This lets the React validation handler
   * execute (and set formError state) rather than being blocked by the browser's
   * built-in constraint-validation tooltip.
   */
  async saveInspectionBypassHtml5() {
    await this.inspectionModal.evaluate((modal) => {
      modal.querySelectorAll('input, select').forEach((el) => {
        el.removeAttribute('required');
        el.removeAttribute('min');
        el.removeAttribute('max');
      });
    });
    await this.saveBtn.click();
  }
}

module.exports = InspectionsPage;
