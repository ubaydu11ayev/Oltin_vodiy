#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-db_backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
gunzip -c "$BACKUP_FILE" | docker exec -i clinic_postgres psql -U "${POSTGRES_USER:-clinic_user}" -d "${POSTGRES_DB:-oltin_vodiy_clinic}"
echo "Database restored from $BACKUP_FILE"

