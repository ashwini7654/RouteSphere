#!/usr/bin/env bash
set -euo pipefail

# RouteSphere PostgreSQL Backup Script (Linux / macOS)
BACKUP_DIR="${BACKUP_DIR:-./infra/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
DATABASE_URL="${DATABASE_URL:?DATABASE_URL environment variable is required}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/routesphere_${TIMESTAMP}.sql"

echo "[backup-db] Starting pg_dump to ${BACKUP_FILE}..."
pg_dump "$DATABASE_URL" --no-owner --no-acl -f "$BACKUP_FILE"

echo "[backup-db] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "routesphere_*.sql" -type f -mtime "+${RETENTION_DAYS}" -delete

echo "[backup-db] Completed: ${BACKUP_FILE}"
