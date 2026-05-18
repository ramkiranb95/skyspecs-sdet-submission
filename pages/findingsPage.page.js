'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class FindingsPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Locators verified via Playwright MCP DOM snapshot 2026-05-16
    // Form labels are plain <div> siblings — NOT <label> elements.
    // getByLabel() does not resolve them. Form inputs are scoped to the modal
    // container (identified by heading) and addressed by role+nth index.
    // No data-testid attributes exist on this page.

    // Page-level button — exact text including the "+" prefix
    this.addFindingBtn = page.getByRole('button', { name: '+ Add Finding' });

    // Add/Edit Finding modal
    // Category: the single combobox (options: BLADE_DAMAGE, LIGHTNING, EROSION, UNKNOWN)
    // spinbuttons: nth(0) = Severity (1–5), nth(1) = Estimated Cost ($)
    // textbox: Notes (free text, rendered as <textarea>)
    this.findingModal   = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: /Add Finding|Edit Finding/ }) });
    this.categorySelect = this.findingModal.getByRole('combobox');
    this.severityInput  = this.findingModal.getByRole('spinbutton').nth(0);
    this.estimatedCost  = this.findingModal.getByRole('spinbutton').nth(1);
    this.notesInput     = this.findingModal.getByRole('textbox');
    this.saveBtn        = this.findingModal.getByRole('button', { name: 'Save' });

    // Search — has placeholder text, so getByPlaceholder resolves correctly
    this.searchInput = page.getByPlaceholder('Search notes…');
    this.searchBtn   = page.getByRole('button', { name: 'Search' });
    this.clearBtn    = page.getByRole('button', { name: 'Clear' });

    // Blade-crack warning is a specific amber div inside the modal (not role=alert).
    // Exact text: '⚠ BLADE_DAMAGE with "crack" in notes requires severity ≥ 4. Please increase severity.'
    // IMPORTANT: do NOT use getByText() here — the regex /BLADE_DAMAGE.*crack/i also matches
    // the modal's full inner text (which contains "BLADE_DAMAGE" from the select and "crack"
    // from the notes textarea), causing false positives even when the warning is absent.
    // Target specifically the amber background div that only renders when the warning fires.
    this.bladeWarning = this.findingModal.locator('div.bg-amber-50');

    // Form validation errors inside finding modal — render as <p class="text-sm text-red-600">
    // Scoped to findingModal to avoid strict-mode violations from any page-level <p>
    this.estimatedCostError = this.findingModal.getByText(/estimated cost is required/i);
    this.severityError      = this.findingModal.getByText(/severity must be/i);

    // Edit finding modal heading
    this.editFindingHeading = page.getByRole('heading', { name: /edit finding/i });

    // Empty state text — rendered as <td> when findings list is empty
    this.noFindingsText = page.getByText(/no findings/i);

    // "Findings (n)" section heading on the inspection detail page
    this.findingsSectionText = page.locator('main').getByRole('heading', { name: /findings/i });

    // Findings table column headers
    this.categoryColHeader  = page.getByRole('columnheader', { name: /category/i });
    this.severityColHeader  = page.getByRole('columnheader', { name: /severity/i });
    this.estCostColHeader   = page.getByRole('columnheader', { name: /est\.? cost/i });
    this.notesColHeader     = page.getByRole('columnheader', { name: /^notes$/i });
    this.actionsColHeader   = page.getByRole('columnheader', { name: /actions/i });

    // Info card field labels (plain text nodes in main — no conflict with nav)
    this.turbineInfoLabel     = page.locator('main').getByText('Turbine',     { exact: true });
    this.inspectorInfoLabel   = page.locator('main').getByText('Inspector',   { exact: true });
    this.dataSourceInfoLabel  = page.locator('main').getByText('Data Source', { exact: true });
    this.rawPackageInfoLabel  = page.locator('main').getByText('Raw Package', { exact: true });

    // Delete confirmation modal for findings — single modal, no stacking issue here
    this.findingDeleteConfirmModal = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: /confirm delete/i }) });

    // Breadcrumb "Inspections" link — scoped to main to avoid navbar duplicate
    this.inspectionsBreadcrumb = page.locator('main').getByRole('link', { name: 'Inspections' });

    // Generate Plan button (for viewer RBAC assertion — should not be visible)
    this.generatePlanBtn = page.getByRole('button', { name: /generate plan|regenerate plan/i });
  }

  /**
   * Navigate to the findings section of a specific inspection.
   * @param {string} inspectionId
   */
  async navigateTo(inspectionId) {
    await this.page.goto(`/inspections/${inspectionId}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  /**
   * @param {{ category: string, severity: number, estimatedCost: number, notes?: string }} finding
   */
  async addFinding({ category, severity, estimatedCost, notes }) {
    await this.addFindingBtn.waitFor({ state: 'visible', timeout: WAIT });
    await this.addFindingBtn.click();
    await this.categorySelect.waitFor({ state: 'visible', timeout: WAIT });
    await this.categorySelect.selectOption(category);
    await this.severityInput.fill(String(severity));
    await this.estimatedCost.fill(String(estimatedCost));
    if (notes !== undefined) await this.notesInput.fill(notes);
    await this.saveBtn.click();
  }

  async assertBladeWarningVisible() {
    await this.bladeWarning.waitFor({ state: 'visible', timeout: WAIT });
  }

  async assertBladeWarningNotVisible() {
    await expect(this.bladeWarning).not.toBeVisible({ timeout: WAIT });
  }

  /**
   * @param {string} term
   */
  async searchByNotes(term) {
    await this.searchInput.waitFor({ state: 'visible', timeout: WAIT });
    await this.searchInput.fill(term);
    await this.page.keyboard.press('Enter');
  }

  /**
   * Finding row matched by notes text fragment (unique per test).
   * No data-testid exists on finding rows — content-based locator only.
   * @param {string} notes
   */
  findingRow(notes) {
    return this.page.getByRole('row', { name: new RegExp(notes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
  }

  /**
   * Delete button scoped to a specific finding row.
   * @param {string} notes
   */
  findingRowDeleteBtn(notes) {
    return this.findingRow(notes).getByRole('button', { name: 'Delete' });
  }

  /**
   * Edit button scoped to a specific finding row.
   * @param {string} notes
   */
  findingRowEditBtn(notes) {
    return this.findingRow(notes).getByRole('button', { name: 'Edit' });
  }

  async assertAddFindingButtonNotVisible() {
    await expect(this.addFindingBtn).not.toBeVisible({ timeout: WAIT });
  }

  /**
   * Remove HTML5 min/max/required constraints from all inputs inside the finding modal
   * so that Playwright's .fill() can set out-of-range values and the React submit
   * handler (not the browser's native constraint-validation tooltip) fires on Save.
   *
   * Call this BEFORE filling out-of-range values. React controlled inputs respond
   * correctly to Playwright's fill() after constraints are stripped — attempting to
   * set the value via direct DOM assignment without fill() is unreliable in React 17+.
   */
  async stripHtml5Constraints() {
    await this.findingModal.evaluate((modal) => {
      modal.querySelectorAll('input, select').forEach((el) => {
        el.removeAttribute('required');
        el.removeAttribute('min');
        el.removeAttribute('max');
      });
    });
  }

  /**
   * Force a numeric value into a spinbutton locator, bypassing HTML5 min/max/required
   * constraints so the React validation handler fires on form submit instead of the
   * browser's native constraint-validation tooltip.
   *
   * Strategy: strip constraints first, then use Playwright's native fill() so React's
   * controlled-input onChange fires correctly. Direct el.value assignment is unreliable
   * in React 17+ because React tracks the previous value via an internal descriptor.
   *
   * @param {import('@playwright/test').Locator} spinLocator
   * @param {string|number} value
   */
  async forceNumericValue(spinLocator, value) {
    await this.stripHtml5Constraints();
    await spinLocator.fill(String(value));
  }

  /**
   * Click Save in the finding modal after stripping all HTML5 constraints, so the
   * React submit handler fires and renders formError text in the DOM.
   */
  async saveFindingBypassHtml5() {
    await this.stripHtml5Constraints();
    await this.saveBtn.click();
  }
}

module.exports = FindingsPage;
