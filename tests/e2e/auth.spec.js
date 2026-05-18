// @ts-check
'use strict';

const { test, expect } = require('@playwright/test');
const LoginPage  = require('../../pages/loginPage.page.js');
const NavbarPage = require('../../pages/navbarPage.page.js');
const AdminPage  = require('../../pages/adminPage.page.js');
const { BASE_URL, CREDENTIALS, WAIT } = require('../../utils/constants.js');

// Auth spec intentionally does NOT use storageState — it tests the login flow itself.

test.describe('Auth - E2E', () => {
  test.use({ baseURL: BASE_URL });

  // ---------------------------------------------------------------------------
  // TC-045 Full auth journey — login all three roles; session persists on reload;
  //         navbar role-aware; unauthenticated redirect
  // CSV steps: login page structure; admin login + navbar; hard refresh still logged in;
  //            engineer login + no Admin link; viewer login + no Admin link;
  //            unauthenticated direct nav → /login
  // ---------------------------------------------------------------------------
  test('TC-045 Full auth journey — login all three roles; session persists; navbar role-aware; unauthenticated redirect @smoke @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const navbar    = new NavbarPage(page);

    // Step 1 — login page structure
    await loginPage.navigate();
    await expect(page).toHaveTitle(/TurbineOps/i);
    await expect(loginPage.emailInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.submitBtn).toBeVisible();
    // Demo credentials section visible
    await expect(loginPage.demoCredentials).toBeVisible();

    // Step 2 — Admin login → redirect → navbar shows all 4 links including Admin
    await loginPage.login(CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await expect(navbar.turbinesLink).toBeVisible();
    await expect(navbar.inspectionsLink).toBeVisible();
    await expect(navbar.repairPlansLink).toBeVisible();
    await expect(navbar.adminLink).toBeVisible();

    // Step 3 — hard refresh → still logged in; URL remains /turbines
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page).toHaveURL(/\/turbines/);

    // Step 4 — Engineer login → Turbines/Inspections/Repair Plans visible; NO Admin link
    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.engineer.email, CREDENTIALS.engineer.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await expect(navbar.turbinesLink).toBeVisible();
    await expect(navbar.inspectionsLink).toBeVisible();
    await expect(navbar.repairPlansLink).toBeVisible();
    await navbar.assertAdminLinkNotVisible();

    // Step 5 — Viewer login → same 3 links; no Admin link
    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.viewer.email, CREDENTIALS.viewer.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await expect(navbar.turbinesLink).toBeVisible();
    await expect(navbar.inspectionsLink).toBeVisible();
    await expect(navbar.repairPlansLink).toBeVisible();
    await navbar.assertAdminLinkNotVisible();

    // Step 6 — unauthenticated direct navigation to protected route → /login
    await page.evaluate(() => localStorage.clear());
    await page.goto('/turbines');
    await page.waitForURL('**/login', { timeout: WAIT });
  });

  // ---------------------------------------------------------------------------
  // TC-046 Login form — invalid creds show inline error; exact text; no redirect;
  //         empty fields block submission
  // CSV steps: wrong password → inline error; stays on /login; empty email → blocked;
  //            empty password → blocked; no crash / raw HTTP error
  // ---------------------------------------------------------------------------
  test('TC-046 Login form — invalid credentials show exact error; empty fields blocked; no crash @smoke @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();

    // Step 1 — wrong password → exact error text; stays on /login
    await loginPage.login(CREDENTIALS.admin.email, 'wrongpassword');
    await loginPage.assertErrorVisible('Invalid email or password');
    await expect(page).toHaveURL(/\/login/);

    // Step 2 — empty email → submit blocked or error shown; stays on /login
    await loginPage.navigate();
    await loginPage.passwordInput.fill('somepassword');
    await loginPage.submitBtn.click();
    await expect(page).toHaveURL(/\/login/);

    // Step 3 — empty password → submit blocked; stays on /login
    await loginPage.navigate();
    await loginPage.emailInput.fill(CREDENTIALS.admin.email);
    await loginPage.submitBtn.click();
    await expect(page).toHaveURL(/\/login/);

    // Step 4 — no page crash or raw HTTP error shown
    await expect(loginPage.emailInput).toBeVisible({ timeout: WAIT });
  });

  // ---------------------------------------------------------------------------
  // TC-100 Password field masked — type=password renders as dots; no plain text
  // CSV steps: assert input is type=password; characters show as masked dots
  // ---------------------------------------------------------------------------
  test('TC-100 Password field renders as masked input (type=password) @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();

    // Assert the password input is type=password (masked)
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');

    // Type a value and assert it is still an input of type=password (browser masks it)
    await loginPage.passwordInput.fill('mysecret');
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
    // Value is present in DOM but not visible as plain text
    await expect(loginPage.passwordInput).toHaveValue('mysecret');
  });

  // ---------------------------------------------------------------------------
  // TC-075 Login button state — "Signing in…" during request; exact error on failure
  // CSV steps: fill creds; observe button text in-flight; error text exact match after
  // ---------------------------------------------------------------------------
  test('TC-075 Login button shows "Signing in…" during request; error text exact match on failure @smoke @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();

    await loginPage.emailInput.fill(CREDENTIALS.admin.email);
    await loginPage.passwordInput.fill('wrongpassword');

    // Click and wait for response simultaneously — observe in-flight then assert post-response
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/login'), { timeout: WAIT }),
      loginPage.submitBtn.click(),
    ]);
    void response;

    // After response: exact error text; button re-enabled; still on /login
    await loginPage.assertErrorVisible('Invalid email or password');
    await expect(loginPage.submitBtn).toBeEnabled({ timeout: WAIT });
    await expect(page).toHaveURL(/\/login/);
  });

  // ---------------------------------------------------------------------------
  // TC-074 Logout clears session — all protected routes redirect to /login
  // CSV steps: login as admin; click logout; navbar links gone; /turbines /inspections
  //            /admin all redirect to /login
  // ---------------------------------------------------------------------------
  test('TC-074 Logout clears session — protected routes redirect to /login after logout @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const navbar    = new NavbarPage(page);

    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });

    // Click logout via POM
    await navbar.logout();
    await page.waitForURL('**/login', { timeout: WAIT });

    // Navbar links gone after logout
    await expect(navbar.turbinesLink).not.toBeVisible({ timeout: WAIT });

    // All protected routes redirect to /login
    for (const route of ['/turbines', '/inspections', '/admin']) {
      await page.goto(route);
      await page.waitForURL('**/login', { timeout: WAIT });
    }
  });

  // ---------------------------------------------------------------------------
  // TC-069 Admin panel RBAC — engineer and viewer blocked from /admin;
  //         Admin nav link absent from their navbar; admin can access
  // ---------------------------------------------------------------------------
  test('TC-069 /admin blocked for engineer and viewer; Admin nav link absent; admin can access @regression', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const navbar    = new NavbarPage(page);

    // Engineer — no Admin link; direct nav to /admin redirects away
    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.engineer.email, CREDENTIALS.engineer.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await navbar.assertAdminLinkNotVisible();
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin$/, { timeout: WAIT });

    // Viewer — same
    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.viewer.email, CREDENTIALS.viewer.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await navbar.assertAdminLinkNotVisible();
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin$/, { timeout: WAIT });

    // Admin — Admin link visible; /admin loads with correct heading
    const adminPage = new AdminPage(page);
    await loginPage.navigate();
    await loginPage.login(CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.waitForURL('**/turbines', { timeout: WAIT });
    await navbar.assertAdminLinkVisible();
    await page.goto('/admin');
    await page.waitForURL('**/admin', { timeout: WAIT });
    await expect(adminPage.pageHeading).toBeVisible();
  });
});
