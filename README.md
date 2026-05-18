# TurbineOps Lite — Test Suite

Senior SDET Case Study submission for the SkySpecs interview process.

**Candidate:** Ram Kiran Balaji  
**Scope:** Automated test suite covering E2E, API, GraphQL, Security, Performance, and SSE flows  
**Stack:** Playwright · NestJS · React · PostgreSQL · Prisma · Docker

Full command reference: [`docs/Reference Docs/commands.md`](docs/Reference%20Docs/commands.md)

---

## Deliverables

| Document | Location | Description |
|---|---|---|
| TEST_STRATEGY.md | `docs/Deliverables/TEST_STRATEGY.md` | Testing pyramid, risk prioritisation, layer strategy |
| TEST_CASES.md | `docs/Deliverables/TEST_CASES.md` | 149 test cases with priority, steps, and expected results |
| AGENTIC_WORKFLOW.md | `docs/Deliverables/AGENTIC_WORKFLOW.md` | AI-assisted workflow — guardrails, agents, human review gates |
| BUG_REPORT.md | `docs/Deliverables/BUG_REPORT.md` | 25 bugs with severity, evidence, expected vs actual |
| PROJECT_CONTEXT.md | `docs/Deliverables/PROJECT_CONTEXT.md` | API contracts, RBAC matrix, business rules reference |
| Allure report (demo) | `docs/Deliverables/reports/allure-report/` | Static HTML from full suite run — open with `npm run allure:open` |
| PR_REVIEW_CHECKLIST.md | `docs/Deliverables/PR-Review/PR_REVIEW_CHECKLIST.md` | P0/P1/P2/P3 quality gate for PRs |
| HOW_IT_WORKS.md | `docs/Deliverables/PR-Review/HOW_IT_WORKS.md` | Agentic PR reviewer architecture |

**Automation:**

| Path | Coverage |
|---|---|
| `tests/api/` | API — CRUD, RBAC, business rules, security, performance |
| `tests/graphql/` | GraphQL queries and mutations |
| `tests/e2e/` | Browser E2E (Chrome, Firefox, UX) |
| `pages/` | Page Object Model |
| `fixtures/` | Auth state, page objects, API clients |
| `test-data/` | Zod schemas, RBAC matrix, seed data |
| `utils/` | Shared constants and helpers |

---

## Prerequisites

- Docker and Docker Compose
- Node.js 20+
- Java 8+ (required by Allure CLI — usually already on macOS/Linux)

Allure is bundled via `allure-commandline` in `devDependencies`; use `npm run allure:*` (no global install required).

---

## Environment setup

From the **skyspecs** repo root:

```bash
# 1. Application env (first time only)
cp docs/turbineops-demo-main/.env.example docs/turbineops-demo-main/.env

# 2. Start the application stack
cd docs/turbineops-demo-main
docker compose up -d          # use: docker compose up --build  on first run
cd ../..

# 3. Verify backend health (wait ~15–20s after start)
curl http://localhost:4000/api/healthz
# Expected: {"status":"ok"}

# 4. Install test dependencies and browsers
npm install
npx playwright install chromium firefox

# 5. Generate role auth state files (required before E2E / RBAC tests)
node fixtures/auth.fixture.js
```

**URLs**

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:4000 |
| Swagger | http://localhost:4000/api/docs |
| GraphQL | http://localhost:4000/graphql |

---

## Running tests

### Full suite (all projects: API, GraphQL, E2E Chrome, E2E Firefox)

```bash
npm run test:all
```

Every run writes raw Allure data to `allure-results/` (gitignored). Generate the submission HTML report after a run (see [Reports](#reports)).

### By layer

```bash
npm run test:api        # API only (no browser)
npm run test:graphql    # GraphQL only
npm run test:ui         # E2E Chrome only
```

### By tag

```bash
npm run test:smoke      # @smoke — critical path
npm run test:sanity     # @sanity — extended checks
npm run test:regression # @regression — full tagged coverage
```

### Scoped suites

```bash
npm run test:security   # OWASP / security spec
npm run test:perf       # Performance baseline spec
npm run test:ux         # Accessibility + visual regression
npm run test:firefox    # Cross-browser (Firefox project)
```

### Single file or test name

```bash
npx playwright test tests/api/turbines.api.spec.js
npx playwright test --grep "TC-021"
```

---

## Reports

**Primary — Allure** (step-level detail, attachments, categories). Configured in `playwright.config.js` as the main reporter.

> **Note:** The generated Allure report is not committed to the repository (340MB+). After cloning, run the suite and generate the report locally with the two commands below.

```bash
# After npm run test:all (or any run that produces allure-results/)
npm run allure:generate   # → docs/Deliverables/reports/allure-report/
npm run allure:open       # open report in browser

# Live preview from raw results (no generate step)
npm run allure:serve
```

| Path | Purpose |
|---|---|
| `allure-results/` | Raw results per run (gitignored) |
| `docs/Deliverables/reports/allure-report/` | Generated report — gitignored; regenerate locally |

**Secondary — Playwright HTML** (traces, screenshots, video on failure)

```bash
npm run report            # opens playwright-report/ (gitignored)
```

Failure artifacts: `test-results/` (traces, screenshots, videos — gitignored).

```bash
npx playwright show-trace test-results/<folder>/trace.zip
```

---

## Test configuration

`playwright.config.js` — key settings:

| Setting | Value | Why |
|---|---|---|
| `workers` | 1 | Shared auth state and API data — serial execution |
| `retries` | 1 | Transient flake only; failures still surface |
| `trace` | `on-first-retry` | Trace on retry; smaller artifacts |
| `screenshot` | `only-on-failure` | UI state at failure |
| `video` | `retain-on-failure` | Recording for debugging |
| `forbidOnly` | true in CI | Blocks accidental `test.only()` in CI |

**Projects:** `api` · `graphql` · `e2e` (Chrome) · `e2e-firefox`

---

## Agentic PR reviewer

PRs that touch test files get an automated review (Claude + checklist). Requires `ANTHROPIC_API_KEY` in GitHub Actions secrets.

See [HOW_IT_WORKS.md](docs/Deliverables/PR-Review/HOW_IT_WORKS.md).

---

## Project structure

```
skyspecs/
├── tests/                  # api · graphql · e2e
├── pages/                  # Page Object Model
├── fixtures/               # Playwright fixtures + auth.fixture.js
├── test-data/
├── utils/
├── playwright.config.js
├── docs/
│   ├── Deliverables/       # Submission docs + reports/allure-report/
│   ├── Reference Docs/     # CLAUDE.md, conventions.md, commands.md
│   └── turbineops-demo-main/   # SUT — docker-compose here
└── README.md
```

---

## Coverage summary

| Layer | Cases in register | Notes |
|---|---|---|
| API | 89 | CRUD, RBAC, rules, security, performance |
| GraphQL | 22 | Queries, mutations, validation |
| E2E / UX | 50 | UI flows, axe, visual, Firefox |
| **Register total** | **149** | |
| **Automated** | **147** (98.7%) | |
| **Not automated** | **2** | TC-088 (Mongo audit — automatable, not in suite); TC-091 (mobile viewport — manual) |

Details: [`TEST_CASES.md`](docs/Deliverables/TEST_CASES.md)

**Bugs found:** 25 (BUG-001 → BUG-025) — [`BUG_REPORT.md`](docs/Deliverables/BUG_REPORT.md)
