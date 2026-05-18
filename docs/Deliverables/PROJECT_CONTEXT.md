# PROJECT_CONTEXT.md — TurbineOps Lite Automation Reference

**Prepared by:** Ram Kiran Balaji  
**Date:** 2026-05-17  
**Purpose:** Single source of truth for the Playwright automation agent. Every string, status code, field name, and RBAC rule is exact — sourced directly from frontend and backend source code.

---

## 1. App URLs

### Frontend Routes (React Router — localhost:3000)
| Route | Page | Access |
|---|---|---|
| `/` | Redirect to `/turbines` (auth) or `/login` | Public |
| `/login` | LoginPage | Public |
| `/turbines` | TurbinesPage | All roles |
| `/turbines/:id` | TurbineDetailPage | All roles |
| `/inspections` | InspectionsPage | All roles |
| `/inspections/:id` | InspectionDetailPage | All roles |
| `/repair-plans` | RepairPlansPage | All roles |
| `/admin` | AdminPage | ADMIN only |

### Backend Routes (NestJS — localhost:4000, prefix `/api`)
| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/login` | Login |
| GET | `/api/turbines` | List turbines |
| GET | `/api/turbines/:id` | Get turbine by ID |
| POST | `/api/turbines` | Create turbine |
| PUT | `/api/turbines/:id` | Update turbine |
| DELETE | `/api/turbines/:id` | Delete turbine |
| GET | `/api/inspections` | List inspections (filterable) |
| GET | `/api/inspections/:id` | Get inspection by ID (includes findings + repairPlan) |
| POST | `/api/inspections` | Create inspection |
| PUT | `/api/inspections/:id` | Update inspection |
| DELETE | `/api/inspections/:id` | Delete inspection |
| GET | `/api/inspections/:inspectionId/findings` | List findings for inspection |
| POST | `/api/inspections/:inspectionId/findings` | Create finding |
| PUT | `/api/findings/:id` | Update finding |
| DELETE | `/api/findings/:id` | Delete finding |
| GET | `/api/repair-plans` | List all repair plans |
| GET | `/api/repair-plans/:inspectionId` | Get repair plan by inspectionId |
| POST | `/api/repair-plans/:inspectionId/generate` | Generate repair plan |
| GET | `/api/events` | SSE stream (no auth) |
| GET | `/api/healthz` | Health check |
| GET | `/api/docs` | Swagger UI |
| POST | `/graphql` | GraphQL endpoint |
| GET | `/graphql` | GraphQL Playground |

---

## 2. Auth

### Login Request
- **Method:** `POST /api/auth/login`
- **Body:**
  ```json
  { "email": "string", "password": "string" }
  ```

### Login Response (200 OK)
```json
{
  "access_token": "<jwt>",
  "user": {
    "id": "string",
    "name": "string",
    "email": "string",
    "role": "ADMIN" | "ENGINEER" | "VIEWER"
  }
}
```

### Login Error (401)
- **Exact message:** `"Invalid credentials"`
- **Condition:** Wrong password OR non-existent email — same message for both (no enumeration)

### Token Storage (Frontend)
- `localStorage.getItem('token')` — JWT string
- `localStorage.getItem('user')` — JSON stringified user object
- **Header format:** `Authorization: Bearer <token>`

### JWT Payload Fields
- `sub` (string): user ID
- `email` (string): user email
- `role` (string): user role

### JWT Config
- **Default secret:** `'dev-secret-change'` (from `process.env.JWT_SECRET`)
- **Expiry:** Enforced server-side; `ignoreExpiration: false`

### Seeded Credentials
| Role | Email | Password |
|---|---|---|
| ADMIN | `admin@turbineops.com` | `password123` |
| ENGINEER | `engineer@turbineops.com` | `password123` |
| VIEWER | `viewer@turbineops.com` | `password123` |

### Role Values (exact strings)
- `ADMIN`
- `ENGINEER`
- `VIEWER`

---

## 3. API Endpoints — Full Contract

### 3.1 Turbines

#### GET /api/turbines
- **Roles:** ALL
- **Response:** 200 — array of turbines ordered by `createdAt` DESC
- **Each turbine:** `{ id, name, manufacturer?, mwRating?, lat?, lng?, createdAt, updatedAt }`

#### GET /api/turbines/:id
- **Roles:** ALL
- **Response:** 200 | 404
- **404 message:** `"Turbine {id} not found"`

#### POST /api/turbines
- **Roles:** ADMIN, ENGINEER
- **Required fields:** `name` (string, non-empty)
- **Optional fields:** `manufacturer`, `mwRating`, `lat`, `lng`
- **Response:** 201 — created turbine
- **409 message:** `"Turbine with name \"{name}\" already exists"`

#### PUT /api/turbines/:id
- **Roles:** ADMIN, ENGINEER
- **Body:** all fields optional (PartialType of create)
- **Response:** 200 — updated turbine | 404

#### DELETE /api/turbines/:id
- **Roles:** ADMIN only
- **Response:** 200 | 404
- **Note (BUG-001):** If turbine has inspections, Prisma throws FK constraint violation — 500 error. No cascade delete configured.

---

### 3.2 Inspections

#### GET /api/inspections
- **Roles:** ALL
- **Query params (all optional):** `dateFrom`, `dateTo`, `turbineId`, `dataSource`
- **Response:** 200 — array ordered by `date` DESC
- **Each inspection:** `{ id, date, inspectorName?, dataSource, rawPackageUrl?, turbineId, turbine{}, createdAt }`

#### GET /api/inspections/:id
- **Roles:** ALL
- **Response:** 200 — inspection with `turbine`, `findings[]`, `repairPlan?` | 404
- **404 message:** `"Inspection {id} not found"`

#### POST /api/inspections
- **Roles:** ADMIN, ENGINEER
- **Required fields:** `turbineId` (string), `date` (ISO date string), `dataSource` (DRONE | MANUAL)
- **Optional fields:** `inspectorName`, `rawPackageUrl`
- **Response:** 201 — created inspection
- **404 message:** `"Turbine {id} not found"` (if turbineId not found)
- **409 message (exact):** `"An inspection already exists for turbine \"{turbine.name}\" on {dto.date}"`

#### PUT /api/inspections/:id
- **Roles:** ADMIN, ENGINEER
- **Body:** all fields optional
- **Response:** 200 | 404
- **409 message (on date/turbine change conflict):** `"An inspection already exists for this turbine on that date"`

#### DELETE /api/inspections/:id
- **Roles:** ADMIN only
- **Response:** 200 | 404
- **Note (BUG-005):** If inspection has findings, Prisma throws FK constraint violation — 500. No cascade delete.

---

### 3.3 Findings

#### GET /api/inspections/:inspectionId/findings
- **Roles:** ALL
- **Query params:** `search` (optional, case-insensitive substring match on `notes`)
- **Response:** 200 — array ordered by `createdAt` DESC
- **Each finding:** `{ id, category, severity, estimatedCost, notes?, inspectionId, createdAt }`

#### POST /api/inspections/:inspectionId/findings
- **Roles:** ADMIN, ENGINEER
- **Required fields:** `category` (enum), `severity` (int 1–5), `estimatedCost` (number)
- **Optional fields:** `notes` (string)
- **Response:** 201 — created finding
- **404 message:** `"Inspection {id} not found"`
- **400 message (severity rule):** `"BLADE_DAMAGE findings with \"crack\" in notes must have severity >= 4"`
- **Note (BUG-006):** `estimatedCost` has no `@Min(0)` — negative values accepted

#### PUT /api/findings/:id
- **Roles:** ADMIN, ENGINEER
- **Body:** all fields optional
- **Response:** 200 | 404
- **400 message (severity rule on update):** `"BLADE_DAMAGE findings with \"crack\" in notes must have severity >= 4"`
- **404 message:** `"Finding {id} not found"`

#### DELETE /api/findings/:id
- **Roles:** ADMIN only
- **Response:** 200 | 404

---

### 3.4 Repair Plans

#### GET /api/repair-plans
- **Roles:** ALL
- **Response:** 200 — array ordered by `createdAt` DESC
- **Each plan:** `{ id, inspectionId, priority, totalEstimatedCost, snapshotJson, createdAt, inspection{ turbine{} } }`

#### GET /api/repair-plans/:inspectionId
- **Roles:** ALL
- **Response:** 200 | 404
- **404 message:** `"Repair plan for inspection {id} not found"`

#### POST /api/repair-plans/:inspectionId/generate
- **Roles:** ADMIN, ENGINEER
- **Body:** none
- **Response:** 201/200 — RepairPlan object
- **Side effects:** broadcasts SSE `plan_generated` event; logs to MongoDB
- **404 message:** `"Inspection {id} not found"`
- **Note:** Upserts — generates or overwrites existing plan for same inspectionId

---

### 3.5 SSE

#### GET /api/events
- **Auth:** None (public — BUG-004)
- **Initial event immediately on connect:**
  ```
  event: ping
  data: ok
  ```
- **Plan generated event payload (JSON):**
  ```json
  { "inspectionId": "string", "priority": "HIGH|MEDIUM|LOW", "total": number, "at": "ISO datetime" }
  ```
- **Field name is `total` — NOT `totalEstimatedCost`**

---

## 4. Business Rules — Exact Behaviour

### Rule 1: Inspection Date Overlap
- **Condition:** Same `turbineId` + `date` already exists
- **HTTP status:** 409
- **Exact message (create):** `"An inspection already exists for turbine \"{turbine.name}\" on {dto.date}"`
- **Exact message (update):** `"An inspection already exists for this turbine on that date"`
- **Known gap (BUG-012):** Date comparison uses `new Date(dto.date)` — UTC midnight. Timezone edge case may cause false positives/negatives.

### Rule 2: BLADE_DAMAGE + "crack" Severity Rule
- **Condition:** `category === 'BLADE_DAMAGE'` AND `notes` contains `"crack"` (case-insensitive substring) AND `severity < 4`
- **FindingsService behaviour (create + update):** throws `BadRequestException` → HTTP 400
- **Exact message:** `"BLADE_DAMAGE findings with \"crack\" in notes must have severity >= 4"`
- **RepairPlansService behaviour (BUG-003):** does NOT throw; silently adjusts to `Math.max(4, severity)` in snapshot only — does not update the finding in DB
- **Frontend warning (not enforcement):** `"⚠ BLADE_DAMAGE with \"crack\" in notes requires severity ≥ 4. Please increase severity."`

### Rule 3: Priority Derivation
- `maxSeverity >= 5` → `HIGH`
- `maxSeverity >= 3` → `MEDIUM`
- else → `LOW`
- **Exact boundary:** severity=5 → HIGH; severity=4 → MEDIUM; severity=3 → MEDIUM; severity=2 → LOW
- **Zero findings:** `maxSeverity = 0` → `LOW`, `totalEstimatedCost = 0`

---

## 5. Frontend — Exact UI Strings

### LoginPage (`/login`)
- Heading: `"TurbineOps"` / `"Sign in to your account"`
- Email label: `"Email"`
- Password label: `"Password"`
- Submit button: `"Sign In"` / loading: `"Signing in…"`
- Error message: `"Invalid email or password."`
- Demo box title: `"Demo credentials"`

### Navbar
- App title: `"TurbineOps"`
- Nav links: `"Turbines"`, `"Inspections"`, `"Repair Plans"`
- Admin link (ADMIN only): `"Admin"`
- Logout button: `"Logout"`

### TurbinesPage (`/turbines`)
- Page title: `"Turbines"`
- Add button (canWrite): `"+ Add Turbine"`
- Table headers: `"Name"`, `"Manufacturer"`, `"MW Rating"`, `"Location (lat, lng)"`, `"Actions"`
- Empty state: `"No turbines yet."`
- Edit button: `"Edit"`
- Delete button: `"Delete"`
- Modal title (create): `"Add Turbine"`
- Modal title (edit): `"Edit Turbine"`
- Form fields: `"Name *"`, `"Manufacturer"`, `"MW Rating"`, `"Latitude"`, `"Longitude"`
- Validation error: `"Name is required."`
- Save button: `"Save"` / loading: `"Saving…"`
- Cancel button: `"Cancel"`
- Delete confirm: `"Delete turbine \"{name}\"? This cannot be undone."`

### TurbineDetailPage (`/turbines/:id`)
- Breadcrumb: `"Turbines › {turbine.name}"`
- Heading: `"{turbine.name}"`
- Inspections heading: `"Inspections ({count})"`
- New inspection button (canWrite): `"+ New Inspection"`
- Table headers: `"Date"`, `"Inspector"`, `"Data Source"`
- Empty state: `"No inspections yet."`
- Modal title: `"New Inspection"`
- Form fields: `"Date *"`, `"Inspector Name"`, `"Data Source"`, `"Raw Package URL"`
- Validation error: `"Date is required."`
- Create button: `"Create"` / loading: `"Creating…"`
- **Note:** No Edit/Delete on inspection rows from this page (BUG-011 — read-only detail page)

### InspectionsPage (`/inspections`)
- Page title: `"Inspections"`
- New button (canWrite): `"+ New Inspection"`
- Filter labels: `"From"`, `"To"`, `"Turbine"`, `"Data Source"`
- Turbine dropdown default: `"All"`
- DataSource options: `"All"`, `"DRONE"`, `"MANUAL"`
- Filter button: `"Filter"`
- Reset button: `"Reset"`
- Table headers: `"Date"`, `"Turbine"`, `"Inspector"`, `"Data Source"`, `"Actions"`
- Empty state: `"No inspections found."`
- Delete button (canDelete): `"Delete"`
- Modal title: `"New Inspection"`
- Form fields: `"Turbine *"`, `"Date *"`, `"Inspector Name"`, `"Data Source"`, `"Raw Package URL"`
- Turbine dropdown placeholder: `"Select turbine…"`
- Validation errors: `"Date is required."`, `"Turbine is required."`
- Create button: `"Create"` / loading: `"Creating…"`
- Delete confirm: `"Delete inspection from {date}? This cannot be undone."`
- **Note:** Entire row is clickable — navigates to `/inspections/:id`

### InspectionDetailPage (`/inspections/:id`)
- Breadcrumb: `"Inspections › {date}"`
- Heading: `"Inspection — {date}"`
- Card labels: `"Turbine"`, `"Inspector"`, `"Data Source"`, `"Raw Package"`
- Findings heading: `"Findings ({count})"`
- Add finding button (canWrite): `"+ Add Finding"`
- Search placeholder: `"Search notes…"`
- Search button: `"Search"`
- Clear button (visible when search active): `"Clear"`
- Findings table headers: `"Category"`, `"Severity"`, `"Est. Cost"`, `"Notes"`, `"Actions"`
- Empty state (findings): `"No findings."`
- Edit button (canWrite): `"Edit"`
- Delete button (canDelete): `"Delete"`
- Finding modal title (create): `"Add Finding"`
- Finding modal title (edit): `"Edit Finding"`
- Form fields: `"Category"`, `"Severity (1–5)"`, `"Estimated Cost ($) *"`, `"Notes"`
- Finding validation errors: `"Estimated cost is required."`, `"Severity must be 1–5."`
- Blade/crack warning: `"⚠ BLADE_DAMAGE with \"crack\" in notes requires severity ≥ 4. Please increase severity."`
- Save button: `"Save"` / loading: `"Saving…"`
- Finding delete confirm: `"Delete this finding? This cannot be undone."`
- Repair plan heading: `"Repair Plan"`
- Generate button (canWrite, no plan): `"Generate Plan"` / loading: `"Generating…"`
- Generate button (canWrite, plan exists): `"Regenerate Plan"`
- Empty plan message (canWrite): `"No repair plan yet. Click \"Generate Plan\" to create one."`
- Empty plan message (viewer): `"No repair plan generated yet."`
- **Toast on generate (local):** `"Repair plan generated — Priority: {priority}"` ← no cost in this toast
- **Toast via SSE hook:** `"Repair plan generated — Priority: {priority}, Cost: ${event.total.toLocaleString()}"`
- Finding API error displayed inline when save fails (exact backend message shown in UI)

### RepairPlansPage (`/repair-plans`)
- Page title: `"Repair Plans"`
- Priority filter tabs: `"All"`, `"HIGH"`, `"MEDIUM"`, `"LOW"`
- Table headers: `"Turbine"`, `"Inspection Date"`, `"Priority"`, `"Total Cost"`, `"Generated"`
- Empty state: `"No repair plans found."`
- **SSE toast:** `"New repair plan — Priority: {priority}, Cost: ${event.total.toLocaleString()}"`
- **Row highlight:** newly generated plan row highlights green for 3 seconds
- **Row click:** navigates to `/inspections/{plan.inspectionId}`

### AdminPage (`/admin`)
- Page title: `"Admin Panel"`
- Stats labels: `"Turbines"`, `"Inspections"`, `"Repair Plans"`
- Seeded users section: `"Seeded Users"`
- Seeded users headers: `"Name"`, `"Email"`, `"Role"`
- Developer tools section: `"Developer Tools"`
- Swagger button: `"Swagger / OpenAPI Docs"` → `/api/docs`
- GraphQL button: `"GraphQL Playground"` → `/graphql`
- **Note:** SEED_USERS is a hardcoded array in AdminPage.tsx — not fetched from API

---

## 6. Frontend — RBAC Visibility

`canWrite = role === 'ADMIN' || role === 'ENGINEER'`  
`canDelete = role === 'ADMIN'`

| Element | ADMIN | ENGINEER | VIEWER |
|---|---|---|---|
| Navbar "Admin" link | ✓ | — | — |
| TurbinesPage "+ Add Turbine" | ✓ | ✓ | — |
| TurbinesPage "Edit" button | ✓ | ✓ | — |
| TurbinesPage "Delete" button | ✓ | — | — |
| TurbineDetailPage "+ New Inspection" | ✓ | ✓ | — |
| InspectionsPage "+ New Inspection" | ✓ | ✓ | — |
| InspectionsPage "Delete" button | ✓ | — | — |
| InspectionDetailPage "+ Add Finding" | ✓ | ✓ | — |
| InspectionDetailPage "Edit" (finding) | ✓ | ✓ | — |
| InspectionDetailPage "Delete" (finding) | ✓ | — | — |
| InspectionDetailPage "Generate Plan" | ✓ | ✓ | — |
| /admin route accessible | ✓ | — (403 redirect) | — (403 redirect) |

---

## 7. GraphQL

**Endpoint:** `POST /graphql`  
**Playground:** `GET /graphql`

### Queries
```graphql
turbines: [TurbineEntity!]!           # ALL roles
turbine(id: ID!): TurbineEntity       # ALL roles
inspection(id: ID!): Inspection       # ALL roles
repairPlan(inspectionId: ID!): RepairPlan  # ALL roles
```

### Mutations
```graphql
createTurbine(input: CreateTurbineDto!): TurbineEntity!    # ADMIN, ENGINEER
updateTurbine(id: ID!, input: UpdateTurbineDto!): TurbineEntity!  # ADMIN, ENGINEER
deleteTurbine(id: ID!): Boolean!       # ADMIN only
generateRepairPlan(inspectionId: ID!): RepairPlan!  # ADMIN, ENGINEER
```

### Key Types
```graphql
enum DataSource { DRONE  MANUAL }
enum FindingCategory { BLADE_DAMAGE  LIGHTNING  EROSION  UNKNOWN }
enum Priority { LOW  MEDIUM  HIGH }
```

### Note on turbines query
The `turbines` query is code-first only via `TurbinesResolver` — it is NOT defined in `schema.graphql`. It is still callable via `POST /graphql` with `query { turbines { id name } }`.

---

## 8. Data Models (Prisma)

### Enums
```
Role:             ADMIN | ENGINEER | VIEWER
DataSource:       DRONE | MANUAL
FindingCategory:  BLADE_DAMAGE | LIGHTNING | EROSION | UNKNOWN
Priority:         LOW | MEDIUM | HIGH
```

### Key constraints
- `Turbine.name` — no `@unique` in schema; uniqueness enforced at service layer (ConflictException)
- `Turbine.name` — no `@MaxLength` (BUG-007)
- `Finding.estimatedCost` — `@IsNumber()` but no `@Min(0)` (BUG-006)
- `Finding.notes` — `@IsOptional()`, no `@MaxLength` (BUG-007)
- `Inspection.rawPackageUrl` — `@IsString() @IsOptional()`, no `@IsUrl()` (BUG-014)
- `Finding.severity` — `@Min(1) @Max(5)` enforced at DTO level
- `RepairPlan.inspectionId` — `@unique` (one plan per inspection, upserted on regenerate)
- **No `onDelete` cascade on any relation** (BUG-001, BUG-005)

---

## 9. Known Bugs Affecting Automation Assertions

| Bug | Impact on tests |
|---|---|
| BUG-001: No cascade on Turbine→Inspection | `DELETE /api/turbines/:id` returns 500 if inspections exist. In `afterEach`, delete inspections before turbine. |
| BUG-003: Dual severity rule | `RepairPlansService` adjusts severity silently. Snapshot may show severity=4 for a finding stored at severity=2. Assert snapshot separately from stored finding. |
| BUG-004: SSE no auth | `GET /api/events` returns 200 without token — document as known gap, assert current actual behaviour. |
| BUG-005: No cascade on Inspection→Finding | `DELETE /api/inspections/:id` returns 500 if findings exist. Delete findings before inspection in `afterEach`. |
| BUG-006: No `@Min(0)` on estimatedCost | Negative cost → 201 (accepted). Test documents this as known defect. |
| BUG-012: Timezone in overlap check | `new Date('2026-09-15')` is UTC midnight. Timezone edge case may break overlap detection. Document in test. |
| BUG-014: No `@IsUrl()` on rawPackageUrl | Non-URL strings → 201. Document as known defect in security test. |

---

## 10. Test Execution Setup

```bash
# Start app
docker compose up -d

# Wait for health
curl http://localhost:4000/api/healthz

# Generate auth state files
node fixtures/auth.fixture.js

# Run tests
npx playwright test tests/api/         # API layer
npx playwright test tests/e2e/         # E2E UI layer
npx playwright test tests/graphql/     # GraphQL layer
npx playwright test --grep @smoke      # Smoke only
npx playwright test --grep @regression # Full regression
```

### Cleanup order in afterEach (important — avoids FK violation bugs)
1. DELETE findings (by finding ID)
2. DELETE inspection (only after all its findings are gone)
3. DELETE turbine (only after all its inspections are gone)
