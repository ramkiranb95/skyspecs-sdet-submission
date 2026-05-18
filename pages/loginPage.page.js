// @ts-check
'use strict';

const { expect } = require('@playwright/test');
const { WAIT } = require('../utils/constants.js');

class LoginPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Email: input[type=email] with id="email" and <label for="email"> — getByRole('textbox') works
    // Password: input[type=password] — NOT a textbox role in ARIA; use #password id
    this.emailInput    = page.getByRole('textbox', { name: 'Email' });
    this.passwordInput = page.locator('#password');
    this.submitBtn     = page.getByRole('button', { name: 'Sign In' });
    // Error is a generic div — no alert role; match by exact text
    this.errorMessage  = page.getByText('Invalid email or password.');
    // Demo credentials section — plain div with paragraph "Demo credentials"
    this.demoCredentials = page.getByText('Demo credentials');
  }

  async navigate() {
    // Clear auth so React doesn't redirect away from /login
    await this.page.goto('/login');
    await this.page.evaluate(() => localStorage.clear());
    await this.page.reload();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async login(email, password) {
    await this.emailInput.waitFor({ state: 'visible', timeout: WAIT });
    await this.emailInput.press('Control+a');
    await this.emailInput.press('Delete');
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitBtn.click();
  }

  async assertErrorVisible(partialMessage) {
    await this.errorMessage.waitFor({ state: 'visible', timeout: WAIT });
    await expect(this.errorMessage).toContainText(partialMessage);
  }

  async assertRedirectedToTurbines() {
    await this.page.waitForURL('**/turbines', { timeout: WAIT });
  }
}

module.exports = LoginPage;
