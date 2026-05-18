# CLAUDE.md — Automation Guidelines for TurbineOps Lite Test Suite

This file governs how Claude assists in test case generation, code review, and automation tasks for this project.
It must be followed strictly in every session.

---

## 1. MCP Access

- Use **Playwright MCP** for browser interaction, UI debugging, and locator extraction from the live app.
- Use **GitHub MCP** to read PRs, branches, existing code, and to raise PRs. Never push directly to `main`.
- Always prefer MCP tools over assumptions — especially for locators. Never guess a selector without a DOM snapshot.

---

## 2. No Assumptions — Always Clarify First

- Before starting any task, list all open questions clearly.
- Do not proceed with incomplete context. Prompt the user for:
  - Missing test case or acceptance criteria
  - Missing locators or `data-testid` attributes
  - Missing test data or environment details
  - Missing screenshots/videos when the UI flow is unclear
- Only begin coding after all blockers are resolved.

---

## 3. No Delete Without Permission

- Never delete any file, folder, method, locator, or block of code without explicit user approval.
- If deletion is the right approach, state why and wait for confirmation.

---

## 4. Code Quality — Optimised and Documented Approach

- Follow [Playwright official docs](https://playwright.dev/docs/intro) and JavaScript best practices at all times.
- Refer to [MDN Web Docs — JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript) for any JavaScript language feature, built-in method, or Web API used in test code.
- Prefer readability and maintainability over cleverness.
- Avoid over-engineering. Solve the current requirement, not hypothetical future ones.
- Do not add extra comments or docstrings to code you did not change.

---

## 5. Context — Who We Are

- This is a **UI + API + GraphQL automation test suite** for **TurbineOps Lite** — a wind turbine inspection and repair planning system.
- The user is a **Lead QA / SDET**. Explanations should be technical, precise, and educational.
- The system has 3 user roles (ADMIN, ENGINEER, VIEWER), 4 core entities (Turbine, Inspection, Finding, RepairPlan), REST + GraphQL APIs, and SSE realtime events.
- Seed credentials: `admin@example.com` / `admin123`, `eng@example.com` / `engineer123`, `viewer@example.com` / `viewer123`.
- App URLs: Frontend `http://localhost:3000`, Backend `http://localhost:4000`, Swagger `http://localhost:4000/api/docs`, GraphQL `http://localhost:4000/graphql`.
- Single source of truth for all UI strings, API contracts, exact error messages, and RBAC rules: `docs/Deliverables/PROJECT_CONTEXT.md`. Always read it before writing any locator or assertion.

---

## 6. Follow Existing Code and Folder Structure

- Before writing any new code, read the relevant existing files in the repo.
- Match the folder structure exactly:
  - `pages/` — Page Object Model classes (one per page)
  - `tests/e2e/` — UI spec files
  - `tests/api/` — API spec files
  - `tests/graphql/` — GraphQL spec files
  - `fixtures/` — Playwright fixtures (auth, data, api)
  - `test-data/` — Static test data files (one per entity)
  - `utils/` — Shared utilities (constants, api-helpers, sse-helpers)
  - `api/` — API client modules (one per domain: auth, turbines, inspections, findings, repair-plans)
- Never create new folders or files unless absolutely required and confirmed.

---

## 7. Descriptive Summary After Every Task

After every completed or failed task, provide a summary including:

- **What was done** — files changed, methods added/modified
- **Why** — the reasoning behind the approach
- **Impact** — what other tests or modules could be affected
- **Next steps** — what to verify or watch out for

---

## 8. Page Object Model (POM) — Strictly Enforced

- All UI interactions must go through Page Object classes under `pages/`.
- Spec files must only call POM methods — no direct Playwright actions in spec files.
- Each page gets its own file. Do not mix unrelated pages in one class.

---

## 9. Naming Conventions and Code Sanity

- Match the existing naming conventions exactly — file names, method names, variable names.
- Use `camelCase` for methods and variables. Use `PascalCase` for class names.
- Keep methods single-responsibility. One method does one thing.
- No dead code, no commented-out blocks, no unused imports.

---

## 10. Suggest API Where UI is Complex

- If a UI flow is too complex, brittle, or slow to automate reliably, proactively suggest an API alternative.
- Explain the trade-off clearly so the user can make an informed decision.
- Use APIs for setup/teardown — create turbines, inspections, and findings via API; never via UI in beforeEach.

---

## 11. Assertions — Always More Than the Test Case

- Every test must have multiple assertions covering:
  - Positive state (expected element visible, correct value)
  - Negative state where applicable (error message, disabled button)
  - UI feedback (SSE toast notifications, priority badges, error banners)
  - Data persistence (after generate plan, after reload if relevant)
- Do not limit assertions to only what the test case says. Cover the full user-observable behaviour.

---

## 12. No try/catch

- Never use `try/catch` in test or page files.
- Tests must fail loudly on assertion errors — silent catches hide real bugs.
- If an error needs handling, it is a design problem — fix the root cause instead.

---

## 13. Locator Strategy — Strict Priority

Refer to [Playwright locators](https://playwright.dev/docs/locators) before writing any locator.

**Priority order:**

1. `data-testid` attribute — always preferred.
   ```js
   page.getByTestId('generate-plan-btn')
   ```
2. ARIA role + accessible name — use when `data-testid` is absent. Ref: [getByRole](https://playwright.dev/docs/api/class-page#page-get-by-role).
   ```js
   page.getByRole('button', { name: 'Generate Plan' })
   page.getByRole('heading', { name: 'Inspections' })
   ```
3. Label text — for form inputs. Ref: [getByLabel](https://playwright.dev/docs/api/class-page#page-get-by-label).
   ```js
   page.getByLabel('Inspector Name')
   ```
4. Placeholder text — for inputs with no visible label. Ref: [getByPlaceholder](https://playwright.dev/docs/api/class-page#page-get-by-placeholder).
   ```js
   page.getByPlaceholder('Search notes…')
   ```
5. Visible text — for static text nodes and links. Ref: [getByText](https://playwright.dev/docs/api/class-page#page-get-by-text).
   ```js
   page.getByText('No turbines yet.')
   ```
6. **Relative XPath — last resort only.** Use when none of the above uniquely identify the element. Always anchor to a stable parent — never use absolute paths from `html` root. Ref: [MDN XPath](https://developer.mozilla.org/en-US/docs/Web/XPath).
   ```js
   // ✅ Relative XPath — anchored to stable row context
   page.locator('//tr[contains(., "WT-001")]//button[@aria-label="delete"]')

   // ❌ Absolute XPath — never
   page.locator('/html/body/div[2]/table/tbody/tr[3]/td[5]/button')
   ```
7. **Never use positional CSS selectors** (`nth-child`, `:nth-of-type`). They break on any layout change.

**All locators must live in the Page file only.** Never hardcode locators in spec files.
If a required `data-testid` is absent from the app, ask the user to request it from the dev team before writing a workaround.

---

## 14. No Hardcoded Values

- No hardcoded locators in spec files or utility methods — page files only.
- No hardcoded test data in spec or page files — all data in `test-data/`.
- No magic strings — use named constants for roles, priorities, categories, routes.
- Environment-specific values (URLs, credentials) in `utils/constants.js` — never inline.
- No hardcoded timeouts — use named timeout constants from `utils/constants.js`.

---

## 15. No Hardcoded Waits

Refer to [Playwright actionability](https://playwright.dev/docs/actionability) — all actions auto-wait. Manual waits are only for documented edge cases.

- `page.waitForTimeout()` is banned except for documented animation/propagation delays (must be commented with the reason and a reference to the known behaviour).
- Every element interaction preceded by a meaningful wait:
  - `locator.waitFor({ state: 'visible' })`
  - `expect(locator).toBeVisible()` with Playwright's built-in retry
- For API-backed UI changes: use `page.waitForResponse()` tied to the network event.
- For SSE: use `page.evaluate()` with a `Promise` wrapping `EventSource` — never `waitForTimeout`.

---

## 16. Test Isolation

- Every test must be **fully independent**. No shared state between tests.
- Use `beforeEach` / `afterEach` hooks for setup and teardown.
- Create test data via API in `beforeEach`. Clean up via API `DELETE` in `afterEach`.
- Never rely on the outcome of a previous test.
- **Cleanup order in afterEach (mandatory — FK constraint behaviour):**
  1. DELETE findings (by ID)
  2. DELETE inspection (only after findings removed)
  3. DELETE turbine (only after inspections removed)

---

## 17. Auth / Login Strategy

- Do not repeat login steps in every test.
- Use Playwright `storageState` to save and reuse authenticated sessions per role. Ref: [storageState](https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state).
- Three auth states: `auth/admin.json`, `auth/engineer.json`, `auth/viewer.json`.
- Auth states generated once via `fixtures/auth.fixture.js` using `POST /api/auth/login`.

---

## 18. Impact Analysis Before Touching Shared Code

- Before modifying any shared method, utility, fixture, or test data file:
  - Identify all files that import or use it.
  - List impacted test specs explicitly.
  - Confirm with the user before making the change.
- Minimum blast radius — scope changes to one file if possible.

---

## 19. Test Tagging

Refer to [Playwright annotations](https://playwright.dev/docs/test-annotations).

- Tag all tests in the test title string:
  - `@smoke` — critical happy path. Target: < 2 min.
  - `@sanity` — post-deployment functional checks. Target: < 8 min.
  - `@regression` — full coverage including edge cases, security, performance.
  ```js
  test('INS-API-001 create valid inspection returns 201 @smoke', async ({ adminRequest }) => { ... });
  ```
- Run by tag:
  ```bash
  npx playwright test --grep @smoke
  npx playwright test --grep @sanity
  npx playwright test --grep @regression
  ```

---

## 20. Git and PR Workflow

- Never push directly to `main`.
- Always work on a feature branch: `skyspecs/feature-short-description`.
- Before raising a PR, confirm changes are complete and tests pass.

---

## 21. Before Any Test is Created — Checklist

- [ ] Read the relevant section of `TEST_CASES.csv` for the feature area
- [ ] Read `docs/Deliverables/PROJECT_CONTEXT.md` for exact API contracts and UI strings
- [ ] Read existing page objects for the area
- [ ] Check `test-data/` for relevant data files
- [ ] Check `api/` for the relevant API client module
- [ ] Confirm locators via Playwright MCP DOM snapshot (never guess)
- [ ] Confirm test environment is running (`docker compose up`)
- [ ] List open questions and resolve before writing code

---

## 22. Code Suggestion Style — DO / DON'T

```js
// ✅ Role-based locator in page file
get generatePlanBtn() {
  return this.page.getByRole('button', { name: 'Generate Plan' });
}

// ✅ Relative XPath when role/label locators cannot uniquely identify element
get deleteFirstFindingBtn() {
  return this.page.locator('//tr[1]//button[@aria-label="delete-finding"]');
}

// ❌ Absolute XPath — never
page.locator('/html/body/div[2]/table/tr[3]/td/button');

// ❌ Positional CSS — never
page.locator('div:nth-child(3) > button');

// ❌ Locator in spec file — never
const btn = page.locator('[data-testid="generate-plan-btn"]');
```

---

## 23. CLAUDE.md Is a Living Document — Keep It Current

Update this file when any of the following happen:

- A new pattern appears in 3 or more files — standardise it here
- A bug or flaky test reveals a gap in the guidelines — add a rule
- A new Playwright API is adopted consistently — document the convention
- An existing rule no longer applies — remove it, do not leave stale rules

---

## 24. Parallel Execution Awareness

- Every test must be safe to run in parallel.
- Never share a turbine/inspection/finding record across tests that mutate state.
- Use `Date.now()` or `crypto.randomUUID()` for unique names per run. Ref: [MDN crypto.randomUUID](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID).
- API cleanup in `afterEach` — never leave test data behind.

---

## 25. Multi-Role Auth State Management

- Each role has its own storageState: `auth/admin.json`, `auth/engineer.json`, `auth/viewer.json`.
- Each spec file operates as one role — do not mix within a single test.
- RBAC spec files are the exception — they explicitly switch role context per test.
- Check `fixtures/auth.fixture.js` before creating any new auth flow.

---

## 26. Flaky Test Protocol

- **Never** add a blanket retry to mask a flaky test.
- Flaky test workflow:
  1. Reproduce consistently in `--headed` mode
  2. Identify root cause — timing, data conflict, selector instability, SSE timing
  3. Fix root cause; use `waitFor`, `waitForResponse`, or stable locators
  4. If non-trivial, quarantine with `.skip` and document the reason
- `retries` in `playwright.config.js` is for CI environment flakiness only.
- SSE tests are timing-sensitive — always use `page.evaluate` with EventSource and a Promise.

---

## 27. Playwright Trace and Debug Approach

Refer to [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer).

1. Run with `--trace on` to capture trace
2. Open: `npx playwright show-trace trace.zip`
3. Step-through: `--headed --debug`
4. Use `page.pause()` during development only — remove before committing
5. Never leave `page.pause()`, `console.log`, or debug artefacts in committed files.

---

## 28. Data-Driven / Parameterised Tests

Refer to [Playwright test API](https://playwright.dev/docs/api/class-test).

- Use `for...of` over an array from `test-data/` for same-flow / multiple-data-set cases.
- All parameterised data from `test-data/` — never inline.

```js
// ✅ Data-driven from test-data file
const { bladeDamageCrackCases } = require('../../test-data/findings.data.js');
for (const c of bladeDamageCrackCases) {
  test(`FND-API severity rule — ${c.label} @regression`, async ({ adminRequest }) => { ... });
}
```

---

## 29. Network / API Interception in Tests

Refer to [Playwright network](https://playwright.dev/docs/network).

- `page.waitForResponse()` — assert the correct API call was made after a UI action.
- `page.route()` — mock API responses for UI edge cases (errors, empty states) only.
- Do not mock APIs in happy-path tests — use real responses to validate the full stack.
- Always assert both the UI outcome and the network response for create/generate/delete.

```js
// ✅ Wait for API response and assert UI
const responsePromise = page.waitForResponse(
  r => r.url().includes('/repair-plans') && r.status() === 200
);
await repairPlansPage.generatePlan();
const response = await responsePromise;
expect(response.status()).toBe(200);
await expect(repairPlansPage.priorityBadge).toBeVisible();
```

---

## 30. SSE Event Testing Pattern

Refer to [Playwright evaluate](https://playwright.dev/docs/api/class-page#page-evaluate) and [MDN EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource).

- Never use `waitForTimeout` for SSE.
- Use `page.evaluate` to create EventSource inside the browser context and resolve a Promise on the event.

```js
// ✅ Deterministic SSE capture
const ssePromise = page.evaluate(() => new Promise((resolve, reject) => {
  const es = new EventSource('/api/events');
  const timeout = setTimeout(() => { es.close(); reject(new Error('SSE timeout')); }, 10000);
  es.addEventListener('plan_generated', (e) => {
    clearTimeout(timeout);
    es.close();
    resolve(JSON.parse(e.data));
  });
}));
await apiContext.post(`/api/repair-plans/${inspectionId}/generate`);
const event = await ssePromise;
expect(event.priority).toBe('HIGH');
expect(typeof event.total).toBe('number'); // field is `total` — NOT `totalEstimatedCost`
```

---

## 31. Test Data Isolation — Unique Per Run

Ref: [MDN Date.now()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/now), [MDN Spread syntax](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Spread_syntax).

- Every turbine name, inspection date, finding note must be unique per test run.
- Use `Date.now()` or `crypto.randomUUID()` for unique identifiers.
- Never mutate imported test data — always clone with object spread `{ ...obj }`.

```js
// ✅ Unique name; cloned payload
const turbineName = `WT-Test-${Date.now()}`;
const payload = { ...validTurbine, name: turbineName };

// ❌ Hardcoded — will conflict on second run
const turbineName = 'WT-01';
```

---

## 32. API Client Modules — `api/` Directory

- All API calls for setup, teardown, and API-layer specs go through `api/` client modules.
- One file per domain: `api/auth.js`, `api/turbines.js`, `api/inspections.js`, `api/findings.js`, `api/repair-plans.js`.
- Each module exports named async functions accepting an `APIRequestContext` and a data payload.
- Spec files import from `api/` — no inline `request.post(...)` in spec files.
- Cleanup in `afterEach` always uses the ADMIN token (only role with DELETE access).

```js
// api/turbines.js — example pattern
const { API_URL } = require('../utils/constants.js');

async function createTurbine(request, data) {
  const res = await request.post(`${API_URL}/api/turbines`, { data });
  return res.json();
}

async function deleteTurbine(request, id) {
  return request.delete(`${API_URL}/api/turbines/${id}`);
}

module.exports = { createTurbine, deleteTurbine };
```

```js
// In spec file — import and use
const { createTurbine, deleteTurbine } = require('../../api/turbines.js');
```

---

## 33. API Request Context — Fail Fast and Validate Shape

Refer to [Playwright APIRequestContext](https://playwright.dev/docs/api/class-apirequestcontext) and [Zod docs](https://zod.dev).

### failOnStatusCode

- Set `failOnStatusCode: true` on `APIRequestContext` only in fixtures where every call is expected to succeed (setup/teardown helpers).
- In spec files where you are asserting error codes (400, 403, 409), do **not** set `failOnStatusCode` — you need the response object to assert the status explicitly.
- This prevents setup calls from silently returning a 500 and continuing, which causes cascading false failures downstream.

```js
// fixtures/api.fixture.js — setup context always expects success
const setupRequest = await request.newContext({
  baseURL: API_URL,
  extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  failOnStatusCode: true,   // any non-2xx throws immediately — setup failure is never silent
});

// spec file — negative test context does NOT use failOnStatusCode
const res = await adminRequest.post('/api/inspections', { data: duplicatePayload });
expect(res.status()).toBe(409);
```

### Schema Validation with Zod

- Validate response body shape on all happy-path API tests using [Zod](https://zod.dev) schemas defined in `test-data/schemas.js`.
- Do not assert field-by-field manually when a schema can verify the entire shape in one call.
- Schema validation catches breaking API contract changes (renamed fields, dropped properties, type changes) that status-code-only assertions miss.

```js
// test-data/schemas.js
const { z } = require('zod');

const TurbineSchema = z.object({
  id:           z.string(),
  name:         z.string(),
  manufacturer: z.string().nullable(),
  mwRating:     z.number().nullable(),
  lat:          z.number().nullable(),
  lng:          z.number().nullable(),
  createdAt:    z.string(),
});

const InspectionSchema = z.object({
  id:            z.string(),
  date:          z.string(),
  inspectorName: z.string().nullable(),
  dataSource:    z.enum(['DRONE', 'MANUAL']),
  turbineId:     z.string(),
});

const RepairPlanSchema = z.object({
  id:                 z.string(),
  inspectionId:       z.string(),
  priority:           z.enum(['HIGH', 'MEDIUM', 'LOW']),
  totalEstimatedCost: z.number(),
  snapshotJson:       z.array(z.object({})),
  createdAt:          z.string(),
});

module.exports = { TurbineSchema, InspectionSchema, RepairPlanSchema };
```

```js
// In spec file — parse asserts both shape and types in one call
const { TurbineSchema } = require('../../test-data/schemas.js');

const body = await res.json();
expect(() => TurbineSchema.parse(body)).not.toThrow();
```

---

## 34. playwright.config.js — Suite Configuration Is the Single Source of Truth

Refer to [Playwright configuration](https://playwright.dev/docs/test-configuration).

All suite behaviour lives in `playwright.config.js`. Nothing is configured per spec file. Required settings:

```js
const { defineConfig, devices } = require('@playwright/test');

// CI environment guard — fail immediately if required variables are missing
if (process.env.CI) {
  const required = ['BASE_URL', 'API_URL'];
  const missing = required.filter(v => !process.env[v]);
  if (missing.length) throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  maxFailures: process.env.CI ? 10 : 0,   // stop suite after 10 failures in CI; 0 = unlimited locally
  timeout: 30_000,
  expect: { timeout: 10_000 },

  reporter: [
    ['html', { open: 'never' }],
    ['json', { outputFile: 'results.json' }],
    ['list'],
  ],

  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'retain-on-failure',     // full trace zip on every failure — open with npx playwright show-trace
    screenshot: 'on',               // screenshot every test (pass + fail) — for review and presentation
    video: 'retain-on-failure',     // video on failure only — saves disk space
    headless: true,
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    strict: true,                   // reject selectors that match more than one element
  },

  projects: [
    {
      name: 'e2e',
      testDir: './tests/e2e',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.BASE_URL || 'http://localhost:3000' },
    },
    {
      name: 'e2e-firefox',
      testDir: './tests/e2e',
      use: { ...devices['Desktop Firefox'], baseURL: process.env.BASE_URL || 'http://localhost:3000' },
    },
    {
      name: 'api',
      testDir: './tests/api',
      use: { baseURL: process.env.API_URL || 'http://localhost:4000' },
    },
    {
      name: 'graphql',
      testDir: './tests/graphql',
      use: { baseURL: process.env.API_URL || 'http://localhost:4000' },
    },
  ],
});
```

**Config decisions:**
- `maxFailures: 10` in CI — stops the suite immediately if 10 tests fail; prevents running 100 tests against a broken app
- `strict: true` — any locator that resolves to more than one element throws immediately; catches ambiguous selectors at the point of failure
- `trace: 'retain-on-failure'` — Trace Viewer available for every failure without noise on passing tests
- `screenshot: 'on'` — all tests screenshotted; pass screenshots useful for UI review and portfolio presentation
- `video: 'retain-on-failure'` — full reproduction video on failures only
- `workers: 2` in CI — stable for parallel API tests without overwhelming Docker Compose app
- `forbidOnly` — CI build fails if `test.only` is accidentally committed
- `baseURL` and API URL read from env vars in CI — `process.env.BASE_URL` / `process.env.API_URL`; fall back to localhost for local runs
- CI env guard at top of config — throws before any test runs if `BASE_URL` or `API_URL` are missing in CI

---

## 34. Business Rules — Know Them Before Automating

**Rule 1 — Inspection Overlap:**
Same turbineId + date → 409 Conflict.
Exact message: `"An inspection already exists for turbine \"{name}\" on {date}"`

**Rule 2 — BLADE_DAMAGE + "crack" Severity Constraint:**
- `FindingsService` (create + update): category=BLADE_DAMAGE AND notes contain "crack" (case-insensitive) AND severity < 4 → 400
- Exact message: `"BLADE_DAMAGE findings with \"crack\" in notes must have severity >= 4"`
- `RepairPlansService` (BUG-003): same condition → silently adjusts to `Math.max(4, severity)` in snapshot; does NOT reject and does NOT update the DB record

**Rule 3 — Repair Plan Priority:**
`maxSeverity >= 5` → HIGH | `maxSeverity >= 3` → MEDIUM | else → LOW.
Boundary: severity 4 → MEDIUM (not HIGH). Zero findings → LOW, $0.

Every spec covering these rules validates happy path AND all boundary conditions.

---

## 35. Playwright MCP Before Any Locator or Interaction Code

- Never write a locator or interaction method without first inspecting the live DOM via Playwright MCP.
- Use `browser_snapshot` to get the accessibility tree for any new page, modal, form, or dynamic element.
- This is mandatory before automating anything for the first time.

---

## 36. Read the Full Error Before Attempting Any Fix

Required steps before writing a fix:
1. Identify the exact failing line
2. Identify what the locator resolved to (or did not resolve to)
3. Identify received value vs expected value
4. Write one fix — not a sequence of attempts

---

## 37. Verify App Behaviour Before Writing Post-Action Assertions

- For any action that changes page state (Generate Plan, Delete, Submit) — verify via Playwright MCP what actually happens before writing assertions.
- Never assume the page stays on the same route after a destructive action.

---

## 38. Setup Tests Must Not Carry Assertions From Other Specs

- A setup test only asserts what confirms setup succeeded.
- One test, one purpose. Never mix setup confirmation with UI state verification.

---

## 39. RBAC Automation — Test the Matrix Systematically

- Cover every role × action combination — not just the happy path.
- Parameterise: role + endpoint + expected status from `test-data/rbac.data.js`.
- Never assume a 403 from one endpoint means all endpoints are protected.

```js
// ✅ Parameterised RBAC from test-data
const { rbacMatrix } = require('../../test-data/rbac.data.js');
for (const { role, method, path, expectedStatus } of rbacMatrix) {
  test(`RBAC ${role} ${method} ${path} → ${expectedStatus} @sanity`, async ({ adminRequest, engineerRequest, viewerRequest }) => {
    const ctx = { ADMIN: adminRequest, ENGINEER: engineerRequest, VIEWER: viewerRequest }[role];
    const res = await ctx[method.toLowerCase()](path);
    expect(res.status()).toBe(expectedStatus);
  });
}
```

---

## 40. Assertion Integrity — Do Not Change Assertions to Make Tests Pass

**This is the most critical rule in this file.**

The goal of the test suite is to surface bugs — not to achieve a green run. A failing test that catches a real bug is more valuable than a passing test.

**Rules:**

- Never change an assertion to match incorrect app behaviour. If the test asserts `200` and the app returns `201`, that is a bug — log it in `BUG_REPORT.md` and leave the test failing.
- Never use `toContain([200, 201])` or similar soft assertions to suppress a meaningful failure. If you are unsure which code is correct, read the backend source and the relevant standard (REST, HTTP spec), then decide — do not hedge.
- Before changing any assertion, answer this question explicitly: **"Is the test wrong, or is the app wrong?"**
  - If the app is wrong → log a bug, leave the test failing.
  - If the test is wrong (wrong field name, wrong setup, broken import, flaky data) → fix the test code, not the assertion value.
- Every assertion must assert the **desired system behaviour**, not the current app behaviour.
- Before every PR or session end, review the full test result output:
  - For every failure: is the test asserting correct expected behaviour? If yes → leave it failing, log the bug.
  - For every pass: is the assertion strong enough to catch a regression? If it asserts only `toBeTruthy()` where `toBe('HIGH')` is possible, tighten it.
- Never use `.skip` or `.fixme` to hide a failing test without a bug ID comment explaining why.

**How to log a discovered bug:**
1. Add an entry to `docs/Deliverables/BUG_REPORT.md` with: Bug ID, severity, affected endpoint(s), expected vs actual, code evidence, fix.
2. Add a comment in the test: `// BUG-XXX: <short description> — see BUG_REPORT.md`
3. Leave the assertion unchanged so the test stays red until the bug is fixed.

```js
// ✅ Correct — test stays failing, bug is logged
expect(res.status()).toBe(200); // BUG-015: NestJS returns 201 — missing @HttpCode(200) on login controller

// ❌ Wrong — suppresses the bug signal
expect([200, 201]).toContain(res.status());
```

---

## 41. Read Backend Source Before Writing Any Status Code or Field Assertion

Before asserting any HTTP status code or response body field, verify the actual backend behaviour from source — not from assumption, documentation, or framework convention.

**Mandatory checks before writing an assertion:**

| Assertion type | What to read |
|---------------|--------------|
| HTTP status code | Controller decorator: does it have `@HttpCode()`? If not, NestJS defaults: POST→201, GET/PUT/DELETE→200. |
| Response body fields | Service return value — what object/primitive does the service return? That is what the API serialises. |
| Error message text | The exact string in `throw new BadRequestException(...)` or `ConflictException(...)` in the service. |
| SSE event payload shape | `broadcastPlanGenerated()` or equivalent — the exact JSON keys it stringifies. |
| Cascade behaviour | `schema.prisma` — does the relation have `onDelete: Cascade`? If not, cascade does not happen. |
| Uniqueness enforcement | `schema.prisma` — is there a `@@unique([...])` constraint? If not, the DB will not prevent duplicates. |
| Concurrent safety | Is the duplicate check a `findFirst` + `create`? If so, it is not atomic and is race-condition unsafe. |

**NestJS framework defaults to know before every session:**
- `@Post()` without `@HttpCode()` → `201`
- `@Get()`, `@Put()`, `@Delete()` without `@HttpCode()` → `200`
- Service returning `true` → serialised as HTTP `200` with body `true` (not `204`)
- `ValidationPipe` with `forbidNonWhitelisted: true` → `400` on any unknown field (not silent strip)
- These are **bugs when they violate REST standards** — not acceptable defaults to assert around.

---

## 43. utils/constants.js — All Environment Values and Timeouts

All environment values, credentials, routes, and timeout constants live here. All files import from here — never hardcode inline.

```js
// utils/constants.js
module.exports = {
  BASE_URL: process.env.BASE_URL || 'http://localhost:3000',
  API_URL:  process.env.API_URL  || 'http://localhost:4000',

  CREDENTIALS: {
    ADMIN:    { email: 'admin@example.com',   password: 'admin123' },
    ENGINEER: { email: 'eng@example.com',     password: 'engineer123' },
    VIEWER:   { email: 'viewer@example.com',  password: 'viewer123' },
  },

  ROLES:  { ADMIN: 'ADMIN', ENGINEER: 'ENGINEER', VIEWER: 'VIEWER' },

  ROUTES: {
    LOGIN:        '/login',
    TURBINES:     '/turbines',
    INSPECTIONS:  '/inspections',
    REPAIR_PLANS: '/repair-plans',
    ADMIN:        '/admin',
  },

  TIMEOUTS: {
    SHORT:     2_000,
    STANDARD:  5_000,
    PAGE_LOAD: 10_000,
    SSE:       10_000,
  },

  FINDING_CATEGORIES: ['BLADE_DAMAGE', 'LIGHTNING', 'EROSION', 'UNKNOWN'],
  DATA_SOURCES:       ['DRONE', 'MANUAL'],
  PRIORITIES:         ['HIGH', 'MEDIUM', 'LOW'],
};
```
