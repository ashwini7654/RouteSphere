#!/usr/bin/env bash
set -euo pipefail

# RouteSphere PostgreSQL Restore Script (Linux / macOS)
BACKUP_FILE="${1:?Usage: restore-db.sh <path-to-sql-backup>}"
DATABASE_URL="${DATABASE_URL:?DATABASE_URL environment variable is required}"
DRY_RUN="${DRY_RUN:-false}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "[restore-db] Error: backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [ "$DRY_RUN" = "true" ]; then
  echo "[restore-db] DRY_RUN=true — validated backup file: $BACKUP_FILE"
  exit 0
fi

echo "[restore-db] Restoring ${BACKUP_FILE} into target database..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$BACKUP_FILE"
echo "[restore-db] Restore completed successfully."
