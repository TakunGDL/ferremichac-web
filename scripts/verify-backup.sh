#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_DIR="${1:-${FERREMICHAC_BACKUP_ROOT:-$HOME/ferremichac-backups}/latest}"

if [[ ! -d "$BACKUP_DIR" ]]; then
  echo "Error: no existe $BACKUP_DIR." >&2
  exit 1
fi

for file in database.dump storage.tar.gz manifest.txt SHA256SUMS; do
  if [[ ! -f "$BACKUP_DIR/$file" ]]; then
    echo "Error: falta $file." >&2
    exit 1
  fi
done

echo "Verificando checksums..."
(
  cd "$BACKUP_DIR"
  sha256sum -c SHA256SUMS
)

echo
echo "Verificando archivo de PostgreSQL..."

DUMP_LIST="$(
  docker run --rm -i postgres:17-alpine \
    pg_restore --list \
    < "$BACKUP_DIR/database.dump"
)"

if grep -Eq '(^|[[:space:]])vault([[:space:].]|$)' <<< "$DUMP_LIST"; then
  echo "Error: el dump contiene objetos del esquema vault." >&2
  exit 2
fi

if grep -Fq 'supabase_vault' <<< "$DUMP_LIST"; then
  echo "Error: el dump contiene la extensión supabase_vault." >&2
  exit 2
fi

echo "PostgreSQL dump: OK (vault y supabase_vault excluidos)"

echo
echo "Verificando archivo de Storage..."
tar -tzf "$BACKUP_DIR/storage.tar.gz" >/dev/null

ARCHIVE_FILES="$(
  tar -tzf "$BACKUP_DIR/storage.tar.gz"     | grep -v '/$'     | wc -l     | tr -d ' '
)"

echo "Storage archive: OK ($ARCHIVE_FILES entradas de archivo)"
echo
echo "Backup verificable: OK"
