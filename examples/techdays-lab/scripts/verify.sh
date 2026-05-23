#!/usr/bin/env bash
# Interactive pre-deployment verification.
# Confirms account, subdomain, worker names, secrets, then waits for explicit y.
set -euo pipefail

cd "$(dirname "$0")/.."

bold() { printf "\033[1m%s\033[0m\n" "$1"; }
note() { printf "  %s\n" "$1"; }
ask()  { printf "\033[36m? %s\033[0m " "$1"; read -r REPLY; }

bold "TechDays Lab  # pre-deployment verification"
echo

# 1. Wrangler installed?
if ! command -v wrangler >/dev/null; then
  note "wrangler not found. Install: npm install -g wrangler"
  exit 1
fi
note "wrangler: $(wrangler --version | head -1)"

# 2. Authenticated?
if ! wrangler whoami 2>&1 | grep -q "@"; then
  note "Not authenticated. Run: wrangler login"
  exit 1
fi
ACCOUNT_INFO=$(wrangler whoami 2>&1)
echo "$ACCOUNT_INFO" | grep -E "(Account|email)" | sed 's/^/  /'

# 3. Confirm account
EXPECTED_ACCOUNT="5dae265f74e6077ad674a3d855bf9853"
if ! echo "$ACCOUNT_INFO" | grep -q "$EXPECTED_ACCOUNT"; then
  note "WARNING: expected account ID $EXPECTED_ACCOUNT (BitBuilder Cloud)"
  ask "Continue with the currently authenticated account? [y/N]"
  [[ "$REPLY" =~ ^[Yy]$ ]] || exit 1
fi

# 4. Worker names
echo
bold "Workers to deploy"
note "Frontend:  techdays         → techdays.bitbuilder.workers.dev"
note "Backend:   techdays-lab     → techdays-lab.bitbuilder.workers.dev"

# 5. Required secrets on backend
echo
bold "Backend secrets"
SECRETS=$(cd apps/backend && wrangler secret list 2>/dev/null || echo "")
if echo "$SECRETS" | grep -q "ANTHROPIC_API_KEY"; then
  note "ANTHROPIC_API_KEY: set"
else
  note "ANTHROPIC_API_KEY: NOT SET"
  ask "Set it now? [y/N]"
  if [[ "$REPLY" =~ ^[Yy]$ ]]; then
    cd apps/backend && wrangler secret put ANTHROPIC_API_KEY && cd ../..
  fi
fi

# 6. Confirmation
echo
bold "Ready to deploy. Plan:"
note "1. cd apps/backend && wrangler deploy"
note "2. cd apps/frontend && wrangler deploy"
note "3. Open https://techdays-lab.bitbuilder.workers.dev/health to verify"
echo
ask "Proceed? [y/N]"
[[ "$REPLY" =~ ^[Yy]$ ]] || { note "Aborted."; exit 0; }

bold "Verification complete. Run: bash scripts/deploy.sh"
