#!/usr/bin/env bash
# Restore a custom-format dump into an explicitly named target database.
# The target database must be supplied via RESTORE_DATABASE_URL to avoid
# overwriting the live database by accident.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

usage() {
  echo "Usage: $0 <backup-file> [--yes]" >&2
  echo "Requires RESTORE_DATABASE_URL pointing at a disposable target database." >&2
  exit 2
}

backup_file=""
confirmed="false"
for arg in "$@"; do
  case "${arg}" in
    --yes) confirmed="true" ;;
    -h|--help) usage ;;
    *) backup_file="${arg}" ;;
  esac
done

[[ -n "${backup_file}" ]] || usage
[[ -f "${backup_file}" ]] || { echo "Backup file not found: ${backup_file}" >&2; exit 1; }
[[ -n "${RESTORE_DATABASE_URL:-}" ]] || {
  echo "RESTORE_DATABASE_URL is required (disposable target database)." >&2
  exit 1
}
if [[ "${confirmed}" != "true" ]]; then
  echo "Refusing to overwrite data without --yes." >&2
  exit 1
fi

work_file="${backup_file}"
cleanup_file=""
if [[ "${backup_file}" == *.age ]]; then
  if ! command -v age >/dev/null 2>&1; then
    echo "Encrypted backup requires age" >&2
    exit 1
  fi
  cleanup_file="$(mktemp)"
  age -d -o "${cleanup_file}" "${backup_file}"
  work_file="${cleanup_file}"
fi

cleanup() {
  if [[ -n "${cleanup_file}" ]]; then rm -f "${cleanup_file}"; fi
}
trap cleanup EXIT

backup_dir="$(cd "$(dirname "${work_file}")" && pwd)"
backup_name="$(basename "${work_file}")"

if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --clean --if-exists --no-owner --no-privileges \
    --dbname="${RESTORE_DATABASE_URL}" "${work_file}"
else
  docker_url="${RESTORE_DATABASE_URL}"
  network_args=()
  if [[ "${docker_url}" == *"@db:"* ]]; then
    network_args=(--network "${COMPOSE_PROJECT_NAME:-workshop-pos}_default")
    docker network inspect "${COMPOSE_PROJECT_NAME:-workshop-pos}_default" >/dev/null 2>&1 || {
      echo "Compose network not found; start the stack first or install pg_restore." >&2
      exit 1
    }
  else
    docker_url="$(printf '%s' "${docker_url}" | sed -E 's#@(localhost|127\.0\.0\.1):#@host.docker.internal:#')"
    network_args=(--add-host=host.docker.internal:host-gateway)
  fi
  docker run --rm \
    "${network_args[@]}" \
    -v "${backup_dir}:/backup:ro" \
    postgres:17-alpine \
    pg_restore --clean --if-exists --no-owner --no-privileges \
    --dbname="${docker_url}" "/backup/${backup_name}"
fi

echo "Restore completed into the target database."
