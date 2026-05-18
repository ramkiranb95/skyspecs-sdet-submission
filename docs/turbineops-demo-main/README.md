# TurbineOps Lite

**TurbineOps Lite** is a production-ready full-stack application for managing wind turbine inspections, findings, and generated repair plans. It demonstrates enterprise patterns including role-based access control (RBAC), business rule enforcement, real-time event streaming, dual API interfaces (REST + GraphQL), and comprehensive audit logging.

**Stack:** React 18 + TypeScript · NestJS + GraphQL · PostgreSQL (Prisma) · MongoDB · Docker

---

## Quick Start (Docker)

```bash
# 1. Copy environment file
cp .env.example .env
# Edit JWT_SECRET in .env (everything else works as-is)

# 2. Build and start all services
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| REST API | http://localhost:4000/api |
| Swagger Docs | http://localhost:4000/api/docs |
| GraphQL | http://localhost:4000/graphql |

**Login credentials** (password: `password123`)

| Email | Role |
|---|---|
| `admin@turbineops.com` | ADMIN — full access |
| `engineer@turbineops.com` | ENGINEER — create/edit, no delete |
| `viewer@turbineops.com` | VIEWER — read-only |

---

## Local Development

```bash
# Start databases only
docker compose up -d postgres mongo

# Backend (hot-reload)
cd backend && pnpm install && pnpm prisma:migrate && pnpm dev

# Frontend (separate terminal)
cd frontend && pnpm install && pnpm dev
```

Frontend dev server: http://localhost:5173 (proxies `/api` → localhost:4000)

---

## Key Features

- **RBAC** — three roles (ADMIN / ENGINEER / VIEWER) enforced on both API and UI
- **Inspection overlap prevention** — a turbine cannot have two inspections on the same date
- **Severity business rule** — BLADE_DAMAGE + "crack" in notes requires severity ≥ 4
- **Repair plan generation** — computes priority (HIGH/MEDIUM/LOW) from max finding severity
- **Realtime SSE** — plan_generated events broadcast to all connected clients instantly
- **Dual API** — full REST + GraphQL interfaces
- **Audit log** — every mutation is written to MongoDB

---

## 📚 Documentation

Start here for comprehensive guidance:

| Doc | Purpose |
|---|---|
| **[INSTALL.md](docs/INSTALL.md)** | Setup guide — Docker, local dev, environment config |
| **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** | System design — modules, data flow, patterns |
| **[API.md](docs/API.md)** | API reference — REST endpoints, GraphQL queries/mutations |
| **[DB_SCHEMA.md](docs/DB_SCHEMA.md)** | Database — schema, relationships, validation rules |
| **[TESTING.md](docs/TESTING.md)** | Testing — unit, integration, manual verification |

**First time?** Start with [INSTALL.md](docs/INSTALL.md) → [ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Project Structure

```
TurbineOps-Lite/
├── backend/                  NestJS API
│   ├── src/
│   │   ├── auth/             JWT auth, guards, decorators
│   │   ├── turbines/         Turbine CRUD
│   │   ├── inspections/      Inspection CRUD + overlap check
│   │   ├── findings/         Findings CRUD + severity rule
│   │   ├── repair-plans/     Plan generation + SSE broadcast
│   │   ├── graphql/          GraphQL resolvers + schema
│   │   ├── prisma/           PrismaService
│   │   └── mongo/            MongoService (audit logs)
│   ├── prisma/schema.prisma
│   ├── Dockerfile.backend
│   └── docker-entrypoint.sh  Env check + migrations + seed + start
│
├── frontend/                 React + Vite
│   ├── src/
│   │   ├── api/              Axios + Apollo API functions
│   │   ├── components/       Shared UI components
│   │   ├── context/          AuthContext (token + role)
│   │   ├── hooks/            useSSE
│   │   ├── pages/            7 pages (Login, Turbines, Inspections, etc.)
│   │   └── routes/           ProtectedRoute, AdminRoute, PublicRoute
│   ├── nginx.conf            Prod nginx — proxies /api to backend
│   └── Dockerfile.frontend
│
├── docs/                     Project documentation
├── docker-compose.yml        All 4 services
└── .env.example              Environment variable template
```
