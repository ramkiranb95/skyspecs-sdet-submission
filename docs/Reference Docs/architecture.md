# Architecture — TurbineOps Lite Automation Test Suite

> Project structure, auth model, environment config, parallel execution, API layer.

---

## 1. Project Structure

```
skyspecs/
├── playwright.config.js             # Playwright config (JS, chromium primary)
├── package.json                     # Dependencies + run scripts
├── Jenkinsfile                      # CI reference (declarative pipeline)
├── .github/workflows/playwright.yml # GitHub Actions CI
│
├── docs/
│   ├── Reference Docs/              # All reference material (this folder)
│   └── turbineops-demo-main/docs/   # App documentation (API.md, DB_SCHEMA.md, etc.)
│
├── pages/                           # Page Object Model (one file per page)
│   ├── LoginPage.js
│   ├── TurbinesPage.js
│   ├── InspectionsPage.js
│   ├── FindingsPage.js
│   └── RepairPlansPage.js
│
├── fixtures/                        # Playwright fixtures
│   ├── auth.fixture.js              # loginAs(role) → storageState
│   ├── api.fixture.js               # apiContext(token) → APIRequestContext
│   └── data.fixture.js              # createTurbine/Inspection/Finding + cleanup
│
├── tests/
│   ├── e2e/                         # UI spec files (browser required)
│   │   ├── auth.spec.js
│   │   ├── turbines.spec.js
│   │   ├── inspections.spec.js
│   │   ├── findings.spec.js
│   │   ├── repair-plans.spec.js
│   │   └── rbac.spec.js
│   ├── api/                         # API spec files (no browser)
│   │   ├── auth.api.spec.js
│   │   ├── turbines.api.spec.js
│   │   ├── inspections.api.spec.js
│   │   ├── findings.api.spec.js
│   │   ├── repair-plans.api.spec.js
│   │   ├── sse.api.spec.js
│   │   ├── security.api.spec.js
│   │   └── performance.api.spec.js
│   └── graphql/
│       └── queries.spec.js
│
├── test-data/                       # Static test data (one file per entity)
│   ├── turbines.data.js
│   ├── inspections.data.js
│   └── findings.data.js
│
└── utils/
    ├── constants.js                 # URLs, credentials, timeouts (ONLY source of truth)
    ├── api-helpers.js               # REST wrappers (create, delete, login)
    └── sse-helpers.js               # SSE event capture utility
```

**Rule:** Spec files mirror the entity/feature they test — findings specs test findings endpoints.

---

## 2. Authentication Model

TurbineOps uses JWT Bearer tokens. Three roles, three storageState files.

### Roles and Permissions

| Role | GET | POST/PUT | DELETE | /admin | Generate Plan |
|---|---|---|---|---|---|
| ADMIN | ✓ | ✓ | ✓ | ✓ | ✓ |
| ENGINEER | ✓ | ✓ | ✗ | ✗ | ✓ |
| VIEWER | ✓ | ✗ | ✗ | ✗ | ✗ |

### Seed Credentials (all use `password123`)

| Email | Role |
|---|---|
| `admin@turbineops.com` | ADMIN |
| `engineer@turbineops.com` | ENGINEER |
| `viewer@turbineops.com` | VIEWER |

### Auth Flow

```javascript
// fixtures/auth.fixture.js — called once per role, result cached as storageState
const response = await request.post('/api/auth/login', {
  data: { email, password: 'password123' }
});
const { access_token } = await response.json();
// storageState saved to auth/admin.json, auth/engineer.json, auth/viewer.json
```

Token stored in `localStorage` under `access_token` key (frontend convention).
JWT expires in 7 days. No refresh token — re-run auth setup if expired.

---

## 3. API Architecture

### REST Endpoints

| Method | Path | Auth Required | Roles |
|---|---|---|---|
| POST | `/api/auth/login` | No | — |
| GET | `/api/turbines` | Yes | ALL |
| POST | `/api/turbines` | Yes | ADMIN, ENGINEER |
| PUT | `/api/turbines/:id` | Yes | ADMIN, ENGINEER |
| DELETE | `/api/turbines/:id` | Yes | ADMIN |
| GET | `/api/inspections` | Yes | ALL |
| POST | `/api/inspections` | Yes | ADMIN, ENGINEER |
| PUT | `/api/inspections/:id` | Yes | ADMIN, ENGINEER |
| DELETE | `/api/inspections/:id` | Yes | ADMIN |
| GET | `/api/inspections/:id/findings` | Yes | ALL |
| POST | `/api/inspections/:id/findings` | Yes | ADMIN, ENGINEER |
| PUT | `/api/findings/:id` | Yes | ADMIN, ENGINEER |
| DELETE | `/api/findings/:id` | Yes | ADMIN |
| GET | `/api/repair-plans` | Yes | ALL |
| POST | `/api/repair-plans/:inspectionId/generate` | Yes | ADMIN, ENGINEER |
| GET | `/api/events` (SSE) | **No** | — |
| GET | `/api/healthz` | No | — |

### GraphQL

Single endpoint: `POST /api/graphql`  
Schema auto-generated. Key operations:
- `Query: turbines`, `inspections`, `repairPlans`, `health`
- `Mutation: generateRepairPlan(inspectionId)`

### SSE Stream

```
GET /api/events
Content-Type: text/event-stream
No auth required (known gap — document in BUG_REPORT)

Events:
  ping (on connect)
  plan_generated → { inspectionId, priority, total, at }
```

---

## 4. Database Architecture

### PostgreSQL (primary store via Prisma)

Entities: `User`, `Turbine`, `Inspection`, `Finding`, `RepairPlan`

Key constraint: `@@unique([turbineId, date])` on `Inspection` — overlap prevention.

### MongoDB (audit log, append-only)

Collection: `inspection_logs`  
Events logged: `INSPECTION_CREATED`, `INSPECTION_UPDATED`, `INSPECTION_DELETED`, `PLAN_GENERATED`

Note: MongoDB write failures are silently caught — audit trail can have gaps (see BUG_REPORT).

---

## 5. Environment and Configuration

All environment values live in `utils/constants.js` — never hardcoded in spec or page files.

```javascript
// utils/constants.js
const BASE_URL = 'http://localhost:3000';   // Frontend
const API_URL  = 'http://localhost:4000';   // Backend
const GQL_URL  = `${API_URL}/graphql`;

const CREDENTIALS = {
  admin:    { email: 'admin@turbineops.com',    password: 'password123' },
  engineer: { email: 'engineer@turbineops.com', password: 'password123' },
  viewer:   { email: 'viewer@turbineops.com',   password: 'password123' },
};
```

---

## 6. Playwright Projects (Config)

```javascript
// playwright.config.js — two projects
projects: [
  {
    name: 'e2e-chromium',
    testDir: './tests/e2e',
    use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000' }
  },
  {
    name: 'api',
    testDir: './tests/api',
    use: { baseURL: 'http://localhost:4000' }
    // no browser — pure HTTP via request fixture
  },
  {
    name: 'graphql',
    testDir: './tests/graphql',
    use: { baseURL: 'http://localhost:4000' }
  }
  // firefox and webkit: commented out — enable for cross-browser run
]
```

---

## 7. Parallel Execution

- `fullyParallel: false` within spec files — data dependencies require ordered execution within a file.
- Specs in different files run in parallel — each test must be fully isolated.
- Use `Date.now()` for unique turbine names to prevent cross-test conflicts.
- API cleanup in `afterEach` with ADMIN token — ADMIN is the only role with DELETE.
- Never share a turbine/inspection record between parallel tests that mutate it.

---

## 8. Agentic Tools

| Tool | Purpose |
|---|---|
| Playwright MCP | Crawl running app → extract locators, form field names, routes autonomously |
| Claude Code | Static code analysis, RBAC gap detection, edge case generation from DTOs |
| GitHub MCP | Read/raise PRs, never push to main directly |
