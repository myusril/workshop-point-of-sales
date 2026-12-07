#!/usr/bin/env bash
# Run the DB-backed integration suite against a disposable PostgreSQL 17.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

container_name="workshop-pos-it-$$"

cleanup() {
  if [[ -n "${container_name:-}" ]]; then
    docker rm -f "${container_name}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker is required to start a disposable integration database." >&2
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
    if docker exec "${container_name}" pg_isready -h 127.0.0.1 -U test -d test >/dev/null 2>&1; then
      ready="true"
      break
    fi
    sleep 1
  done
  if [[ "${ready}" != "true" ]]; then
    echo "Integration database did not become ready." >&2
    exit 1
  fi

  port="$(docker port "${container_name}" 5432/tcp | head -1 | sed 's/.*://')"
  TEST_DATABASE_URL="postgres://test:${db_password}@127.0.0.1:${port}/test"
fi

export DATABASE_URL="${TEST_DATABASE_URL}"
export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$(openssl rand -hex 32)}"
export BETTER_AUTH_URL="http://localhost:3000"
export LOG_LEVEL="${LOG_LEVEL:-error}"

node scripts/migrate.mjs
npx vitest run --config vitest.integration.config.ts
