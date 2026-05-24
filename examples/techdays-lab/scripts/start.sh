#!/usr/bin/env bash
# Provision a single participant sandbox and print the lab URL.
set -euo pipefail

BACKEND="${LAB_BACKEND:-https://techdays-lab.bitbuilder.workers.dev}"
NAME="${1:-}"

if [ -n "$NAME" ]; then
  RESPONSE=$(curl -fsSL -X POST "$BACKEND/join" -H "content-type: application/json" -d "{\"name\":\"$NAME\"}")
else
  RESPONSE=$(curl -fsSL -X POST "$BACKEND/join")
fi

LAB_URL=$(node -e "process.stdout.write(JSON.parse(process.argv[1]).labUrl)" "$RESPONSE")
SANDBOX_ID=$(node -e "process.stdout.write(JSON.parse(process.argv[1]).sandboxId)" "$RESPONSE")

if [ -z "$LAB_URL" ] || [ -z "$SANDBOX_ID" ]; then
  echo "  Error: failed to parse /join response"
  echo "  Raw response: $RESPONSE"
  exit 1
fi

echo
echo "  Lab URL:    $LAB_URL"
echo "  Sandbox ID: $SANDBOX_ID"
echo

if command -v pbcopy >/dev/null; then
  echo -n "$LAB_URL" | pbcopy && echo "  (copied to clipboard)"
elif command -v wl-copy >/dev/null; then
  echo -n "$LAB_URL" | wl-copy && echo "  (copied to clipboard)"
elif command -v xclip >/dev/null; then
  echo -n "$LAB_URL" | xclip -selection clipboard && echo "  (copied to clipboard)"
fi
