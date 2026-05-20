#!/usr/bin/env bash
#
# Agent-X — Backup Postgres (full + WAL-friendly). Mặc định pg_dump custom format.
#
# Usage:
#   ./pg-backup.sh                              # full backup mặc định
#   BACKUP_DIR=/var/backups/agentx ./pg-backup.sh
#
# Env:
#   PGHOST (localhost), PGPORT (5432), PGUSER (postgres), PGPASSWORD (required for non-interactive)
#   DB_NAME (agentx)
#   BACKUP_DIR (./backups)
#   RETENTION_DAYS (14)
#
set -euo pipefail

PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
DB_NAME="${DB_NAME:-agentx}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

TS=$(date -u +"%Y%m%dT%H%M%SZ")
mkdir -p "${BACKUP_DIR}"

OUT="${BACKUP_DIR}/${DB_NAME}_${TS}.dump"
LOG="${BACKUP_DIR}/${DB_NAME}_${TS}.log"

echo "[$(date -u +%FT%TZ)] Starting pg_dump db=${DB_NAME} host=${PGHOST}:${PGPORT} -> ${OUT}" | tee -a "${LOG}"

pg_dump \
  --host="${PGHOST}" --port="${PGPORT}" --username="${PGUSER}" \
  --format=custom --compress=6 --no-owner --no-privileges \
  --file="${OUT}" \
  "${DB_NAME}" 2>>"${LOG}"

# Checksum để verify restore
sha256sum "${OUT}" > "${OUT}.sha256"

# Rotate cũ hơn RETENTION_DAYS
find "${BACKUP_DIR}" -name "${DB_NAME}_*.dump" -mtime "+${RETENTION_DAYS}" -delete
find "${BACKUP_DIR}" -name "${DB_NAME}_*.dump.sha256" -mtime "+${RETENTION_DAYS}" -delete
find "${BACKUP_DIR}" -name "${DB_NAME}_*.log" -mtime "+${RETENTION_DAYS}" -delete

SIZE=$(du -h "${OUT}" | cut -f1)
echo "[$(date -u +%FT%TZ)] Backup OK size=${SIZE} retention=${RETENTION_DAYS}d" | tee -a "${LOG}"
