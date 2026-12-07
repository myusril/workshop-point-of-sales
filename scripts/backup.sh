#!/usr/bin/env bash
# Create a custom-format PostgreSQL backup with restrictive permissions.
# Weekly ISO-week snapshots are kept separately (default: newest 4).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Explicit environment values must win over .env (e.g. DATABASE_URL=... scripts/backup.sh).
explicit_database_url="${DATABASE_URL:-}"
explicit_backup_dir="${BACKUP_DIR:-}"
explicit_backup_retention_days="${BACKUP_RETENTION_DAYS:-}"
explicit_backup_weekly_retention="${BACKUP_WEEKLY_RETENTION:-}"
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
if [[ -n "${explicit_backup_weekly_retention}" ]]; then
  BACKUP_WEEKLY_RETENTION="${explicit_backup_weekly_retention}"
fi
if [[ -n "${explicit_backup_age_recipient}" ]]; then
  BACKUP_AGE_RECIPIENT="${explicit_backup_age_recipient}"
fi

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-${ROOT_DIR}/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
BACKUP_WEEKLY_RETENTION="${BACKUP_WEEKLY_RETENTION:-4}"

case "${BACKUP_RETENTION_DAYS}" in
  ''|*[!0-9]*)
    echo "BACKUP_RETENTION_DAYS must be a non-negative integer." >&2
    exit 1
    ;;
esac
case "${BACKUP_WEEKLY_RETENTION}" in
  ''|*[!0-9]*)
    echo "BACKUP_WEEKLY_RETENTION must be a non-negative integer." >&2
    exit 1
    ;;
esac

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
  # Run as the invoking user so the mounted backup file stays host-owned.
  if [[ ${#network_args[@]} -gt 0 ]]; then
    docker run --rm \
      --user "$(id -u):$(id -g)" \
      "${network_args[@]}" \
      -v "${BACKUP_DIR}:/backup" \
      postgres:17-alpine \
      pg_dump --format=custom --no-owner --no-privileges --file="/backup/${filename}" "${docker_url}"
  else
    docker run --rm \
      --user "$(id -u):$(id -g)" \
      -v "${BACKUP_DIR}:/backup" \
      postgres:17-alpine \
      pg_dump --format=custom --no-owner --no-privileges --file="/backup/${filename}" "${docker_url}"
  fi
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

# Daily retention never walks into the weekly/ directory.
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'workshop-pos-*.dump*' -mtime +"${BACKUP_RETENTION_DAYS}" -delete

# One ISO-week snapshot every Sunday (UTC); keep the newest N by filename.
if [[ "$(date -u +%u)" == "7" ]]; then
  weekly_dir="${BACKUP_DIR}/weekly"
  if ! mkdir -p "${weekly_dir}"; then
    echo "Backup failed: cannot create weekly retention directory." >&2
    exit 1
  fi
  if ! chmod 700 "${weekly_dir}"; then
    echo "Backup failed: cannot secure weekly retention directory." >&2
    exit 1
  fi

  weekly_suffix=".dump"
  if [[ "${target}" == *.age ]]; then weekly_suffix=".dump.age"; fi
  weekly_target="${weekly_dir}/workshop-pos-week-$(date -u +%G-W%V)${weekly_suffix}"

  if [[ -e "${weekly_target}" ]]; then
    echo "Weekly snapshot already exists for this ISO week; keeping the existing file." >&2
  else
    if ! cp -p "${target}" "${weekly_target}"; then
      echo "Backup failed: cannot copy the weekly snapshot." >&2
      exit 1
    fi
    if ! chmod 600 "${weekly_target}"; then
      echo "Backup failed: cannot secure the weekly snapshot." >&2
      exit 1
    fi
  fi

  # Keep the newest weekly files by name; delete the remainder.
  stale_files="$(find "${weekly_dir}" -maxdepth 1 -type f -name 'workshop-pos-week-*.dump*' -print | sort -r | tail -n +"$((BACKUP_WEEKLY_RETENTION + 1))")"
  while IFS= read -r stale; do
    [[ -n "${stale}" ]] || continue
    if ! rm -f -- "${stale}"; then
      echo "Backup failed: cannot prune old weekly snapshots." >&2
      exit 1
    fi
  done <<< "${stale_files}"
fi

echo "${target}"
