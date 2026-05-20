#!/usr/bin/env bash
#
# Agent-X — Restore Postgres từ pg_dump custom-format backup.
#
# Usage:
#   ./pg-restore.sh ./backups/agentx_20260515T030000Z.dump
#   DB_NAME=agentx_restore_drill ./pg-restore.sh <dump>
#
# Env:
#   PGHOST, PGPORT, PGUSER, PGPASSWORD
#   DB_NAME (đích — sẽ DROP + CREATE)
#   VERIFY_CHECKSUM=true (mặc định: 1)
#
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <dump-file>" >&2
  exit 1
fi

DUMP_FILE="$1"
PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
DB_NAME="${DB_NAME:-agentx_restore_drill}"
VERIFY_CHECKSUM="${VERIFY_CHECKSUM:-1}"

if [[ ! -f "${DUMP_FILE}" ]]; then
  echo "Dump file not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [[ "${VERIFY_CHECKSUM}" == "1" && -f "${DUMP_FILE}.sha256" ]]; then
  echo "[$(date -u +%FT%TZ)] Verifying checksum..."
  sha256sum -c "${DUMP_FILE}.sha256"
fi

echo "[$(date -u +%FT%TZ)] DROP + CREATE database ${DB_NAME}"
psql --host="${PGHOST}" --port="${PGPORT}" --username="${PGUSER}" --dbname=postgres -v ON_ERROR_STOP=1 <<SQL
DROP DATABASE IF EXISTS ${DB_NAME};
CREATE DATABASE ${DB_NAME};
SQL

echo "[$(date -u +%FT%TZ)] pg_restore ${DUMP_FILE} -> ${DB_NAME}"
pg_restore \
  --host="${PGHOST}" --port="${PGPORT}" --username="${PGUSER}" \
  --dbname="${DB_NAME}" \
  --no-owner --no-privileges \
  --exit-on-error \
  --jobs=4 \
  "${DUMP_FILE}"

# Smoke check: count rows in critical tables
echo "[$(date -u +%FT%TZ)] Smoke verification:"
psql --host="${PGHOST}" --port="${PGPORT}" --username="${PGUSER}" --dbname="${DB_NAME}" -c \
  "SELECT 'users' AS table, COUNT(*) FROM users
   UNION ALL SELECT 'ci', COUNT(*) FROM ci
   UNION ALL SELECT 'audit_log', COUNT(*) FROM audit_log;"

echo "[$(date -u +%FT%TZ)] Restore OK to ${DB_NAME}"
