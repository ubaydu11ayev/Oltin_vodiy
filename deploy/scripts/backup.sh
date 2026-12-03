#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/oltin_vodiy_clinic}"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
mkdir -p "$BACKUP_DIR"

echo "[$(date)] Starting PostgreSQL backup..."
docker exec clinic_postgres pg_dump -U "${POSTGRES_USER:-clinic_user}" "${POSTGRES_DB:-oltin_vodiy_clinic}" | gzip > "$BACKUP_DIR/db_$TIMESTAMP.sql.gz"

# Retain last 30 days
find "$BACKUP_DIR" -name "db_*.sql.gz" -mtime +30 -delete
echo "[$(date)] Backup completed: $BACKUP_DIR/db_$TIMESTAMP.sql.gz"

