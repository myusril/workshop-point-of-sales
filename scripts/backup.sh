#!/usr/bin/env bash
# Create a custom-format PostgreSQL backup with restrictive permissions.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Explicit environment values must win over .env (e.g. DATABASE_URL=... scripts/backup.sh).
explicit_database_url="${DATABASE_URL:-}"
explicit_backup_dir="${BACKUP_DIR:-}"
explicit_backup_retention_days="${BACKUP_RETENTION_DAYS:-}"
explicit_backup_age_recipient="${BACKUP_AGE_RECIPIENT:-}"
if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

if [[ -n "${explicit_database_url}" ]]; then DATABASE_URL="${explicit_database_url}"; fi
if [[ -n "${explicit_backup_dir}" ]]; then BACKUP_DIR="${explicit_backup_dir}"; fi
if [[ -n "${explicit_backup_retention_days}" ]]; then
  BACKUP_RETENTION_DAYS="${explicit_backup_retention_days}"
fi
if [[ -n "${explicit_backup_age_recipient}" ]]; then
  BACKUP_AGE_RECIPIENT="${explicit_backup_age_recipient}"
fi

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-${ROOT_DIR}/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"
BACKUP_DIR="$(cd "${BACKUP_DIR}" && pwd)"
umask 077

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
filename="workshop-pos-${timestamp}.dump"
target="${BACKUP_DIR}/${filename}"

if command -v pg_dump >/dev/null 2>&1; then
  pg_dump --format=custom --no-owner --no-privileges --file="${target}" "${DATABASE_URL}"
else
  docker_url="${DATABASE_URL}"
  network_args=()
  if [[ "${docker_url}" == *"@db:"* ]]; then
    network_args=(--network "${COMPOSE_PROJECT_NAME:-workshop-pos}_default")
    docker network inspect "${COMPOSE_PROJECT_NAME:-workshop-pos}_default" >/dev/null 2>&1 || {
      echo "Compose network not found; start the stack first or install pg_dump." >&2
      exit 1
    }
  else
    docker_url="$(printf '%s' "${docker_url}" | sed -E 's#@(localhost|127\.0\.0\.1):#@host.docker.internal:#')"
    network_args=(--add-host=host.docker.internal:host-gateway)
  fi
  docker run --rm \
    "${network_args[@]}" \
    -v "${BACKUP_DIR}:/backup" \
    postgres:17-alpine \
    pg_dump --format=custom --no-owner --no-privileges --file="/backup/${filename}" "${docker_url}"
fi

if [[ ! -s "${target}" ]]; then
  echo "Backup failed: no output file" >&2
  exit 1
fi

if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  if ! command -v age >/dev/null 2>&1; then
    echo "BACKUP_AGE_RECIPIENT is set but age is not installed" >&2
    exit 1
  fi
  age -r "${BACKUP_AGE_RECIPIENT}" -o "${target}.age" "${target}"
  rm -f "${target}"
  target="${target}.age"
fi

chmod 600 "${target}"
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'workshop-pos-*.dump*' -mtime +"${BACKUP_RETENTION_DAYS}" -delete

echo "${target}"
