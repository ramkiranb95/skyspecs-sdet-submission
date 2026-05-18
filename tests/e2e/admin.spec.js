'use strict';

/**
 * Admin page E2E — validates /admin page content and RBAC access for all roles.
 *
 * Admin: can access, sees stat widgets + user table + dev links
 * Engineer: redirected away from /admin; no Admin nav link
 * Viewer: redirected away from /admin; no Admin nav link
 *
 * No data setup needed — admin page reads existing DB state.
 */

const { test, expect } = require('@playwright/test');
const AdminPage = require('../../pages/adminPage.page.js');
const { WAIT } = require('../../utils/constants.js');

// ---------------------------------------------------------------------------
// Admin role — full page content
// ---------------------------------------------------------------------------

test.describe('Admin page — Admin role', () => {
  test.use({ storageState: 'auth/admin.json' });

  // -------------------------------------------------------------------------
  // TC-069a Admin page — heading; stat widgets; seeded users table; dev links
  // -------------------------------------------------------------------------
  test('TC-069a Admin can access /admin — heading; stat widgets; users table; dev links @smoke @regression', async ({ page }) => {
    const adminPage = new AdminPage(page);
    await adminPage.navigate();

    // Page heading
    await expect(adminPage.pageHeading).toBeVisible();

    // Stat widgets load async — use WAIT
    await expect(adminPage.turbinesStat).toBeVisible({ timeout: WAIT });
    await expect(adminPage.inspectionsStat).toBeVisible({ timeout: WAIT });
    await expect(adminPage.repairPlansStat).toBeVisible({ timeout: WAIT });

    // Seeded Users section
    await expect(adminPage.seededUsersHeading).toBeVisible({ timeout: WAIT });
    await expect(adminPage.nameColumnHeader).toBeVisible();
    await expect(adminPage.emailColumnHeader).toBeVisible();
    await expect(adminPage.roleColumnHeader).toBeVisible();

    // Seeded user rows — names from SEED_USERS in AdminPage.tsx
    await expect(adminPage.adminUserRow).toBeVisible();
    await expect(adminPage.engineerUserRow).toBeVisible();
    await expect(adminPage.viewerUserRow).toBeVisible();

    // Role badges in table
    await expect(adminPage.adminRoleBadge).toBeVisible();
    await expect(adminPage.engineerRoleBadge).toBeVisible();
    await expect(adminPage.viewerRoleBadge).toBeVisible();

    // Developer Tools section
    await expect(adminPage.developerToolsHeading).toBeVisible();
    await expect(adminPage.swaggerLink).toBeVisible();
    await expect(adminPage.graphqlLink).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // TC-069b Admin nav link visible in navbar for admin
  // -------------------------------------------------------------------------
  test('TC-069b Admin nav link visible in navbar for admin role @regression', async ({ page }) => {
    const adminPage = new AdminPage(page);
    await page.goto('/turbines');
    await page.waitForLoadState('domcontentloaded');

    await adminPage.assertAdminNavLinkVisible();
  });
});

// ---------------------------------------------------------------------------
// Engineer role — blocked from /admin
// ---------------------------------------------------------------------------

test.describe('Admin page — Engineer role RBAC', () => {
  test.use({ storageState: 'auth/engineer.json' });

  // -------------------------------------------------------------------------
  // TC-069c Engineer redirected from /admin; no Admin nav link
  // -------------------------------------------------------------------------
  test('TC-069c Engineer redirected from /admin; Admin nav link absent @smoke @regression', async ({ page }) => {
    const adminPage = new AdminPage(page);

    // No Admin link in navbar
    await page.goto('/turbines');
    await page.waitForLoadState('domcontentloaded');
    await adminPage.assertAdminNavLinkNotVisible();

    // Direct navigation to /admin → redirected away
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin$/, { timeout: WAIT });
  });
});

// ---------------------------------------------------------------------------
// Viewer role — blocked from /admin
// ---------------------------------------------------------------------------

test.describe('Admin page — Viewer role RBAC', () => {
  test.use({ storageState: 'auth/viewer.json' });

  // -------------------------------------------------------------------------
  // TC-069d Viewer redirected from /admin; no Admin nav link
  // -------------------------------------------------------------------------
  test('TC-069d Viewer redirected from /admin; Admin nav link absent @smoke @regression', async ({ page }) => {
    const adminPage = new AdminPage(page);

    await page.goto('/turbines');
    await page.waitForLoadState('domcontentloaded');
    await adminPage.assertAdminNavLinkNotVisible();

    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin$/, { timeout: WAIT });
  });
});
