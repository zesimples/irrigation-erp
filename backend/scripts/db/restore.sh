#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <backup-file.dump>" >&2
  exit 1
fi

BACKUP_FILE="$1"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

if [[ -f "$CHECKSUM_FILE" ]]; then
  echo "Verifying checksum..."
  sha256sum --check "$CHECKSUM_FILE"
else
  echo "WARNING: Checksum file not found ($CHECKSUM_FILE). Continuing without checksum validation." >&2
fi

echo "Restoring backup into target DATABASE_URL..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --dbname="$DATABASE_URL" \
  "$BACKUP_FILE"

echo "Restore completed successfully."
