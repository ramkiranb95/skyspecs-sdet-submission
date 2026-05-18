#!/bin/sh
set -e

# ── Required environment variable check ──────────────────────────────────────
REQUIRED_VARS="DATABASE_URL MONGO_URL MONGO_DB JWT_SECRET"

missing=""
for var in $REQUIRED_VARS; do
  eval val=\$$var
  if [ -z "$val" ]; then
    missing="$missing\n  - $var"
  fi
done

if [ -n "$missing" ]; then
  echo ""
  echo "╔══════════════════════════════════════════════════════════╗"
  echo "║  ERROR: Missing required environment variables           ║"
  echo "╚══════════════════════════════════════════════════════════╝"
  printf "%b\n" "$missing"
  echo ""
  echo "Copy .env.example to .env and fill in the values, then retry."
  echo ""
  exit 1
fi

echo "✔  All required environment variables are present."

# ── Run Prisma migrations ─────────────────────────────────────────────────────
echo "→  Running database migrations…"
npx prisma migrate deploy

# ── Seed database (idempotent — skips if already seeded) ─────────────────────
echo "→  Seeding database…"
node dist/seed.js 2>/dev/null || true

echo "✔  Database ready. Starting backend on port 4000…"
echo ""

exec "$@"
