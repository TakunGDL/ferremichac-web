#!/usr/bin/env bash
set -Eeuo pipefail

umask 077

SUPABASE_PROJECT_DIR="${SUPABASE_PROJECT_DIR:-$HOME/TakunCode-LAB/supabase/supabase-project}"
DB_CONTAINER="${FERREMICHAC_DB_CONTAINER:-supabase-db}"
DB_NAME="${FERREMICHAC_DB_NAME:-postgres}"
DB_USER="${FERREMICHAC_DB_USER:-postgres}"
STORAGE_DIR="${FERREMICHAC_STORAGE_DIR:-$SUPABASE_PROJECT_DIR/volumes/storage}"
BACKUP_ROOT="${FERREMICHAC_BACKUP_ROOT:-$HOME/ferremichac-backups}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker no está disponible." >&2
  exit 1
fi

if ! docker inspect "$DB_CONTAINER" >/dev/null 2>&1; then
  echo "Error: no existe el contenedor $DB_CONTAINER." >&2
  exit 1
fi

if [[ ! -d "$STORAGE_DIR" ]]; then
  echo "Error: no existe Storage en $STORAGE_DIR." >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="$BACKUP_ROOT/$STAMP"

mkdir -p "$DEST/config"

echo "Creando backup: $DEST"

echo "1/5 PostgreSQL..."

PG_DUMP_ARGS=(
  -U "$DB_USER"
  -d "$DB_NAME"
  -Fc
  -Z 6
  --no-owner
  --no-privileges
  --exclude-schema=vault
  --exclude-extension=supabase_vault
)

docker exec "$DB_CONTAINER" \
  pg_dump "${PG_DUMP_ARGS[@]}" \
  > "$DEST/database.dump"

test -s "$DEST/database.dump"

echo "2/5 Storage..."
tar   --numeric-owner   -C "$STORAGE_DIR"   -czf "$DEST/storage.tar.gz"   .

test -s "$DEST/storage.tar.gz"

echo "3/5 Configuración no secreta..."
if [[ -f "$SUPABASE_PROJECT_DIR/docker-compose.yml" ]]; then
  cp "$SUPABASE_PROJECT_DIR/docker-compose.yml" "$DEST/config/"
fi

if [[ -f "$SUPABASE_PROJECT_DIR/lab01-nginx.conf" ]]; then
  cp "$SUPABASE_PROJECT_DIR/lab01-nginx.conf" "$DEST/config/"
fi

cat > "$DEST/config/SECRETS-NOT-INCLUDED.txt" <<'EOF'
Este backup NO contiene .env, contraseñas, JWT_SECRET, SERVICE_ROLE_KEY,
claves publishable/anon, credenciales SMTP ni credenciales S3.

El esquema interno vault también se excluye deliberadamente del dump.

Esos secretos deben mantenerse en un gestor de contraseñas o bóveda separada.
EOF

echo "4/5 Manifest..."

query_count() {
  docker exec "$DB_CONTAINER"     psql -U "$DB_USER" -d "$DB_NAME" -Atc "$1"
}

PRODUCTS="$(query_count "select count(*) from ferremichac.products;")"
PUBLISHED="$(query_count "select count(*) from ferremichac.products where published;")"
IMAGES="$(query_count "select count(*) from ferremichac.product_images where active;")"
OWNED_IMAGES="$(query_count "select count(*) from ferremichac.product_images where active and storage_bucket is not null and storage_path is not null;")"
ORDERS="$(query_count "select count(*) from ferremichac.orders;")"
AUTH_USERS="$(query_count "select count(*) from auth.users;")"
STORAGE_BUCKETS="$(query_count "select count(*) from storage.buckets;")"
STORAGE_OBJECTS="$(query_count "select count(*) from storage.objects;")"
STORAGE_FILES="$(find "$STORAGE_DIR" -type f | wc -l | tr -d ' ')"

{
  echo "created_utc=$STAMP"
  echo "db_container=$DB_CONTAINER"
  echo "db_name=$DB_NAME"
  echo "products=$PRODUCTS"
  echo "published_products=$PUBLISHED"
  echo "active_product_images=$IMAGES"
  echo "owned_product_images=$OWNED_IMAGES"
  echo "orders=$ORDERS"
  echo "auth_users=$AUTH_USERS"
  echo "storage_buckets=$STORAGE_BUCKETS"
  echo "storage_objects=$STORAGE_OBJECTS"
  echo "storage_files=$STORAGE_FILES"
  echo "database_dump_bytes=$(stat -c %s "$DEST/database.dump")"
  echo "storage_archive_bytes=$(stat -c %s "$DEST/storage.tar.gz")"
} > "$DEST/manifest.txt"

if git -C "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" rev-parse HEAD >/dev/null 2>&1; then
  echo "ferremichac_git_commit=$(git -C "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" rev-parse HEAD)"     >> "$DEST/manifest.txt"
fi

docker inspect "$DB_CONTAINER"   --format 'db_image={{.Config.Image}}'   >> "$DEST/manifest.txt"

echo "5/5 Checksums..."
(
  cd "$DEST"
  sha256sum database.dump storage.tar.gz manifest.txt config/* > SHA256SUMS
)

ln -sfn "$DEST" "$BACKUP_ROOT/latest"

echo
echo "Backup completado."
echo "Ruta: $DEST"
echo
cat "$DEST/manifest.txt"
