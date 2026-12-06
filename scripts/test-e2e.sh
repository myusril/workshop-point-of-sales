#!/usr/bin/env bash
# Playwright smoke test against a disposable PostgreSQL 17 and a dev server.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

container_name="workshop-pos-e2e-$$"

cleanup() {
  if [[ -n "${container_name:-}" ]]; then
    docker rm -f "${container_name}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [[ -z "${E2E_DATABASE_URL:-}" ]]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker is required to start a disposable E2E database." >&2
    exit 1
  fi
  db_password="$(openssl rand -hex 16)"
  docker run -d --rm --name "${container_name}" \
    -e POSTGRES_USER=test \
    -e POSTGRES_PASSWORD="${db_password}" \
    -e POSTGRES_DB=test \
    -p 127.0.0.1::5432 \
    postgres:17-alpine >/dev/null

  ready="false"
  for _ in $(seq 1 60); do
    if docker exec "${container_name}" pg_isready -U test -d test >/dev/null 2>&1; then
      ready="true"
      break
    fi
    sleep 1
  done
  if [[ "${ready}" != "true" ]]; then
    echo "E2E database did not become ready." >&2
    exit 1
  fi

  port="$(docker port "${container_name}" 5432/tcp | head -1 | sed 's/.*://')"
  E2E_DATABASE_URL="postgres://test:${db_password}@127.0.0.1:${port}/test"
fi

export DATABASE_URL="${E2E_DATABASE_URL}"
export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$(openssl rand -hex 32)}"
export BETTER_AUTH_URL="http://127.0.0.1:3100"
export NEXT_PUBLIC_DEMO_MODE="false"
export LOG_LEVEL="${LOG_LEVEL:-error}"

node scripts/migrate.mjs
npx playwright install chromium
npx playwright test
