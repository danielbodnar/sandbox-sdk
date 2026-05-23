#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Deploying backend (techdays-lab)..."
(cd apps/backend && wrangler deploy)

echo
echo "→ Deploying frontend (techdays)..."
(cd apps/frontend && wrangler deploy)

echo
echo "Deployed."
echo "  Frontend: https://techdays.bitbuilder.workers.dev"
echo "  Backend:  https://techdays-lab.bitbuilder.workers.dev"
echo
echo "Test the backend with:"
echo "  curl -X POST https://techdays-lab.bitbuilder.workers.dev/join"
