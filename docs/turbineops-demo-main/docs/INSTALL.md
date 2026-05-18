# Installation Guide

## Prerequisites

| Tool | Version | Purpose |
|---|---|---|
| Docker Desktop | Latest | Run all services via compose |
| Docker Compose | v2+ | Orchestrate containers |
| Node.js | 20+ | Local dev (optional if using Docker) |
| pnpm | 9+ | Package manager |

Install pnpm if needed:
```bash
npm install -g pnpm
```

---

## Option A — Full Docker (Recommended)

Runs all four services (PostgreSQL, MongoDB, backend, frontend) in containers. No local Node or database setup required.

### 1. Configure environment

```bash
cp .env.example .env
```

Open `.env` and set a strong `JWT_SECRET`. The database URLs work as-is for Docker networking.

```env
DATABASE_URL=postgresql://app:app@postgres:5432/turbineops?schema=public
MONGO_URL=mongodb://mongo:27017
MONGO_DB=turbineops
JWT_SECRET=your-strong-secret-here   # ← change this
JWT_EXPIRES_IN=7d
PORT=4000
NODE_ENV=production
```

### 2. Build and start

```bash
docker compose up --build
```

On first boot the backend container will:
1. Validate all required environment variables (exits with a clear error if any are missing)
2. Run Prisma migrations (`prisma migrate deploy`)
3. Seed the database with three users
4. Start NestJS on port 4000

### 3. Open in browser

| URL | What |
|---|---|
| http://localhost:3000 | React frontend |
| http://localhost:4000/api/docs | Swagger REST docs |
| http://localhost:4000/graphql | GraphQL playground |

### Useful Docker commands

```bash
# Run in background
docker compose up --build -d

# Stream logs
docker compose logs -f

# Stop all containers
docker compose down

# Stop and wipe database volumes (fresh start)
docker compose down -v

# Rebuild a single service
docker compose up --build backend
```

---

## Option B — Local Development

Run databases in Docker, run backend and frontend locally with hot-reload.

### 1. Start databases only

```bash
docker compose up -d postgres mongo
# or via Makefile:
make dev-up
```

### 2. Configure environment

```bash
cp .env.example .env
```

Update `.env` to use `localhost` instead of Docker service names:

```env
DATABASE_URL=postgresql://app:app@localhost:5432/turbineops?schema=public
MONGO_URL=mongodb://localhost:27017
MONGO_DB=turbineops
JWT_SECRET=dev-secret-change-me
JWT_EXPIRES_IN=7d
PORT=4000
NODE_ENV=development
```

### 3. Backend

```bash
cd backend
pnpm install
pnpm prisma:generate
pnpm prisma:migrate     # creates tables + runs seed
pnpm dev                # hot-reload via nest start --watch
```

Backend available at: http://localhost:4000

### 4. Frontend

In a separate terminal:

```bash
cd frontend
pnpm install
pnpm dev                # Vite dev server with HMR
```

Frontend available at: http://localhost:5173

> The Vite dev server proxies `/api` and `/graphql` to `localhost:4000` automatically (configured in `vite.config.ts`).

---

## Makefile shortcuts

```bash
make dev-up      # docker compose up -d postgres mongo
make dev-down    # docker compose down
make backend     # cd backend && pnpm install && pnpm dev
make frontend    # cd frontend && pnpm install && pnpm dev
make migrate     # cd backend && pnpm prisma:migrate
make seed        # cd backend && pnpm seed
make test        # run backend + frontend tests
```

---

## Seed users

After setup, log in with any of these accounts (password: `password123`):

| Email | Role | Capabilities |
|---|---|---|
| `admin@turbineops.com` | ADMIN | Full access, delete, admin panel |
| `engineer@turbineops.com` | ENGINEER | Create/edit, no delete |
| `viewer@turbineops.com` | VIEWER | Read-only |

---

## Troubleshooting

### Backend won't start — "Missing required environment variables"
Copy `.env.example` to `.env` and ensure all listed variables are set.

### Prisma OpenSSL error on Alpine
The `Dockerfile.backend` installs OpenSSL via `apk` and the `schema.prisma` sets `binaryTargets = ["linux-musl-openssl-3.0.x"]`. If you see this error locally, run:
```bash
cd backend && pnpm prisma:generate
```

### Port already in use
```bash
# Find and kill the process on a port
lsof -ti:4000 | xargs kill
lsof -ti:3000 | xargs kill
```

### Wipe and restart from scratch
```bash
docker compose down -v    # removes volumes
docker compose up --build
```
