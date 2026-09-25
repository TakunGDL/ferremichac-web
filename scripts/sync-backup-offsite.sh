#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_ROOT="${FERREMICHAC_BACKUP_ROOT:-$HOME/ferremichac-backups}"
BACKUP_DIR="${1:-$BACKUP_ROOT/latest}"
OFFSITE_REMOTE="${FERREMICHAC_OFFSITE_REMOTE:-}"

if [[ -z "$OFFSITE_REMOTE" ]]; then
  echo "Copia externa omitida: FERREMICHAC_OFFSITE_REMOTE no está configurado."
  exit 0
fi

if ! command -v rclone >/dev/null 2>&1; then
  echo "Error: rclone no está instalado." >&2
  exit 1
fi

BACKUP_DIR="$(readlink -f "$BACKUP_DIR")"

if [[ ! -d "$BACKUP_DIR" ]]; then
  echo "Error: no existe $BACKUP_DIR." >&2
  exit 1
fi

STAMP="$(basename "$BACKUP_DIR")"

if [[ ! "$STAMP" =~ ^[0-9]{8}T[0-9]{6}Z$ ]]; then
  echo "Error: $BACKUP_DIR no parece un backup timestamped válido." >&2
  exit 1
fi

echo "Copiando backup $STAMP a $OFFSITE_REMOTE/$STAMP ..."

rclone copy   "$BACKUP_DIR"   "$OFFSITE_REMOTE/$STAMP"   --checksum   --create-empty-src-dirs   --stats-one-line   --stats 30s

echo "Verificando copia externa..."

LOCAL_LIST="$(mktemp)"
REMOTE_LIST="$(mktemp)"
trap 'rm -f "$LOCAL_LIST" "$REMOTE_LIST"' EXIT

(
  cd "$BACKUP_DIR"
  find . -type f -print0 | sort -z | xargs -0 sha256sum
) > "$LOCAL_LIST"

rclone hashsum SHA-256 "$OFFSITE_REMOTE/$STAMP"   | sed 's#  #  ./#'   | sort   > "$REMOTE_LIST"

sort "$LOCAL_LIST" -o "$LOCAL_LIST"

if ! diff -u "$LOCAL_LIST" "$REMOTE_LIST"; then
  echo "Error: la copia externa no coincide con el backup local." >&2
  exit 2
fi

echo "Copia externa verificada: OK"
