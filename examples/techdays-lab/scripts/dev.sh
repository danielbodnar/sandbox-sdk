#!/usr/bin/env bash
# Run both workers locally in parallel.
set -euo pipefail
cd "$(dirname "$0")/.."

# Verify .dev.vars exists for backend
if [ ! -f apps/backend/.dev.vars ]; then
  echo "Creating apps/backend/.dev.vars from .dev.vars.example..."
  cp apps/backend/.dev.vars.example apps/backend/.dev.vars
  echo "Edit it and add your ANTHROPIC_API_KEY, then re-run."
  exit 1
fi

# Point the frontend at the local backend during dev
if [ ! -f apps/frontend/.dev.vars ]; then
  echo 'BACKEND_URL=http://localhost:8787' > apps/frontend/.dev.vars
  echo "Created apps/frontend/.dev.vars (BACKEND_URL → localhost:8787)"
fi

trap 'kill 0' EXIT

(cd apps/backend  && wrangler dev --port 8787) &
(cd apps/frontend && wrangler dev --port 8788) &
wait
