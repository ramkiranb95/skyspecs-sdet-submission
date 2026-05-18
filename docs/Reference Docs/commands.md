# Commands — TurbineOps Lite Automation Test Suite

> Start the app, run tests by layer/tag/scope, view Allure and Playwright reports, debug failures.

Root README: [`../../README.md`](../../README.md)

---

## 1. Start the application

Run from the SUT directory (not the skyspecs test root):

```bash
cd docs/turbineops-demo-main

# First time — build images, migrate, seed
cp .env.example .env    # if .env does not exist yet
docker compose up --build

# Subsequent runs
docker compose up -d

# Health check
curl http://localhost:4000/api/healthz
# Expected: {"status":"ok"}
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:4000 |
| Swagger | http://localhost:4000/api/docs |
| GraphQL | http://localhost:4000/graphql |

Return to **skyspecs** root for all test commands below.

---

## 2. One-time test setup (skyspecs root)

```bash
npm install
npx playwright install chromium firefox
node fixtures/auth.fixture.js   # writes auth/*.json — required before E2E
```

Re-run `node fixtures/auth.fixture.js` after DB reset or expired JWTs.

---

## 3. Running tests

### Full suite

```bash
npm run test:all
# same as: npx playwright test
```

Runs all projects: `api`, `graphql`, `e2e`, `e2e-firefox`.

### By layer

```bash
npm run test:api
npm run test:graphql
npm run test:ui          # E2E Chrome only (--project=e2e)
```

### By tag

```bash
npm run test:smoke
npm run test:sanity
npm run test:regression

# Or with npx
npx playwright test --grep "@smoke"
npx playwright test --grep "@smoke|@sanity"
```

Tags are declared on `test.describe`, e.g. `test.describe('Auth @smoke @regression', ...)`.

### Scoped suites

```bash
npm run test:security    # tests/api/security.api.spec.js
npm run test:perf        # tests/api/performance.api.spec.js
npm run test:ux          # tests/e2e/ux.spec.js
npm run test:firefox     # --project=e2e-firefox
```

### Single file or test name

```bash
npx playwright test tests/api/findings.api.spec.js
npx playwright test tests/e2e/rbac.spec.js
npx playwright test --grep "severity rule"
npx playwright test --grep "TC-021"
```

---

## 4. Headed and debug mode

```bash
npx playwright test tests/e2e/ --headed
npx playwright test tests/e2e/auth.spec.js --headed --debug
npx playwright test --grep "TC-065" --headed --debug
```

---

## 5. Reports

### Allure (primary)

Configured in `playwright.config.js`. Every test run appends to `allure-results/` (gitignored).

```bash
# Full workflow
npm run test:all
npm run allure:generate    # → docs/Deliverables/reports/allure-report/
npm run allure:open

# Preview raw results without generating static HTML
npm run allure:serve
```

| Path | Role |
|---|---|
| `allure-results/` | Raw output per run |
| `docs/Deliverables/reports/allure-report/` | Static submission report |

### Playwright HTML (secondary)

Also generated each run (gitignored).

```bash
npm run report
# or: npx playwright show-report
```

Opens `playwright-report/` (default http://localhost:9323).

### Failure artifacts

| Artifact | Location |
|---|---|
| Traces | `test-results/<test>/trace.zip` — `npx playwright show-trace <path>` |
| Screenshots / video | `test-results/` (on failure) |

Trace policy: `on-first-retry` in config.

```bash
npx playwright test --trace on   # force trace on every test (debug only)
```

---

## 6. Flaky test protocol

1. Reproduce: `npx playwright test <file> --repeat-each 3`
2. Headed: add `--headed`
3. Inspect trace: `npx playwright show-trace test-results/.../trace.zip`
4. Common causes in this suite:
   - **SSE timing** — use `captureSSEEvent()` from `utils/sse-helpers.js`
   - **Data collision** — unique names via `Date.now()`
   - **API timing** — `page.waitForResponse()`, not fixed sleeps
   - **Locators** — role / test-id via MCP; avoid fragile XPath
5. Fix root cause; do not mask with extra retries.
6. Quarantine only with `test.skip('reason')` and document in `TEST_CASES.md`.

---

## 7. CI (GitHub Actions)

Workflow: `.github/workflows/playwright.yml` — smoke → API/GraphQL → E2E on push/PR.

```bash
CI=true npx playwright test
```

CI uploads `playwright-report/` artifacts. Allure raw results are produced locally the same way; generate HTML with `npm run allure:generate` for the demo bundle.

---

## 8. Cleanup / reset

From `docs/turbineops-demo-main`:

```bash
docker compose down -v
docker compose up --build
```

Then from skyspecs root:

```bash
node fixtures/auth.fixture.js
```

---

## Quick reference — npm scripts

| Script | Command |
|---|---|
| `test:all` | Full suite (all projects) |
| `test:api` | API project |
| `test:graphql` | GraphQL project |
| `test:ui` | E2E Chrome |
| `test:firefox` | E2E Firefox |
| `test:smoke` | `--grep @smoke` |
| `test:sanity` | `--grep @sanity` |
| `test:regression` | `--grep @regression` |
| `test:security` | Security spec |
| `test:perf` | Performance spec |
| `test:ux` | UX / a11y spec |
| `allure:generate` | Build HTML → `docs/Deliverables/reports/allure-report/` |
| `allure:open` | Open submission Allure report |
| `allure:serve` | Serve raw `allure-results/` |
| `report` | Open Playwright HTML report |
