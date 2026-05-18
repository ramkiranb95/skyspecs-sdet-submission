# Testing Guide

## Overview

| Layer | Framework | Command |
|---|---|---|
| Backend unit tests | Jest | `pnpm test` |
| Backend integration tests | Jest + Supertest | `pnpm test:int` |
| Backend all tests | Jest | `pnpm test:all` |
| Frontend component tests | Vitest | `pnpm test` |

---

## Backend Tests

### Run

```bash
cd backend

# Unit tests only
pnpm test

# Integration tests only (requires running PostgreSQL + MongoDB)
pnpm test:int

# All tests
pnpm test:all
```

---

### Unit Tests

Located alongside each service file as `*.spec.ts`. All external dependencies (Prisma, MongoDB) are mocked — no database connection needed.

#### `repair-plans.service.spec.ts`

Tests the core business logic of repair plan generation:

| Test group | What it covers |
|---|---|
| `computePriority` | maxSeverity 0-2 → LOW, 3-4 → MEDIUM, ≥5 → HIGH |
| `applySeverityRule` | BLADE_DAMAGE + "crack" + severity < 4 → boosted to 4; other combos unchanged |
| `generate` | NotFoundException for missing inspection, correct priority/cost upsert, MongoDB audit log written, HIGH priority for severity 5, LOW priority for no findings |

**Example cases:**
```
maxSeverity 5  →  HIGH    ✓
maxSeverity 3  →  MEDIUM  ✓
maxSeverity 2  →  LOW     ✓
BLADE_DAMAGE + "crack" + severity 2  →  boosted to 4  ✓
BLADE_DAMAGE + "surface wear" + severity 2  →  unchanged  ✓
LIGHTNING + "crack" + severity 1  →  unchanged (rule only applies to BLADE_DAMAGE)  ✓
```

#### `inspections.service.spec.ts`

Tests inspection CRUD with business rule enforcement:

| Test group | What it covers |
|---|---|
| `create` | NotFoundException for missing turbine, ConflictException for date overlap, success path creates + logs to MongoDB |
| `update` | ConflictException when updated date conflicts with another inspection, success path updates + logs |
| `remove` | NotFoundException for missing inspection, success returns true + logs deletion |

#### `findings.service.spec.ts`

Tests finding CRUD with severity rule enforcement:

| Test group | What it covers |
|---|---|
| `applySeverityRule` | BadRequestException for BLADE_DAMAGE+crack+severity<4, allows severity=4, allows severity>4, allows BLADE_DAMAGE without crack, allows other categories with crack |
| `create` | NotFoundException for missing inspection, BadRequestException for rule violation, success creates with correct data |
| `findOne` | NotFoundException for missing finding, returns finding when found |
| `remove` | Returns true after successful deletion |

---

### Integration Tests

Located at `backend/src/test/app.integration.spec.ts`. Uses Supertest against a real NestJS application with a real PostgreSQL database (transactions rolled back after each test).

**Requires:** Running PostgreSQL (start with `docker compose up -d postgres mongo`)

```bash
cd backend
pnpm test:int
```

**Covers:** Full HTTP request → controller → service → database → response cycle including auth, CRUD, and the generate plan endpoint.

---

## Frontend Tests

Located alongside components as `*.test.tsx` (scaffolded with Vitest).

### Run

```bash
cd frontend
pnpm test
```

### Adding tests

Vitest is configured and ready. Example test structure:

```tsx
import { render, screen } from '@testing-library/react'
import { PriorityBadge } from '../components/PriorityBadge'

test('renders HIGH badge with red styling', () => {
  render(<PriorityBadge priority="HIGH" />)
  const badge = screen.getByText('HIGH')
  expect(badge).toHaveClass('bg-red-100')
})
```

---

## Manual End-to-End Testing

### RBAC verification

1. Log in as each of the three seed users
2. Verify UI per role:

| Check | ADMIN | ENGINEER | VIEWER |
|---|---|---|---|
| "+ New Inspection" button visible | ✅ | ✅ | ❌ |
| "Add Finding" button visible | ✅ | ✅ | ❌ |
| "Delete" buttons visible | ✅ | ❌ | ❌ |
| "Generate Repair Plan" button visible | ✅ | ✅ | ❌ |
| `/admin` page accessible | ✅ | ❌ (redirect) | ❌ (redirect) |

### Business rule testing

**Overlap prevention:**
1. Create an inspection for turbine WT-01 on date `2024-06-01`
2. Try to create another inspection for WT-01 on `2024-06-01`
3. Expect `409 Conflict` error message in the UI

**Severity rule (BLADE_DAMAGE + crack):**
1. Open any inspection → Add Finding
2. Set Category = `BLADE_DAMAGE`, Notes = `"crack detected"`, Severity = 2
3. The UI shows an inline warning and the API returns `400 Bad Request`
4. Set Severity = 4 → save succeeds

**Repair plan generation:**
1. Open `/repair-plans` in one tab (watch for SSE events)
2. Open any inspection with findings in another tab
3. Click "Generate Repair Plan"
4. Verify in Tab 1: toast notification appears + new row highlights green for 3 seconds

### SSE stream verification

1. Open DevTools → Network → filter by `events`
2. The persistent `GET /api/events` connection should show as `EventStream` type
3. Generate a repair plan — a `plan_generated` message appears in the EventStream tab with JSON payload

### Filter testing

**Inspections page (`/inspections`):**
- Filter by date range — only matching inspections shown
- Filter by turbine — opens dropdown only on first focus (lazy-loaded)
- Filter by data source `DRONE` / `MANUAL`
- Reset clears all filters

**Repair plans page (`/repair-plans`):**
- Priority filter buttons (`ALL`, `HIGH`, `MEDIUM`, `LOW`) filter the table client-side
- No extra API calls triggered when switching priority filter

**Inspection detail — Findings search:**
- Type in the search box → findings filter by notes text (debounced API call)
