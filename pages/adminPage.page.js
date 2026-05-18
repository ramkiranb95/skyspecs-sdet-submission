'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

/**
 * AdminPage — locators for /admin
 *
 * Locators verified against AdminPage.tsx (2026-05-18).
 * Stat widgets (Turbines / Inspections / Repair Plans) load asynchronously
 * after domcontentloaded — always use WAIT on those assertions.
 * Seeded user names from seed.ts: "Admin User", "Engineer User", "Viewer User".
 */
class AdminPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Page heading — rendered by PageLayout with title="Admin Panel"
    this.pageHeading = page.getByRole('heading', { name: /admin panel/i });

    // Stat widget labels — async-loaded, use WAIT
    // Scoped to main to avoid matching navbar links (Turbines / Inspections / Repair Plans)
    this.turbinesStat     = page.locator('main').getByText('Turbines');
    this.inspectionsStat  = page.locator('main').getByText('Inspections');
    this.repairPlansStat  = page.locator('main').getByText('Repair Plans');

    // Seeded Users section
    this.seededUsersHeading = page.getByRole('heading', { name: /seeded users/i });

    // Users table column headers
    this.nameColumnHeader  = page.getByRole('columnheader', { name: /name/i });
    this.emailColumnHeader = page.getByRole('columnheader', { name: /email/i });
    this.roleColumnHeader  = page.getByRole('columnheader', { name: /role/i });

    // Seeded user rows — full name from SEED_USERS in AdminPage.tsx
    this.adminUserRow    = page.getByRole('row', { name: /Admin.*admin@example\.com/i });
    this.engineerUserRow = page.getByRole('row', { name: /Engineer.*eng@example\.com/i });
    this.viewerUserRow   = page.getByRole('row', { name: /Viewer.*viewer@example\.com/i });

    // Role badges rendered by RoleBadge component inside the seeded users table.
    // Scoped to table <span> elements to avoid strict-mode violations — each row's
    // accessible text includes the role string, so getByText('ADMIN') resolves to
    // multiple cells in the row. Filtering to span elements narrows to just the badge.
    this.usersTable        = page.locator('table');
    this.adminRoleBadge    = this.usersTable.locator('span').filter({ hasText: /^ADMIN$/ });
    this.engineerRoleBadge = this.usersTable.locator('span').filter({ hasText: /^ENGINEER$/ });
    this.viewerRoleBadge   = this.usersTable.locator('span').filter({ hasText: /^VIEWER$/ });

    // Developer Tools section
    this.developerToolsHeading = page.getByRole('heading', { name: /developer tools/i });
    this.swaggerLink           = page.getByRole('link', { name: /swagger/i });
    this.graphqlLink           = page.getByRole('link', { name: /graphql/i });

    // Admin nav link in navbar — only visible for ADMIN role
    this.adminNavLink = page.getByRole('link', { name: 'Admin' });
  }

  async navigate() {
    await this.page.goto('/admin');
    await this.page.waitForLoadState('domcontentloaded');
  }

  async assertStatWidgetsVisible() {
    await expect(this.turbinesStat).toBeVisible({ timeout: WAIT });
    await expect(this.inspectionsStat).toBeVisible({ timeout: WAIT });
    await expect(this.repairPlansStat).toBeVisible({ timeout: WAIT });
  }

  async assertSeededUsersVisible() {
    await expect(this.seededUsersHeading).toBeVisible({ timeout: WAIT });
    await expect(this.adminUserRow).toBeVisible();
    await expect(this.engineerUserRow).toBeVisible();
    await expect(this.viewerUserRow).toBeVisible();
  }

  async assertAdminNavLinkVisible() {
    await expect(this.adminNavLink).toBeVisible({ timeout: WAIT });
  }

  async assertAdminNavLinkNotVisible() {
    await expect(this.adminNavLink).not.toBeVisible({ timeout: WAIT });
  }
}

module.exports = AdminPage;
