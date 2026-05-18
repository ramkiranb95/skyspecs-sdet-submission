# PR_REVIEW_CHECKLIST.md — TurbineOps Lite Test Suite

**Prepared by:** Ram Kiran Balaji  
**Role:** Lead SDET / Test Architect  
**Applies to:** All PRs touching `tests/`, `pages/`, `api/`, `fixtures/`, `utils/`, `test-data/`

---

## Purpose

This checklist is the pre-merge quality gate for the TurbineOps Lite test suite. No PR is merged until all P1 items pass. It enforces the standards defined in `docs/Reference Docs/CLAUDE.md` — the agent constitution that governed the creation of this suite.

**Who runs this:** The PR Review Agent (automated) flags violations. The Lead SDET makes the final merge decision.

---

## How to Use

For each PR, work through the checklist in order. Mark each item:
- `✅ Pass` — compliant
- `❌ Fail` — violation found; block merge, add review comment with line reference
- `⚠️ Advisory` — not blocking; log as a comment for the author to address

P1 failures block merge. P2 requires resolution before next sprint. P3 is advisory only.

---

## P0 — PR Description Requirements (checked before any code review begins)

Every PR touching the test suite must include the following in its description. PRs missing any P0 item are returned to the author immediately — code review does not start.

### PR Description Template

```
## What was automated
<!-- Brief description of the feature or flow covered by this PR -->

## Test cases automated
<!-- List each test case ID or name added/modified in this PR -->
- [ ] TC-001 — Login with valid credentials @smoke
- [ ] TC-002 — Login with invalid password @sanity
- [ ] ...

## Test count
| Layer | Added | Modified | Removed |
|---|---|---|---|
| API | 0 | 0 | 0 |
| E2E | 0 | 0 | 0 |
| GraphQL | 0 | 0 | 0 |
| **Total** | **0** | **0** | **0** |

## Local run evidence
<!-- Attach one of the following: -->
<!-- Option 1 — Allure report screenshot (preferred) -->
<!-- Option 2 — Playwright HTML report screenshot -->
<!-- Option 3 — Terminal output showing pass/fail counts -->

<!-- Paste screenshot here or link to uploaded image -->

## Tags covered
- [ ] @smoke tests pass locally
- [ ] @sanity tests pass locally (if applicable)

## Bugs discovered
<!-- List any bugs found during this PR — must be logged in BUG_REPORT.md -->
- None
- BUG-XXX — short description
```

### P0 Checklist

| Check | Status | Notes |
|---|---|---|
| PR description includes list of test cases automated (ID + name + tag) | | |
| PR description includes test count table (added / modified / removed per layer) | | |
| PR description includes local run evidence — Allure screenshot, HTML report screenshot, or terminal output | | |
| PR description includes bugs discovered section (even if empty — must be explicit) | | |
| All new bugs referenced in the PR description are logged in `BUG_REPORT.md` with full details | | |

**How the PR Review Agent checks this:**
The agent reads the PR description text and flags if any of the four required sections are absent. It does not validate the content of the evidence — that is a human review responsibility.

---

## P1 — Blocking Checks (PR cannot merge until all pass)

### 1. Locator Quality

| Check | Status | Notes |
|---|---|---|
| All locators defined in `pages/` files only — none in spec files | | |
| No positional CSS selectors (`nth-child`, `nth-of-type`) | | |
| No absolute XPath from `html` root | | |
| No hardcoded `data-testid` strings in spec files | | |
| Locator priority followed: data-testid → ARIA role → label → placeholder → text → relative XPath | | |

**How to check:** Search the diff for `page.locator(`, `page.getByTestId(`, `page.getByRole(` — if any appear in a `tests/` spec file directly, fail this check.

---

### 2. Assertion Integrity

| Check | Status | Notes |
|---|---|---|
| No assertion value changed to match incorrect app behaviour without a BUG-XXX entry in BUG_REPORT.md | | |
| No soft-assertion suppression: `toContain([200, 201])`, `toBeGreaterThanOrEqual(200)` etc. | | |
| Every new test has at least one negative assertion (error state, forbidden access, or disabled element) | | |
| Every status code assertion verified against backend source (controller decorator + NestJS default) | | |
| Every response field assertion verified against service return value in backend source | | |

**Verification approach:** For every `expect(res.status()).toBe(X)` in the diff — confirm the reviewer has read the corresponding NestJS controller method. If the controller has `@Post()` with no `@HttpCode()`, default is 201. If the assertion says 200, that is a discovered bug — log it and leave the assertion as 200.

---

### 3. Test Isolation

| Check | Status | Notes |
|---|---|---|
| Every test creates its own data in `beforeEach` via API client — no shared state between tests | | |
| Every test cleans up in `afterEach` in FK constraint order: findings → inspection → turbine | | |
| No hardcoded entity IDs or static names — all unique via `Date.now()` or `crypto.randomUUID()` | | |
| No test depends on the outcome of a previous test | | |
| Cleanup uses ADMIN token only (only role with DELETE access) | | |

---

### 4. Code Structure and Safety

| Check | Status | Notes |
|---|---|---|
| No `try/catch` in test or page files | | |
| No `page.waitForTimeout()` without an explanatory comment citing the known behaviour | | |
| No `page.pause()`, `console.log()`, or debug artefacts committed | | |
| No `test.only()` committed — CI `forbidOnly` will catch this but check early | | |
| No bare `request.post(...)` in spec files — all API calls via `api/` client modules | | |

---

### 5. Business Rule Coverage

Any PR touching the following features must cover all listed conditions:

| Feature | Required coverage |
|---|---|
| Severity rule (BLADE_DAMAGE + crack) | Create with severity < 4 → 400; Create with severity >= 4 → 201; Update to severity < 4 → 400; RepairPlan snapshot adjusts silently (BUG-003) |
| Inspection overlap | Same turbineId + same date → 409 with exact message; different date → 201 |
| Repair plan priority | maxSeverity 2 → LOW; maxSeverity 3 → MEDIUM; maxSeverity 4 → MEDIUM; maxSeverity 5 → HIGH; zero findings → LOW, $0 |
| Cascade delete | Turbine with inspections → 500 (BUG-001); Inspection with findings → 500 (BUG-005) |

---

### 6. RBAC Coverage

| Check | Status | Notes |
|---|---|---|
| Any new endpoint has a corresponding entry in `test-data/rbac.data.js` | | |
| RBAC tests cover all three roles: ADMIN, ENGINEER, VIEWER | | |
| RBAC tests assert both the HTTP status and the UI element visibility where applicable | | |
| No assumption that a 403 on one endpoint implies protection on related endpoints | | |

---

## P2 — Required Before Next Sprint

### 7. Schema Validation

| Check | Status | Notes |
|---|---|---|
| All happy-path API tests validate response shape with a Zod schema from `test-data/schemas.js` | | |
| No new response shape introduced without a corresponding Zod schema | | |
| Schema validates field types, not just presence | | |

---

### 8. Test Tagging

| Check | Status | Notes |
|---|---|---|
| Every new test is tagged `@smoke`, `@sanity`, or `@regression` in the test title string | | |
| Smoke tests complete in under 2 minutes individually | | |
| Sanity suite completes in under 8 minutes total | | |

---

### 9. Bug Documentation

| Check | Status | Notes |
|---|---|---|
| Any bug found during PR work is logged in `BUG_REPORT.md` with: Bug ID, severity, area, description, evidence, expected vs actual | | |
| Any test left failing due to a known bug has a `// BUG-XXX: <description>` comment on the assertion | | |
| No `.skip` or `.fixme` used without a Bug ID comment explaining why | | |

---

### 10. SSE Tests (if applicable)

| Check | Status | Notes |
|---|---|---|
| No `waitForTimeout` used for SSE — EventSource + Promise pattern only | | |
| SSE timeout set to `TIMEOUTS.SSE` from `utils/constants.js` — not hardcoded | | |
| SSE test asserts the exact event field names from backend `broadcastPlanGenerated()` — not assumed | | |

---

## P3 — Advisory (logged, not blocking)

### 11. Code Quality

| Check | Status | Notes |
|---|---|---|
| Page object methods are single-responsibility — one method, one user action | | |
| Test titles describe behaviour, not implementation | | |
| No test imports from another test file | | |
| No dead code, commented-out blocks, or unused imports | | |
| Test data files cloned with spread before mutation — imported objects never mutated directly | | |

---

### 12. Parallel Safety

| Check | Status | Notes |
|---|---|---|
| No shared turbine/inspection/finding record mutated across tests that run in parallel | | |
| Unique identifiers used per test run — `Date.now()` or `crypto.randomUUID()` | | |

---

### 13. Playwright Best Practice — Optimisation Suggestions

The agent reviews each Playwright pattern against the [official Playwright documentation](https://playwright.dev/docs/intro) and flags where a more optimised or idiomatic approach exists. These are suggestions — not blocking — but adopting them improves suite stability and maintainability.

| Pattern found | Playwright-recommended alternative | Reference |
|---|---|---|
| `page.waitForSelector(...)` before interaction | Remove — all Playwright actions auto-wait for actionability | [Actionability](https://playwright.dev/docs/actionability) |
| `expect(locator.isVisible()).toBeTruthy()` | `await expect(locator).toBeVisible()` — built-in retry | [Assertions](https://playwright.dev/docs/test-assertions) |
| `page.click(selector)` | `locator.click()` — strict mode, auto-scroll, better errors | [Locators](https://playwright.dev/docs/locators) |
| `page.fill(selector, value)` | `locator.fill(value)` — same reason | [Locators](https://playwright.dev/docs/locators) |
| `page.waitForNavigation()` wrapped around a click | `await Promise.all([page.waitForURL(...), locator.click()])` — avoids race | [Navigations](https://playwright.dev/docs/navigations) |
| Multiple `expect` calls on the same locator | `await expect.soft(locator)...` for non-critical assertions — continues on failure | [Soft assertions](https://playwright.dev/docs/test-assertions#soft-assertions) |
| `page.route(...)` for all API calls including happy path | Mock only error/edge states — happy path should hit real responses | [Network](https://playwright.dev/docs/network) |
| Separate `beforeEach` creating data via UI form | Create via API in `beforeEach` — faster, more reliable, no UI dependency | [API testing](https://playwright.dev/docs/api-testing) |
| `locator.nth(0)` to pick first of many | Use a more specific locator — `nth()` is positional and fragile | [Locators](https://playwright.dev/docs/locators#lists) |
| `page.screenshot()` inside test body | Configure globally in `playwright.config.js` — `screenshot: 'only-on-failure'` | [Configuration](https://playwright.dev/docs/test-configuration) |

**How the agent applies this:**
For each pattern found in the diff, the agent posts an inline comment citing the specific Playwright docs page, explaining why the current approach is suboptimal, and showing the idiomatic replacement for that exact code.

**Example inline comment from agent:**
```
🔍 Test Architect Review

Issue: page.waitForSelector() before locator.click() is redundant.
Playwright's click() auto-waits for the element to be visible, enabled,
and stable before acting (Playwright Actionability docs). The extra wait
adds latency without adding reliability.

Suggested fix:
// Before:
await page.waitForSelector('[data-testid="submit-btn"]');
await page.click('[data-testid="submit-btn"]');

// After:
await turbinesPage.submitBtn.click();
// Playwright waits automatically — no manual wait needed.

Ref: https://playwright.dev/docs/actionability
```

---

## PR Review Decision

| Outcome | Condition |
|---|---|
| **Approve** | All P1 checks pass. P2 items have a resolution plan. P3 items logged as comments. |
| **Request Changes** | One or more P1 checks fail. PR is blocked until resolved. |
| **Approve with comments** | All P1 pass. One or more P2 items need resolution before next sprint. |

---

## Common Failure Patterns — Quick Reference

These are the most frequent violations found during review of this suite. Check these first.

| Pattern | Where to look | Rule |
|---|---|---|
| Locator in spec file | Search diff for `page.locator(` in `tests/` | CLAUDE.md Rule 13 |
| Status code assumed, not verified | Any `expect(res.status()).toBe(X)` — check controller source | CLAUDE.md Rule 41 |
| Missing `afterEach` cleanup | Any `beforeEach` with API create — confirm matching delete | CLAUDE.md Rule 16 |
| Assertion softened to make test pass | Any changed assertion value without BUG entry | CLAUDE.md Rule 40 |
| Hardcoded timeout | `waitForTimeout(2000)` — should use `TIMEOUTS.STANDARD` | CLAUDE.md Rule 15 |
| Missing negative test | New feature test — check for invalid input, forbidden access case | CLAUDE.md Rule 11 |
| Zod schema missing | New API response shape — check `test-data/schemas.js` | CLAUDE.md Rule 33 |

---

## Backend Source Reference — Before Every Status Code Assertion

| What to check | Where to look |
|---|---|
| HTTP status code | `backend/src/<domain>/<domain>.controller.ts` — does `@HttpCode()` exist? |
| Response body shape | `backend/src/<domain>/<domain>.service.ts` — what does the method return? |
| Error message text | `throw new BadRequestException(...)` or `ConflictException(...)` in the service |
| SSE event fields | `broadcastPlanGenerated()` in `sse.service.ts` — exact JSON keys |
| Cascade behaviour | `backend/prisma/schema.prisma` — `onDelete` clause on each relation |
| Uniqueness | `backend/prisma/schema.prisma` — `@@unique([...])` constraint |

---

*This checklist is a living document. Update it when a new pattern appears in 3 or more files, when a flaky test reveals a gap, or when a new Playwright API is adopted consistently.*
