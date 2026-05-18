# Architecture

## Overview

TurbineOps Lite is a full-stack web application for managing wind turbine inspections, findings, and AI-generated repair plans. It follows a three-tier architecture: React frontend → NestJS backend → PostgreSQL + MongoDB.

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (port 3000)                      │
│                                                                 │
│   React 18 + TypeScript + Vite                                  │
│   ┌──────────┐ ┌───────────┐ ┌──────────┐ ┌────────────────┐  │
│   │ Turbines │ │Inspections│ │ Findings │ │  Repair Plans  │  │
│   └──────────┘ └───────────┘ └──────────┘ └────────────────┘  │
│                                                                 │
│   Axios (REST)  ·  Apollo Client (GraphQL)  ·  EventSource SSE  │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP / SSE  (nginx proxy /api → :4000)
┌────────────────────────────▼────────────────────────────────────┐
│                     NestJS API  (port 4000)                     │
│                                                                 │
│  REST  /api/*          GraphQL  /graphql       SSE  /api/events │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Auth  │  Turbines  │  Inspections  │  Findings  │  Plans │  │
│  └────────┴────────────┴───────────────┴────────────┴────────┘  │
│                                                                 │
│  JwtAuthGuard  ·  RolesGuard  ·  Prisma ORM  ·  MongoService   │
└──────────┬──────────────────────────────────────┬──────────────┘
           │                                      │
┌──────────▼──────────┐                ┌──────────▼──────────┐
│  PostgreSQL  :5432   │                │  MongoDB  :27017     │
│  (Prisma / primary) │                │  (audit logs)        │
└─────────────────────┘                └─────────────────────┘
```

---

## Frontend

| Concern | Tool |
|---|---|
| Framework | React 18 + TypeScript |
| Build | Vite 5 |
| Routing | React Router v6 |
| Styling | Tailwind CSS v3 |
| HTTP | Axios (REST), Apollo Client (GraphQL) |
| Realtime | Browser `EventSource` (SSE) |
| Auth state | React Context + localStorage |

### Route guard hierarchy

```
PublicRoute  (/login)          — redirect to /turbines if already logged in
ProtectedRoute                 — redirect to /login if no JWT
  /turbines
  /turbines/:id
  /inspections
  /inspections/:id
  /repair-plans
  AdminRoute                   — redirect to /turbines if role ≠ ADMIN
    /admin
```

### Role-based UI

| Action | ADMIN | ENGINEER | VIEWER |
|---|---|---|---|
| View all pages | ✅ | ✅ | ✅ |
| Create turbines / inspections / findings | ✅ | ✅ | ❌ |
| Edit turbines / inspections / findings | ✅ | ✅ | ❌ |
| Generate repair plan | ✅ | ✅ | ❌ |
| Delete anything | ✅ | ❌ | ❌ |
| `/admin` panel | ✅ | ❌ | ❌ |

### Lazy API loading

Each page fetches only its own data. Cross-resource fetches (e.g. turbine list in inspection filter) are lazy-loaded on first user interaction using a `useRef` guard to prevent duplicate calls.

---

## Backend

Built with **NestJS** (modular, decorator-based Node.js framework).

### Module map

```
AppModule
├── AuthModule          JWT strategy, login endpoint, RolesGuard
├── TurbinesModule      CRUD for Turbine entities
├── InspectionsModule   CRUD + overlap-prevention + MongoDB audit
├── FindingsModule      CRUD + BLADE_DAMAGE severity rule enforcement
├── RepairPlansModule   Generate plan + SSE broadcast + MongoDB audit
├── GraphqlModule       Code-first schema (auto-generates schema.gql)
├── PrismaModule        Singleton PrismaService (global)
└── MongoModule         MongoService for audit log writes
```

### Authentication & Authorisation

- Login: `POST /api/auth/login` → returns `{ token, user }` JWT (HS256)
- Every protected endpoint uses `JwtAuthGuard` + `RolesGuard`
- `@Roles(ADMIN, ENGINEER, VIEWER)` decorator controls per-endpoint access
- Three seeded users: `admin@turbineops.com`, `engineer@turbineops.com`, `viewer@turbineops.com`

### Business rules

1. **Overlap prevention** — a turbine cannot have two inspections on the same calendar date (`ConflictException` 409)
2. **Severity rule** — a finding with `category = BLADE_DAMAGE` and `"crack"` in notes must have `severity ≥ 4` (`BadRequestException` 400)
3. **Priority derivation** — `maxSeverity ≥ 5 → HIGH`, `≥ 3 → MEDIUM`, else `LOW`
4. **Repair plan snapshot** — `snapshotJson` stores the adjusted findings at generation time; re-generating upserts the existing plan

### Realtime (SSE)

- `GET /api/events` — persistent SSE connection, no auth required
- When `POST /api/repair-plans/:id/generate` completes, `broadcastPlanGenerated()` pushes a `plan_generated` event to all connected clients
- Frontend `useSSE` hook (EventSource) listens and shows a toast + refreshes the repair plans list

---

## Databases

| Database | Role | ORM / Driver |
|---|---|---|
| PostgreSQL 16 | Primary relational store | Prisma 5 |
| MongoDB 7 | Audit / event log | Native `mongodb` driver |

See [DB_SCHEMA.md](DB_SCHEMA.md) for full entity diagram.

---

## Docker

Four services orchestrated by `docker-compose.yml`:

| Service | Image | Port |
|---|---|---|
| `postgres` | `postgres:16-alpine` | 5432 |
| `mongo` | `mongo:7` | 27017 |
| `backend` | built from `backend/Dockerfile.backend` | 4000 |
| `frontend` | built from `frontend/Dockerfile.frontend` | 3000 |

The backend container uses a shell entrypoint (`docker-entrypoint.sh`) that validates all required environment variables before running Prisma migrations and starting the server. Frontend is served by **nginx** which proxies `/api/*` to the backend container.
