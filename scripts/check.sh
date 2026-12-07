#!/usr/bin/env bash
# Aggregate gate for the repository. Run after the final edit.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"
export NEXT_TELEMETRY_DISABLED=1
export EXPO_NO_TELEMETRY=1

step() {
  echo
  echo "==> $*"
}

step "Clean install"
# Explicitly include dev dependencies: an ambient NODE_ENV=production must not
# silently strip tsc/eslint/vitest and let gates fall through to a global tool.
npm ci --include=dev
for tool in tsc eslint vitest playwright; do
  if [[ ! -x "node_modules/.bin/${tool}" ]]; then
    echo "Missing local dev tool: node_modules/.bin/${tool}" >&2
    exit 1
  fi
done
./node_modules/.bin/tsc --version

step "Typecheck"
npm run typecheck

step "Lint"
npm run lint

step "Format check"
npm run format:check

step "UI library guard"
node scripts/ui-library-guard.mjs

step "UI library guard fixtures"
node scripts/ui-library-guard.mjs --self-test

step "Unit tests"
npm run test

step "Mobile tests"
npm run test:mobile

step "Mobile Android export"
npm run mobile:export

step "Integration tests"
npm run test:integration

step "Production build"
npm run build

step "License audit"
npm run license:audit

step "License audit rejects a forbidden fixture"
if node scripts/license-audit.mjs --fixture scripts/fixtures/license-forbidden.json >/tmp/license-forbidden.out 2>&1; then
  echo "License audit accepted a GPL fixture" >&2
  cat /tmp/license-forbidden.out >&2
  exit 1
fi

step "License audit accepts a permissive OR alternative"
node scripts/license-audit.mjs --fixture scripts/fixtures/license-allowed-or.json

step "Playwright smoke"
npm run test:e2e
