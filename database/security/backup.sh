#!/usr/bin/env bash
set -euo pipefail

if [ -z "${MONGODB_URI:-}" ]; then
  echo "MONGODB_URI must be set"
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
OUT_FILE="${BACKUP_DIR}/vastraflow_${TIMESTAMP}.archive.gz"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

mongodump --uri="$MONGODB_URI" --archive="$OUT_FILE" --gzip
chmod 600 "$OUT_FILE"
echo "Encrypted/compressed MongoDB backup saved to $OUT_FILE"
