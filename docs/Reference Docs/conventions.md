# Conventions — TurbineOps Lite Automation Test Suite

> Naming, POM rules, locators, assertions, timeouts, test data, helpers, do's & don'ts, reuse.

---

## 1. Naming

| Thing | Convention | Example |
|---|---|---|
| Classes | PascalCase | `LoginPage`, `RepairPlansPage`, `FindingsPage` |
| Methods | camelCase, verb-first | `clickGeneratePlan()`, `assertPriorityBadge()` |
| Static locators | `get` getter, noun | `get generatePlanBtn()`, `get priorityBadge()` |
| Dynamic locators | plain method, parametric | `turbineRow(name)`, `findingBySeverity(n)` |
| Timeout constants | UPPER_SNAKE_CASE | `STANDARD_WAIT`, `SHORT_WAIT`, `PAGE_LOAD` |
| Test data keys | camelCase | `bladeDamageWithCrack`, `validInspectionPayload` |
| Files (pages, utils, test-data) | camelCase | `LoginPage.js`, `findings.data.js`, `constants.js` |
| Spec files | kebab-case with suffix | `auth.spec.js`, `findings.api.spec.js`, `queries.spec.js` |

**Verb prefixes for POM methods:** `click*` · `verify*` · `assert*` · `enter*` · `select*` · `navigate*` · `generate*` · `search*` · `filter*`

---

## 2. Page Object Model Rules

1. One class per page. Constructor takes only `page` (the Playwright Page object).
2. Static locators → ES6 `get` getters. Dynamic locators (parameterised) → plain methods.
3. Every action method: `waitFor({ state: 'visible' })` **before** acting.
4. Every `assert*`/`verify*` method: `waitFor` then `expect(...).toBeVisible()` or appropriate assertion.
5. Import `expect` from `@playwright/test`. Import only needed timeout constants from `utils/constants.js`.
6. `module.exports = ClassName`. No test logic inside page objects.
7. Clear inputs before fill: `press('Control+a')` → `press('Delete')` → `fill(value)`.
8. All UI interactions through POM classes only — no direct Playwright calls in spec files.

---

## 3. Locator Priority

1. `[data-testid='...']` — always preferred. If missing, request from devs via PR comment.
2. ARIA role + accessible name: `page.getByRole('button', { name: 'Generate Plan' })`
3. ARIA label: `page.getByLabel('Severity')`
4. XPath with exact text: `//button[./span[text()='Save']]`
5. CSS with ID: `#turbine-name-input`
6. XPath with `contains()` — last resort only

**Rules:**
- No positional XPath (`//div[2]`). No styling-tied CSS classes.
- All locators live in the page file only — never in spec files or fixtures.
- Use `.first()` when a locator may match multiple elements.
- Always verify locators via Playwright MCP DOM snapshot before committing.

---

## 4. Assertions

```javascript
await expect(locator).toBeVisible();
await expect(locator).not.toBeVisible({ timeout: SHORT_WAIT });
await expect(locator).toHaveText('exact text');
await expect(locator).toContainText('partial text');
await expect(locator).toHaveValue('value');
await expect(locator).toBeEnabled();
await expect(locator).toBeDisabled();
await expect(locator).toHaveAttribute('data-priority', 'HIGH');
```

**Pattern:** always `waitFor({ state: 'visible' })` before asserting in `assert*` methods.
**Negative checks:** pass `{ timeout: SHORT_WAIT }` to `not.toBeVisible()`.
**Every test must cover:** positive state · negative/error state · UI feedback (SSE toast, error banner) · data persistence.
**No `try/catch`** in test or page files — tests must fail loudly.

---

## 5. Timeouts

Always import from `utils/constants.js`. Never hardcode numbers inline.

| Constant | Value | Use |
|---|---|---|
| `SHORT_WAIT` | 2,000ms | `not.toBeVisible()` checks, quick assertions |
| `STANDARD_WAIT` | 5,000ms | Default element wait (most interactions) |
| `API_WAIT` | 10,000ms | API-backed UI changes (generate plan, create) |
| `PAGE_LOAD` | 15,000ms | Full page navigation |
| `SSE_WAIT` | 10,000ms | SSE event timeout in `page.evaluate` |

Global config: test timeout `60,000ms`, expect timeout `10,000ms`. Do not override per-test unless justified.
`waitForTimeout()` is banned — use event-driven waits instead.

---

## 6. Test Data Files

- Location: `test-data/`, one file per entity.
  - `turbines.data.js` — valid/invalid turbine payloads
  - `inspections.data.js` — valid/invalid inspection payloads, overlap scenarios
  - `findings.data.js` — severity rule matrix (all BLADE_DAMAGE + crack combinations), boundary values
- Separate **valid payloads** from **invalid payloads** within each file using named exports.
- Use `Date.now()` in dynamic fields (names, dates) to ensure uniqueness per test run.
- No magic strings — use named constants for repeated values (roles, categories, priorities).
- No logic in data files — pure objects/arrays only.

```js
// ✅ DO: Named exports, no logic
const validTurbine = { name: `WT-${Date.now()}`, manufacturer: 'Vestas', mwRating: 3.5, lat: 55.6, lng: 12.5 };
const bladeDamageRejectedCases = [
  { label: 'severity-1', severity: 1, notes: 'crack on leading edge' },
  { label: 'severity-2', severity: 2, notes: 'micro-crack found' },
  { label: 'severity-3', severity: 3, notes: 'Crack (uppercase)' },
];
module.exports = { validTurbine, bladeDamageRejectedCases };
```

---

## 7. Helper Functions

| File | Function | Purpose |
|---|---|---|
| `utils/constants.js` | `BASE_URL`, `API_URL`, `CREDENTIALS` | URLs, credentials, timeout constants |
| `utils/api-helpers.js` | `loginAndGetToken(role)` | POST /api/auth/login, return access_token |
| `utils/api-helpers.js` | `createTurbine(token, data)` | POST /api/turbines |
| `utils/api-helpers.js` | `createInspection(token, data)` | POST /api/inspections |
| `utils/api-helpers.js` | `createFinding(token, data)` | POST /api/inspections/:id/findings |
| `utils/api-helpers.js` | `deleteTurbine(token, id)` | DELETE /api/turbines/:id (ADMIN only) |
| `utils/api-helpers.js` | `deleteInspection(token, id)` | DELETE /api/inspections/:id (ADMIN only) |
| `utils/sse-helpers.js` | `captureSSEEvent(page, eventName)` | Returns Promise that resolves on SSE event |

---

## 8. Do's and Don'ts

**Do:**
- `test.describe.serial()` for ordered flows (create → generate → assert)
- `waitFor` before every click and assertion
- `Date.now()` for unique test data names
- API cleanup in `afterEach` using ADMIN token
- `page.waitForResponse()` for API-backed UI changes
- SSE capture via `page.evaluate` with EventSource + Promise

**Don't:**
- Hardcode timeouts (`waitForTimeout(3000)` is banned)
- Hardcode URLs or credentials in spec or page files
- Login in individual tests — use storageState fixtures
- Add test logic in page objects
- Use `page.locator()` directly in spec files
- Leave `page.pause()` or debug `console.log` in committed code
- Guess locators without a Playwright MCP DOM snapshot first

---

## 9. Reusing Existing Methods

**Search before writing.** Check `pages/`, `utils/`, `fixtures/` first.

| Situation | Action |
|---|---|
| Method exists, same behaviour | Reuse — do not duplicate |
| Method exists in another page class | Extract to `utils/api-helpers.js` or create a base class |
| Needs a small variation | Add an optional parameter to the existing method |
| No match found | Create new, following naming conventions |

**Checklist before adding a new method:**
- [ ] Searched `pages/` for existing POM method
- [ ] Searched `utils/api-helpers.js` for utility
- [ ] Searched `fixtures/` for fixture helper
- [ ] Confirmed no existing method can be extended

---

## 10. Spec File Structure

```javascript
const { test, expect } = require('@playwright/test');
const LoginPage = require('../../pages/LoginPage.js');
const { STANDARD_WAIT } = require('../../utils/constants.js');
const { validTurbine } = require('../../test-data/turbines.data.js');

test.describe('Feature Name @smoke @sanity', () => {
  let loginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    // setup via API, not UI
  });

  test.afterEach(async ({ request }) => {
    // API cleanup
  });

  test('TC-001: Scenario description', async ({ page }) => {
    // POM calls only — no direct Playwright in spec
  });
});
```

**Rules:**
- At least one tag in the describe string: `@smoke`, `@sanity`, `@regression`.
- Case ID in every test name: `TC-001:`, `API-001:`, `GQL-001:`, `SEC-001:`.
- Auth via storageState fixtures — never login in individual tests.
- `beforeEach` for per-test setup. `afterEach` for cleanup.
- For ordered multi-step flows (create → generate → verify): use `test.describe.serial()`.

---

## 11. Case ID Prefix Convention

| Layer | Prefix | Example |
|---|---|---|
| UI / E2E | `UI-` | `UI-001` |
| API | `API-` | `API-001` |
| GraphQL | `GQL-` | `GQL-001` |
| Security | `SEC-` | `SEC-001` |
| Performance | `PERF-` | `PERF-001` |
| DB Consistency | `DB-` | `DB-001` |
