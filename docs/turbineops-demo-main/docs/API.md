# API Documentation

## Base URLs

| Interface | URL |
|---|---|
| REST API | `http://localhost:4000/api` |
| Swagger UI | `http://localhost:4000/api/docs` |
| GraphQL endpoint | `http://localhost:4000/graphql` |
| SSE stream | `http://localhost:4000/api/events` |

---

## Authentication

All endpoints except `/api/auth/login` and `/api/events` require a Bearer JWT.

```http
Authorization: Bearer <token>
```

### Login

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "admin@turbineops.com",
  "password": "password123"
}
```

**Response 200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "cuid",
    "email": "admin@turbineops.com",
    "name": "Admin User",
    "role": "ADMIN"
  }
}
```

**Seeded credentials**

| Email | Password | Role |
|---|---|---|
| `admin@turbineops.com` | `password123` | ADMIN |
| `engineer@turbineops.com` | `password123` | ENGINEER |
| `viewer@turbineops.com` | `password123` | VIEWER |

---

## REST Endpoints

### Health

```http
GET /api/healthz
```
Returns `{ "status": "ok" }` — no auth required.

---

### Turbines

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/api/turbines` | ALL | List all turbines |
| GET | `/api/turbines/:id` | ALL | Get turbine + its inspections |
| POST | `/api/turbines` | ADMIN, ENGINEER | Create turbine |
| PUT | `/api/turbines/:id` | ADMIN, ENGINEER | Update turbine |
| DELETE | `/api/turbines/:id` | ADMIN | Delete turbine |

**Create / Update body**
```json
{
  "name": "WT-01",
  "manufacturer": "Vestas",
  "mwRating": 3.5,
  "lat": 55.6761,
  "lng": 12.5683
}
```

---

### Inspections

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/api/inspections` | ALL | List inspections (filterable) |
| GET | `/api/inspections/:id` | ALL | Get inspection detail |
| POST | `/api/inspections` | ADMIN, ENGINEER | Create inspection |
| PUT | `/api/inspections/:id` | ADMIN, ENGINEER | Update inspection |
| DELETE | `/api/inspections/:id` | ADMIN | Delete inspection |

**Query parameters for GET `/api/inspections`**

| Param | Type | Description |
|---|---|---|
| `turbineId` | string | Filter by turbine |
| `dateFrom` | ISO date | Inspections on or after date |
| `dateTo` | ISO date | Inspections on or before date |
| `dataSource` | `DRONE` \| `MANUAL` | Filter by data source |

**Create / Update body**
```json
{
  "turbineId": "cuid",
  "date": "2024-06-01",
  "inspectorName": "Alice",
  "dataSource": "DRONE",
  "rawPackageUrl": "https://storage.example.com/package.zip"
}
```

**Business rule:** A turbine cannot have two inspections on the same calendar date → `409 Conflict`.

---

### Findings

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/api/inspections/:inspectionId/findings` | ALL | List findings (searchable) |
| GET | `/api/findings/:id` | ALL | Get single finding |
| POST | `/api/inspections/:inspectionId/findings` | ADMIN, ENGINEER | Add finding |
| PUT | `/api/findings/:id` | ADMIN, ENGINEER | Update finding |
| DELETE | `/api/findings/:id` | ADMIN | Delete finding |

**Query parameters for findings list**

| Param | Type | Description |
|---|---|---|
| `search` | string | Full-text search in `notes` field |

**Create / Update body**
```json
{
  "category": "BLADE_DAMAGE",
  "severity": 4,
  "estimatedCost": 12500.00,
  "notes": "Leading edge crack visible at 15m span"
}
```

**Categories:** `BLADE_DAMAGE` | `LIGHTNING` | `EROSION` | `UNKNOWN`

**Business rule:** `BLADE_DAMAGE` + `"crack"` in notes requires `severity ≥ 4` → `400 Bad Request`.

---

### Repair Plans

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/api/repair-plans` | ALL | List all repair plans |
| GET | `/api/repair-plans/:inspectionId` | ALL | Get plan for an inspection |
| POST | `/api/repair-plans/:inspectionId/generate` | ADMIN, ENGINEER | Generate / regenerate plan |

**Generate response**
```json
{
  "id": "cuid",
  "inspectionId": "cuid",
  "priority": "HIGH",
  "totalEstimatedCost": 45000.00,
  "snapshotJson": [...],
  "createdAt": "2024-06-01T12:00:00.000Z"
}
```

**Priority logic:**
- `maxSeverity ≥ 5` → `HIGH`
- `maxSeverity ≥ 3` → `MEDIUM`
- otherwise → `LOW`

Generating fires an SSE `plan_generated` event to all connected clients.

---

### SSE Stream

```http
GET /api/events
```

No authentication required. Returns a persistent `text/event-stream` response.

**Initial ping on connect:**
```
event: ping
data: ok
```

**On repair plan generation:**
```
event: plan_generated
data: {"inspectionId":"cuid","priority":"HIGH","total":45000,"at":"2024-06-01T12:00:00.000Z"}
```

**Frontend usage:** The `useSSE` hook opens an `EventSource('/api/events')` and calls the provided callback for each `plan_generated` event.

---

## GraphQL API

Endpoint: `http://localhost:4000/graphql`

The schema is auto-generated from NestJS decorators and available at `backend/src/graphql/schema.gql`.

### Queries

```graphql
# List all turbines
query {
  turbines {
    id name manufacturer mwRating lat lng createdAt
  }
}

# Get single turbine
query($id: ID!) {
  turbine(id: $id) {
    id name manufacturer mwRating lat lng
  }
}

# List inspections (with optional filters)
query($filter: FilterInspectionDto) {
  inspections(filter: $filter) {
    id date inspectorName dataSource rawPackageUrl turbineId
    turbine { id name }
  }
}

# Get inspection
query($id: ID!) {
  inspection(id: $id) {
    id date inspectorName dataSource rawPackageUrl
    turbine { id name manufacturer mwRating lat lng }
    findings { id category severity estimatedCost notes createdAt }
    repairPlan { id priority totalEstimatedCost createdAt }
  }
}

# Get findings for inspection
query($inspectionId: ID!, $search: String) {
  findings(inspectionId: $inspectionId, search: $search) {
    id category severity estimatedCost notes createdAt
  }
}

# Get repair plan
query($inspectionId: ID!) {
  repairPlan(inspectionId: $inspectionId) {
    id priority totalEstimatedCost createdAt
  }
}
```

### Mutations

```graphql
# Create turbine
mutation($input: CreateTurbineDto!) {
  createTurbine(input: $input) { id name }
}

# Update turbine
mutation($id: ID!, $input: UpdateTurbineDto!) {
  updateTurbine(id: $id, input: $input) { id name }
}

# Delete turbine
mutation($id: ID!) {
  deleteTurbine(id: $id)
}

# Create inspection
mutation($input: CreateInspectionDto!) {
  createInspection(input: $input) { id date dataSource }
}

# Create finding
mutation($input: CreateFindingDto!) {
  createFinding(input: $input) { id category severity estimatedCost }
}

# Generate repair plan
mutation($inspectionId: ID!) {
  generateRepairPlan(inspectionId: $inspectionId) {
    id priority totalEstimatedCost createdAt
  }
}
```

### FilterInspectionDto fields

```graphql
input FilterInspectionDto {
  turbineId: String
  dateFrom: String   # ISO date string
  dateTo: String     # ISO date string
  dataSource: String # "DRONE" | "MANUAL"
}
```
