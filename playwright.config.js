// @ts-check
const { defineConfig, devices } = require('@playwright/test');

/** @type {import('@playwright/test').PlaywrightTestConfig} */
module.exports = defineConfig({
  /* Fail CI if test.only was accidentally left in */
  forbidOnly: !!process.env.CI,

  /* 1 retry on failure — absorbs transient flakiness without hiding real breaks */
  retries: 1,

  /* Single worker — tests share state (storageState, API data); serial is safest */
  workers: 1,

  /* Reporters: Allure (primary) + HTML (backup) + JSON (CI artifact) + list (terminal) */
  reporter: [
    ['allure-playwright', {
      resultsDir: 'allure-results',
      detail: true,
      suiteTitle: true,
    }],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'playwright-report/results.json' }],
    ['list'],
  ],

  /* Global settings applied to all projects unless overridden */
  use: {
    /* Trace only on retry — keeps report size manageable; open with: npx playwright show-trace */
    trace: 'on-first-retry',
    /* Screenshot on every failure */
    screenshot: 'only-on-failure',
    /* Video retained only on failures */
    video: 'retain-on-failure',
  },

  projects: [
    /*
     * E2E — full browser, targets the React frontend
     */
    {
      name: 'e2e',
      testDir: './tests/e2e',
      fullyParallel: false, // spec files run serially; order below matches lifecycle
      // Execution sequence: auth → turbines → inspections → findings → repairPlans → admin
      testMatch: [
        'auth.spec.js',
        'turbines.spec.js',
        'inspections.spec.js',
        'findings.spec.js',
        'repairPlans.spec.js',
        'admin.spec.js',
        'ux.spec.js',
      ],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3000',
      },
    },

    /*
     * API — no browser, targets the NestJS backend directly
     */
    {
      name: 'api',
      testDir: './tests/api',
      fullyParallel: true, // API tests are fully independent
      use: {
        baseURL: 'http://localhost:4000',
        extraHTTPHeaders: {
          'Content-Type': 'application/json',
        },
      },
    },

    /*
     * GraphQL — no browser, targets /graphql endpoint
     */
    {
      name: 'graphql',
      testDir: './tests/graphql',
      fullyParallel: true,
      use: {
        baseURL: 'http://localhost:4000',
        extraHTTPHeaders: {
          'Content-Type': 'application/json',
        },
      },
    },

    /*
     * Firefox — cross-browser parity, same spec files as e2e
     */
    {
      name: 'e2e-firefox',
      testDir: './tests/e2e',
      fullyParallel: false,
      testMatch: [
        'auth.spec.js',
        'turbines.spec.js',
        'inspections.spec.js',
        'findings.spec.js',
        'repairPlans.spec.js',
        'admin.spec.js',
        'firefox.spec.js',
      ],
      use: {
        ...devices['Desktop Firefox'],
        baseURL: 'http://localhost:3000',
      },
    },

    /*
     * Mobile viewport — responsive layout validation (iPhone 14)
     * Commented out — mobile locators require dedicated POM updates for 375px layout.
     * Covered by manual exploratory testing. Re-enable when mobile-specific locators are built.
     */
    // {
    //   name: 'e2e-mobile',
    //   testDir: './tests/e2e',
    //   fullyParallel: false,
    //   testMatch: [
    //     'auth.spec.js',
    //     'turbines.spec.js',
    //     'inspections.spec.js',
    //     'findings.spec.js',
    //     'repairPlans.spec.js',
    //     'admin.spec.js',
    //   ],
    //   use: {
    //     ...devices['iPhone 14'],
    //     baseURL: 'http://localhost:3000',
    //   },
    // },

    /*
     * WebKit (commented out — not in scope for this submission)
     * {
     *   name: 'webkit',
     *   testDir: './tests/e2e',
     *   use: { ...devices['Desktop Safari'], baseURL: 'http://localhost:3000' },
     * },
     */
  ],
});
