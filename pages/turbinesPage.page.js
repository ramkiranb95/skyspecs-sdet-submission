'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class TurbinesPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Locators verified via Playwright MCP DOM snapshot 2026-05-16
    // Form labels are plain <div> siblings — NOT <label> elements.
    // getByLabel() does not resolve them. All form inputs are scoped to their
    // modal container (identified by heading) and addressed by role+nth index.
    // No data-testid attributes exist on this page.

    // Page-level
    this.createTurbineBtn = page.getByRole('button', { name: '+ Add Turbine' });

    // Table column headers
    this.nameColumnHeader         = page.getByRole('columnheader', { name: /^name$/i });
    this.manufacturerColumnHeader = page.getByRole('columnheader', { name: /manufacturer/i });
    this.mwRatingColumnHeader     = page.getByRole('columnheader', { name: /mw rating/i });
    this.locationColumnHeader     = page.getByRole('columnheader', { name: /location/i });
    this.actionsColumnHeader      = page.getByRole('columnheader', { name: /actions/i });

    // Empty state
    this.noTurbinesText = page.getByText(/no turbines yet/i);

    // Add/Edit modal — both forms share the same field structure
    // heading switches between "Add Turbine" and "Edit Turbine"
    // Scope to the modal content box (div.relative.z-10 from Modal component)
    this.turbineModal      = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: /Add Turbine|Edit Turbine/ }) });
    this.turbineNameInput  = this.turbineModal.getByRole('textbox').nth(0);       // "Name *"
    this.manufacturerInput = this.turbineModal.getByRole('textbox').nth(1);       // "Manufacturer"
    this.mwRatingInput     = this.turbineModal.getByRole('spinbutton').nth(0);    // "MW Rating"
    this.latInput          = this.turbineModal.getByRole('spinbutton').nth(1);    // "Latitude"
    this.lngInput          = this.turbineModal.getByRole('spinbutton').nth(2);    // "Longitude"
    this.saveBtn           = this.turbineModal.getByRole('button', { name: 'Save' });
    this.cancelBtn         = this.turbineModal.getByRole('button', { name: 'Cancel' });
    // × close button in Add/Edit modal
    this.turbineModalCloseBtn = this.turbineModal.getByRole('button', { name: '×' });

    // Form error inside modal — renders as <p> element (no alert role)
    // Matches "Name is required." and "Failed to save. Please try again."
    this.formError         = this.turbineModal.getByRole('paragraph');
    this.nameRequiredError = page.getByText(/name is required/i);

    // Delete confirmation modal — button label is "Delete" (not Confirm/Yes)
    this.deleteConfirmModal     = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: 'Confirm Delete' }) });
    this.confirmDeleteBtn       = this.deleteConfirmModal.getByRole('button', { name: 'Delete' });
    this.deleteConfirmCancelBtn = this.deleteConfirmModal.getByRole('button', { name: 'Cancel' });
    this.deleteConfirmCloseBtn  = this.deleteConfirmModal.getByRole('button', { name: '×' });

    // Breadcrumb "Turbines" link — scoped to main to avoid navbar duplicate
    this.turbinesBreadcrumb = page.locator('main').getByRole('link', { name: 'Turbines' });
  }

  async navigate() {
    await this.page.goto('/turbines');
    await this.page.waitForLoadState('domcontentloaded');
  }

  /**
   * Dynamic locator — table row matched by turbine name (partial match).
   * @param {string} name
   */
  turbineRow(name) {
    return this.page.getByRole('row', { name });
  }

  /**
   * Name button for a turbine row — navigates to the turbine detail page via router.push.
   * The name cell renders a <button> (not <a>) that calls navigate() on click.
   * Scoped to the table row to avoid matching Edit/Delete buttons.
   * @param {string} name
   */
  turbineNameLink(name) {
    return this.turbineRow(name).getByRole('button', { name, exact: true });
  }

  /**
   * Edit button scoped to a specific turbine row.
   * @param {string} name
   */
  editButtonFor(name) {
    return this.turbineRow(name).getByRole('button', { name: 'Edit' });
  }

  /**
   * Delete button scoped to a specific turbine row.
   * @param {string} name
   */
  deleteButtonFor(name) {
    return this.turbineRow(name).getByRole('button', { name: 'Delete' });
  }

  /**
   * @param {string} name
   */
  async assertTurbineVisible(name) {
    await expect(this.turbineRow(name)).toBeVisible({ timeout: WAIT });
  }

  /**
   * @param {string} name
   */
  async assertTurbineNotVisible(name) {
    await expect(this.turbineRow(name)).not.toBeVisible({ timeout: WAIT });
  }

  /**
   * @param {{ name: string, manufacturer: string, mwRating: number, lat: number, lng: number }} turbine
   */
  async createTurbine({ name, manufacturer, mwRating, lat, lng }) {
    await this.createTurbineBtn.waitFor({ state: 'visible', timeout: WAIT });
    await this.createTurbineBtn.click();
    await this.turbineNameInput.waitFor({ state: 'visible', timeout: WAIT });
    await this.turbineNameInput.fill(name);
    await this.manufacturerInput.fill(manufacturer);
    await this.mwRatingInput.fill(String(mwRating));
    await this.latInput.fill(String(lat));
    await this.lngInput.fill(String(lng));
    await this.saveBtn.click();
    await this.page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'POST',
      { timeout: WAIT }
    );
  }

  /**
   * @param {string} name
   */
  async deleteTurbine(name) {
    await this.deleteButtonFor(name).waitFor({ state: 'visible', timeout: WAIT });
    await this.deleteButtonFor(name).click();
    await this.confirmDeleteBtn.waitFor({ state: 'visible', timeout: WAIT });
    await this.confirmDeleteBtn.click();
    await this.page.waitForResponse(
      (r) => r.url().includes('/api/turbines') && r.request().method() === 'DELETE',
      { timeout: WAIT }
    );
  }

  async assertCreateButtonNotVisible() {
    await expect(this.createTurbineBtn).not.toBeVisible({ timeout: WAIT });
  }

  /**
   * @param {string} name
   */
  async assertDeleteButtonNotVisible(name) {
    await expect(this.deleteButtonFor(name)).not.toBeVisible({ timeout: WAIT });
  }
}

module.exports = TurbinesPage;
