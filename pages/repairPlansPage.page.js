'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class RepairPlansPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Locators verified via Playwright MCP DOM snapshot 2026-05-18
    // No data-testid attributes exist on this page.

    // Generate / Regenerate — regex covers both states
    this.generatePlanBtn = page.getByRole('button', { name: /regenerate plan|generate plan/i });

    // Repair Plan section — div that has "Repair Plan" heading but NOT "Findings" heading
    this.repairPlanSection = page.locator('div').filter({
      has: page.getByRole('heading', { name: 'Repair Plan' }),
    }).filter({
      hasNot: page.getByRole('heading', { name: /findings/i }),
    });

    // Priority badge — span with exact text HIGH/MEDIUM/LOW inside the section
    this.priorityBadge = this.repairPlanSection.locator('span').filter({ hasText: /^(HIGH|MEDIUM|LOW)$/ }).first();

    // Total cost — inside <strong> element in the section
    this.totalCost = this.repairPlanSection.locator('strong').first();

    // Generated timestamp — span.text-xs.text-gray-400 starting with "Generated"
    this.generatedTimestamp = this.repairPlanSection.locator('span.text-xs.text-gray-400');

    // Findings Snapshot heading inside the plan card
    this.findingsSnapshotHeading = this.repairPlanSection.getByText('Findings Snapshot');

    // SSE toast — fixed div, green bg, fires after plan generation
    this.sseToast = page.locator('div.fixed').filter({ hasText: /repair plan generated/i });

    // Table on /repair-plans list page
    this.planTable = page.getByRole('table');

    // Column headers on /repair-plans list
    this.turbineColHeader       = page.getByRole('columnheader', { name: /turbine/i });
    this.inspectionDateColHeader = page.getByRole('columnheader', { name: /inspection date/i });
    this.priorityColHeader      = page.getByRole('columnheader', { name: /priority/i });
    this.totalCostColHeader     = page.getByRole('columnheader', { name: /total cost/i });
    this.generatedColHeader     = page.getByRole('columnheader', { name: /generated/i });

    // Empty state texts
    this.noRepairPlanText  = page.getByText(/no repair plan/i);   // inspection detail
    this.noRepairPlansText = page.getByText(/no repair plans found/i); // list page empty state

    // Priority filter tabs on /repair-plans list
    this.allTabBtn    = page.getByRole('button', { name: 'All' });
    this.highTabBtn   = page.getByRole('button', { name: 'HIGH' });
    this.mediumTabBtn = page.getByRole('button', { name: 'MEDIUM' });
    this.lowTabBtn    = page.getByRole('button', { name: 'LOW' });

    // Exact button states (exact: true prevents 'Generate' matching 'Regenerate')
    this.generateOnlyBtn   = page.getByRole('button', { name: 'Generate Plan',   exact: true });
    this.regenerateOnlyBtn = page.getByRole('button', { name: 'Regenerate Plan', exact: true });

    // Delete button — asserted absent everywhere (BUG-023)
    this.anyDeleteBtn = page.getByRole('button', { name: 'Delete' });
  }

  /** Data rows in the plans table (excludes header row) */
  get planDataRows() {
    return this.page.getByRole('row').filter({ hasNot: this.page.getByRole('columnheader') });
  }

  /**
   * Plan row in the list identified by turbine name (regex-escaped).
   * @param {string} turbineName
   */
  turbinePlanRow(turbineName) {
    return this.page.getByRole('row', { name: new RegExp(turbineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
  }

  /**
   * Priority badge scoped to a specific turbine row — avoids strict-mode violations
   * when many same-priority rows exist in the DB.
   * @param {string} turbineName
   * @param {'HIGH'|'MEDIUM'|'LOW'} priority
   */
  priorityBadgeInRow(turbineName, priority) {
    const cls = priority === 'HIGH' ? 'bg-red-100' : priority === 'MEDIUM' ? 'bg-yellow-100' : 'bg-green-100';
    return this.turbinePlanRow(turbineName).locator(`span.${cls}`);
  }

  /** @param {string} inspectionId */
  async navigateTo(inspectionId) {
    await this.page.goto(`/inspections/${inspectionId}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async navigateToPlans() {
    await this.page.goto('/repair-plans');
    await this.page.waitForLoadState('domcontentloaded');
  }

  async generatePlan() {
    await this.generatePlanBtn.waitFor({ state: 'visible', timeout: WAIT });
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().includes('/repair-plans') && r.url().includes('/generate'),
      { timeout: WAIT }
    );
    await this.generatePlanBtn.click();
    return responsePromise;
  }

  /** @param {string} expectedPriority */
  async assertPriority(expectedPriority) {
    await this.priorityBadge.waitFor({ state: 'visible', timeout: WAIT });
    await expect(this.priorityBadge).toContainText(expectedPriority);
  }

  async assertSSEToast() {
    await this.sseToast.waitFor({ state: 'visible', timeout: WAIT });
    await expect(this.sseToast).toContainText(/repair plan generated/i);
  }

  /** @param {number|string} expectedCost */
  async assertTotalCost(expectedCost) {
    await this.totalCost.waitFor({ state: 'visible', timeout: WAIT });
    await expect(this.totalCost).toContainText(String(expectedCost));
  }

  async assertGenerateButtonNotVisible() {
    await expect(this.generatePlanBtn).not.toBeVisible({ timeout: WAIT });
  }
}

module.exports = RepairPlansPage;
