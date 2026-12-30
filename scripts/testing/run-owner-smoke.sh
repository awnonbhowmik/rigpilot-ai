#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 0 ]]; then
  binaries=$1
else
  binaries=$(pg_config --bindir)
fi
if [[ ! -x "$binaries/initdb" || ! -x "$binaries/pg_ctl" ]]; then
  printf '%s\n' "Pass the directory containing PostgreSQL initdb and pg_ctl." >&2
  exit 1
fi

fixture_log=$(mktemp)
node --import tsx scripts/testing/owner-workspace.mts "$binaries" > "$fixture_log" 2>&1 &
fixture_pid=$!
cleanup() {
  kill -TERM "$fixture_pid" 2>/dev/null || true
  wait "$fixture_pid" || true
  rm -f "$fixture_log"
}
trap cleanup EXIT

for ((attempt=0; attempt<60; attempt++)); do
  kill -0 "$fixture_pid" 2>/dev/null || { cat "$fixture_log"; exit 1; }
  if curl -fsS http://127.0.0.1:3103/api/health > /dev/null 2>&1; then
    break
  fi
  sleep 1
done

RIGPILOT_OWNER_E2E_FIXTURE=$(sed -n 's/^Set RIGPILOT_OWNER_E2E_FIXTURE to \(.*\/sessions.json\) and run the owner Playwright scenario\.$/\1/p' "$fixture_log")
export RIGPILOT_OWNER_E2E_FIXTURE
if [[ ! -r "$RIGPILOT_OWNER_E2E_FIXTURE" ]] || ! curl -fsS http://127.0.0.1:3103/api/health > /dev/null; then
  cat "$fixture_log"
  exit 1
fi

npx playwright test \
  tests/e2e/private-workspace.spec.ts \
  tests/e2e/performance-ownership.spec.ts \
  tests/e2e/production-readiness.spec.ts \
  -g 'a signed-in owner|the owner plans' --workers=1
