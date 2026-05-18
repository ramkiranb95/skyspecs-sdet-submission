// @ts-check
'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class NavbarPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Locators verified via Playwright MCP DOM snapshot 2026-05-17
    // Navbar has no explicit role="navigation" wrapper around nav links.
    // Brand text "TurbineOps" is a generic element (not a link).
    // Role badge (ADMIN/ENGINEER/VIEWER) is a generic element adjacent to the display name.

    this.turbinesLink    = page.getByRole('link', { name: 'Turbines' });
    this.inspectionsLink = page.getByRole('link', { name: 'Inspections' });
    this.repairPlansLink = page.getByRole('link', { name: 'Repair Plans' });
    // Admin link is only present for ADMIN role
    this.adminLink       = page.getByRole('link', { name: 'Admin' });
    this.logoutBtn       = page.getByRole('button', { name: 'Logout' });
  }

  async logout() {
    await this.logoutBtn.waitFor({ state: 'visible', timeout: WAIT });
    await this.logoutBtn.click();
    await this.page.waitForURL('**/login', { timeout: WAIT });
  }

  async assertAdminLinkVisible() {
    await expect(this.adminLink).toBeVisible({ timeout: WAIT });
  }

  async assertAdminLinkNotVisible() {
    await expect(this.adminLink).not.toBeVisible({ timeout: WAIT });
  }

  async assertRoleBadge(role) {
    await expect(this.page.getByText(role, { exact: true })).toBeVisible({ timeout: WAIT });
  }
}

module.exports = NavbarPage;
