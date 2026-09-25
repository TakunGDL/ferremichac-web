#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_DIR="${1:-${FERREMICHAC_BACKUP_ROOT:-$HOME/ferremichac-backups}/latest}"
DB_CONTAINER="${FERREMICHAC_DB_CONTAINER:-supabase-db}"
DB_USER="${FERREMICHAC_DB_USER:-postgres}"
SOURCE_DB="${FERREMICHAC_DB_NAME:-postgres}"
TEST_DB="ferremichac_restore_test_$(date +%Y%m%d_%H%M%S)"

if [[ ! -f "$BACKUP_DIR/database.dump" ]]; then
  echo "Error: falta $BACKUP_DIR/database.dump." >&2
  exit 1
fi

cleanup() {
  docker exec "$DB_CONTAINER"     dropdb -U "$DB_USER" --if-exists --force "$TEST_DB"     >/dev/null 2>&1 || true
}

trap cleanup EXIT

source_count() {
  docker exec "$DB_CONTAINER"     psql -U "$DB_USER" -d "$SOURCE_DB" -Atc "$1"
}

restore_count() {
  docker exec "$DB_CONTAINER"     psql -U "$DB_USER" -d "$TEST_DB" -Atc "$1"
}

compare_count() {
  local label="$1"
  local sql="$2"
  local expected actual

  expected="$(source_count "$sql")"
  actual="$(restore_count "$sql")"

  if [[ "$expected" != "$actual" ]]; then
    echo "FALLO: $label — origen=$expected restaurado=$actual" >&2
    exit 2
  fi

  echo "✓ $label — $actual"
}

echo "Creando base temporal: $TEST_DB"
docker exec "$DB_CONTAINER" createdb -U "$DB_USER" "$TEST_DB"

echo "Restaurando database.dump..."
cat "$BACKUP_DIR/database.dump"   | docker exec -i "$DB_CONTAINER"       pg_restore         -U "$DB_USER"         -d "$TEST_DB"         --no-owner         --no-privileges         --exit-on-error

echo
echo "Comparando datos críticos..."

compare_count   "Productos"   "select count(*) from ferremichac.products;"

compare_count   "Productos publicados"   "select count(*) from ferremichac.products where published;"

compare_count   "Variantes"   "select count(*) from ferremichac.variants;"

compare_count   "Inventario"   "select count(*) from ferremichac.inventory;"

compare_count   "Imágenes activas"   "select count(*) from ferremichac.product_images where active;"

compare_count   "Pedidos"   "select count(*) from ferremichac.orders;"

compare_count   "Usuarios Auth"   "select count(*) from auth.users;"

compare_count   "Buckets Storage"   "select count(*) from storage.buckets;"

compare_count   "Objetos Storage"   "select count(*) from storage.objects;"

echo
echo "Restauración de prueba: OK"
echo "La base temporal se eliminará automáticamente."
