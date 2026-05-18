# Database Schema

## PostgreSQL (primary — via Prisma)

### Entity Relationship Diagram

```
┌─────────────┐       ┌──────────────────┐       ┌─────────────┐
│    User      │       │    Inspection     │       │   Finding   │
├─────────────┤       ├──────────────────┤       ├─────────────┤
│ id (cuid)   │       │ id (cuid)         │       │ id (cuid)   │
│ email       │       │ date (DateTime)   │◄──┐   │ category    │
│ name        │       │ inspectorName?    │   │   │ severity    │
│ role        │       │ dataSource        │   │   │ estimatedCost│
│ passwordHash│       │ rawPackageUrl?    │   │   │ notes?      │
└─────────────┘       │ turbineId (FK)    │   └───│ inspectionId│
                      │ createdAt         │       │ createdAt   │
┌─────────────┐       └──────────────────┘       └─────────────┘
│   Turbine   │              │ 1
├─────────────┤              │
│ id (cuid)   │◄─────────────┘ n
│ name        │
│ manufacturer│       ┌──────────────────┐
│ mwRating?   │       │   RepairPlan     │
│ lat?        │       ├──────────────────┤
│ lng?        │       │ id (cuid)         │
│ createdAt   │       │ inspectionId (FK) │ ← unique (1:1 with Inspection)
│ updatedAt   │       │ priority          │
└─────────────┘       │ totalEstimatedCost│
                      │ snapshotJson      │ ← JSON snapshot of adjusted findings
                      │ createdAt         │
                      └──────────────────┘
```

---

### Tables

#### `User`
| Column | Type | Constraints |
|---|---|---|
| `id` | String | PK, cuid() |
| `email` | String | Unique |
| `name` | String | |
| `role` | Enum(Role) | ADMIN \| ENGINEER \| VIEWER |
| `passwordHash` | String | bcrypt |

Seeded users (password: `password123`):
- `admin@turbineops.com` → ADMIN
- `engineer@turbineops.com` → ENGINEER
- `viewer@turbineops.com` → VIEWER

---

#### `Turbine`
| Column | Type | Constraints |
|---|---|---|
| `id` | String | PK, cuid() |
| `name` | String | Required |
| `manufacturer` | String? | Optional |
| `mwRating` | Float? | Optional |
| `lat` | Float? | Optional |
| `lng` | Float? | Optional |
| `createdAt` | DateTime | default now() |
| `updatedAt` | DateTime | auto-updated |

---

#### `Inspection`
| Column | Type | Constraints |
|---|---|---|
| `id` | String | PK, cuid() |
| `date` | DateTime | Required |
| `inspectorName` | String? | Optional |
| `dataSource` | Enum(DataSource) | DRONE \| MANUAL |
| `rawPackageUrl` | String? | Optional |
| `turbineId` | String | FK → Turbine.id |
| `createdAt` | DateTime | default now() |

**Indexes:**
- `(turbineId, date)` — enforces overlap-prevention check and speeds up filtered queries

**Business rule:** No two inspections for the same turbine on the same calendar date (409 ConflictException).

---

#### `Finding`
| Column | Type | Constraints |
|---|---|---|
| `id` | String | PK, cuid() |
| `category` | Enum(FindingCategory) | BLADE_DAMAGE \| LIGHTNING \| EROSION \| UNKNOWN |
| `severity` | Int | 1–5 |
| `estimatedCost` | Float | USD |
| `notes` | String? | Optional |
| `inspectionId` | String | FK → Inspection.id |
| `createdAt` | DateTime | default now() |

**Indexes:** `(inspectionId)`

**Business rule:** If `category = BLADE_DAMAGE` and `notes` contains `"crack"` (case-insensitive), `severity` must be ≥ 4 (400 BadRequestException).

---

#### `RepairPlan`
| Column | Type | Constraints |
|---|---|---|
| `id` | String | PK, cuid() |
| `inspectionId` | String | FK → Inspection.id, **Unique** |
| `priority` | Enum(Priority) | HIGH \| MEDIUM \| LOW |
| `totalEstimatedCost` | Float | Sum of all finding costs |
| `snapshotJson` | Json | Adjusted findings at generation time |
| `createdAt` | DateTime | default now() |

**Priority derivation:**
```
maxSeverity ≥ 5  →  HIGH
maxSeverity ≥ 3  →  MEDIUM
otherwise        →  LOW
```

**Severity adjustment** (applied before priority):
- `BLADE_DAMAGE` + `"crack"` in notes + `severity < 4` → boosted to `4`

Generating a plan `upsert`s — re-generating replaces the existing plan.

---

## MongoDB (audit log)

Collection: **`logs`** (in database configured via `MONGO_DB` env var)

Every significant mutation writes an audit document:

```json
{
  "_id": "ObjectId",
  "kind": "INSPECTION_CREATED | INSPECTION_UPDATED | INSPECTION_DELETED | PLAN_GENERATED",
  "inspectionId": "cuid string",
  "payload": { ... },
  "at": "ISODate"
}
```

| `kind` | Triggered by |
|---|---|
| `INSPECTION_CREATED` | `POST /api/inspections` |
| `INSPECTION_UPDATED` | `PUT /api/inspections/:id` |
| `INSPECTION_DELETED` | `DELETE /api/inspections/:id` |
| `PLAN_GENERATED` | `POST /api/repair-plans/:id/generate` |

MongoDB is **append-only** for audit purposes — no documents are updated or deleted by the application.
