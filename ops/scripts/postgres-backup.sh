#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO_ROOT/docker-compose.production.yml}"
COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-$REPO_ROOT/ops/env/compose.production.env}"

if [[ ! -f "$COMPOSE_ENV_FILE" ]]; then
  echo "Missing compose env file: $COMPOSE_ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$COMPOSE_ENV_FILE"
set +a

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"

BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups/postgres}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="$BACKUP_DIR/c2p-postgres-$TIMESTAMP.sql.gz"
TMP_BACKUP_FILE="$BACKUP_FILE.tmp"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

cleanup() {
  rm -f "$TMP_BACKUP_FILE"
}
trap cleanup EXIT

docker compose --env-file "$COMPOSE_ENV_FILE" -f "$COMPOSE_FILE" exec -T \
  -e PGPASSWORD="$POSTGRES_PASSWORD" \
  postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges \
  | gzip -9 > "$TMP_BACKUP_FILE"

if [[ ! -s "$TMP_BACKUP_FILE" ]]; then
  echo "Backup file is empty: $TMP_BACKUP_FILE" >&2
  exit 1
fi

mv "$TMP_BACKUP_FILE" "$BACKUP_FILE"

chmod 600 "$BACKUP_FILE"
(
  cd "$BACKUP_DIR"
  sha256sum "$(basename "$BACKUP_FILE")" > "$(basename "$BACKUP_FILE").sha256"
)
chmod 600 "$BACKUP_FILE.sha256"

find "$BACKUP_DIR" -type f -name '*.sql.gz' -mtime +"$BACKUP_RETENTION_DAYS" -delete
find "$BACKUP_DIR" -type f -name '*.sql.gz.sha256' -mtime +"$BACKUP_RETENTION_DAYS" -delete

echo "PostgreSQL backup created: $BACKUP_FILE"

# Copie hors serveur (bucket S3/R2 prive) si BACKUP_S3_BUCKET est defini dans le fichier compose.
# Les identifiants sont repris du fichier d'environnement du backend (UPLOAD_S3_*), sauf BACKUP_S3_* explicites.
if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  BACKEND_ENV_PATH="${BACKEND_ENV_FILE:-./ops/env/backend.production.env}"
  [[ "$BACKEND_ENV_PATH" = /* ]] || BACKEND_ENV_PATH="$REPO_ROOT/${BACKEND_ENV_PATH#./}"
  if ! command -v node > /dev/null; then
    echo "Offsite copy skipped: node is not installed on the host" >&2
    exit 3
  fi
  # Tous les fichiers presents sont proposes : ceux deja copies sont ignores, un jour manque est rattrape.
  if ! node --env-file="$BACKEND_ENV_PATH" "$SCRIPT_DIR/postgres-backup-offsite.mjs" \
    "$BACKUP_DIR"/*.sql.gz "$BACKUP_DIR"/*.sql.gz.sha256; then
    echo "Offsite copy FAILED for $BACKUP_FILE" >&2
    exit 3
  fi
fi
