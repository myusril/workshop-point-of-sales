#!/usr/bin/env bash
# Restore a custom-format dump into an explicitly named target database.
# The target database must be supplied via RESTORE_DATABASE_URL and must differ
# from the live/source database to avoid overwriting production by accident.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Explicit environment values must win over .env.
explicit_database_url="${DATABASE_URL:-}"
if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi
if [[ -n "${explicit_database_url}" ]]; then DATABASE_URL="${explicit_database_url}"; fi

usage() {
  echo "Usage: $0 <backup-file> [--yes]" >&2
  echo "Requires RESTORE_DATABASE_URL pointing at a distinct disposable target database." >&2
  exit 2
}

database_name_from_url() {
  local url="$1"
  local without_query="${url%%\?*}"
  local path="${without_query#*://}"
  case "${path}" in
    */*) printf '%s' "${path#*/}" ;;
    *) printf '%s' "" ;;
  esac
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
  echo "RESTORE_DATABASE_URL is required (distinct disposable target database)." >&2
  exit 1
}
if [[ "${confirmed}" != "true" ]]; then
  echo "Refusing to overwrite data without --yes." >&2
  exit 1
fi

target_database="$(database_name_from_url "${RESTORE_DATABASE_URL}")"
[[ -n "${target_database}" ]] || {
  echo "RESTORE_DATABASE_URL must include a database name." >&2
  exit 1
}

if [[ -n "${DATABASE_URL:-}" ]]; then
  if [[ "${RESTORE_DATABASE_URL}" == "${DATABASE_URL}" ]]; then
    echo "Refusing to restore: RESTORE_DATABASE_URL equals DATABASE_URL." >&2
    exit 1
  fi
  source_database="$(database_name_from_url "${DATABASE_URL}")"
  if [[ "${target_database}" == "${source_database}" ]]; then
    echo "Refusing to restore: target database '${target_database}' equals the source database name." >&2
    echo "Use a distinct disposable database name." >&2
    exit 1
  fi
fi

# Redacted progress output: database name only, never credentials or host.
echo "Restore target database: ${target_database}"

work_file="${backup_file}"
cleanup_file=""

cleanup() {
  if [[ -n "${cleanup_file}" ]]; then rm -f "${cleanup_file}"; fi
}

if [[ "${backup_file}" == *.age ]]; then
  if ! command -v age >/dev/null 2>&1; then
    echo "Encrypted backup requires age" >&2
    exit 1
  fi
  age_identity_args=()
  if [[ -n "${BACKUP_AGE_IDENTITY:-}" ]]; then
    if [[ ! -f "${BACKUP_AGE_IDENTITY}" ]]; then
      echo "BACKUP_AGE_IDENTITY does not exist." >&2
      exit 1
    fi
    age_identity_args=(-i "${BACKUP_AGE_IDENTITY}")
  fi
  cleanup_file="$(mktemp "${TMPDIR:-/tmp}/workshop-pos-restore.XXXXXX")"
  chmod 600 "${cleanup_file}"
  trap cleanup EXIT
  if [[ ${#age_identity_args[@]} -gt 0 ]]; then
    if ! age -d "${age_identity_args[@]}" -o "${cleanup_file}" "${backup_file}"; then
      echo "Decryption failed; the age identity may be missing or wrong." >&2
      exit 1
    fi
  else
    if ! age -d -o "${cleanup_file}" "${backup_file}"; then
      echo "Decryption failed; the age identity may be missing or wrong." >&2
      exit 1
    fi
  fi
  work_file="${cleanup_file}"
fi

backup_dir="$(cd "$(dirname "${work_file}")" && pwd)"
backup_name="$(basename "${work_file}")"

if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error \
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
  if [[ ${#network_args[@]} -gt 0 ]]; then
    docker run --rm \
      "${network_args[@]}" \
      -v "${backup_dir}:/backup:ro" \
      postgres:17-alpine \
      pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error \
      --dbname="${docker_url}" "/backup/${backup_name}"
  else
    docker run --rm \
      -v "${backup_dir}:/backup:ro" \
      postgres:17-alpine \
      pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error \
      --dbname="${docker_url}" "/backup/${backup_name}"
  fi
fi

echo "Restore completed into the target database."
