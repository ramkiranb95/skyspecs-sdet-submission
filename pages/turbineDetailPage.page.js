'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

/**
 * TurbineDetailPage — locators for /turbines/:id
 *
 * This page shows the turbine card, its inspection list, and a "New Inspection"
 * modal (same form as InspectionsPage but without the Turbine select, because
 * the turbine is already known from the URL).
 *
 * Locators verified against TurbineDetailPage.tsx (2026-05-18).
 */
class TurbineDetailPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Breadcrumb "Turbines" link — scoped to main to avoid navbar duplicate
    this.turbinesBreadcrumb = page.locator('main').getByRole('link', { name: 'Turbines' });

    // "Inspections (n)" section heading — scoped to main to avoid navbar "Inspections" link
    this.inspectionsSectionText = page.locator('main').getByRole('heading', { name: /inspections/i });

    // Info card fields — plain text labels inside main (no conflict with nav)
    this.manufacturerLabel = page.locator('main').getByText('Manufacturer', { exact: true });
    this.mwRatingLabel     = page.locator('main').getByText('MW Rating',    { exact: true });
    this.latitudeLabel     = page.locator('main').getByText('Latitude',     { exact: true });
    this.longitudeLabel    = page.locator('main').getByText('Longitude',    { exact: true });

    // Inspection table column headers
    this.dateColHeader       = page.getByRole('columnheader', { name: /^date$/i });
    this.inspectorColHeader  = page.getByRole('columnheader', { name: /inspector/i });
    this.dataSourceColHeader = page.getByRole('columnheader', { name: /data source/i });

    // Empty state — rendered as a <td> in the inspections table
    this.noInspectionsText = page.getByText(/no inspections yet/i);

    // New Inspection modal — same Modal wrapper pattern as other pages
    this.newInspectionModal   = page.locator('div.relative.z-10').filter({ has: page.getByRole('heading', { name: /new inspection/i }) });
    this.newInspectionHeading = page.getByRole('heading', { name: /new inspection/i });
    // Date input has no accessible name — target by type attribute inside the modal
    this.newInspectionDateInput = this.newInspectionModal.locator('input[type="date"]');
    this.newInspectionCreateBtn = this.newInspectionModal.getByRole('button', { name: 'Create' });
    this.newInspectionCancelBtn = this.newInspectionModal.getByRole('button', { name: 'Cancel' });

    // "Date is required." error — renders as <p> inside the modal
    this.dateRequiredError = page.getByText(/date is required/i);

    // Data source select inside the New Inspection modal
    this.newInspectionDataSourceSelect = this.newInspectionModal.getByRole('combobox');

    // + New Inspection button — only visible for ADMIN and ENGINEER
    this.newInspectionBtn = page.getByRole('button', { name: /new inspection/i });

    // Edit / Delete buttons — BUG-011: absent from detail page (assert not visible)
    this.editBtn   = page.getByRole('button', { name: 'Edit' });
    this.deleteBtn = page.getByRole('button', { name: 'Delete' });
  }

  /**
   * Navigate to a turbine's detail page.
   * @param {string} id
   */
  async navigateTo(id) {
    await this.page.goto(`/turbines/${id}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** First data row in the inspections table (excludes header row). */
  get firstInspectionRow() {
    return this.page.getByRole('row').filter({ hasNot: this.page.getByRole('columnheader') }).first();
  }

  /**
   * Turbine name heading on the detail page.
   * @param {string} name
   */
  turbineHeading(name) {
    return this.page.getByRole('heading', { name });
  }

  /**
   * Click the Create button inside the New Inspection modal after stripping HTML5
   * `required` constraints so the React validation handler can fire and render
   * formError text in the DOM (otherwise the browser intercepts with a native tooltip).
   */
  async createInspectionBypassHtml5() {
    await this.newInspectionModal.evaluate((modal) => {
      modal.querySelectorAll('input, select').forEach((el) => {
        el.removeAttribute('required');
        el.removeAttribute('min');
        el.removeAttribute('max');
      });
    });
    await this.newInspectionCreateBtn.click();
  }
}

module.exports = TurbineDetailPage;
