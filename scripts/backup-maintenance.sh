#!/usr/bin/env bash
set -Eeuo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_ROOT="${FERREMICHAC_BACKUP_ROOT:-$HOME/ferremichac-backups}"

cd "$REPO_DIR"

echo "=== FerreMichac backup maintenance ==="
date -u '+UTC %Y-%m-%d %H:%M:%S'

bash scripts/backup-selfhosted.sh
bash scripts/verify-backup.sh
bash scripts/sync-backup-offsite.sh

python3 scripts/prune-backups.py   --root "$BACKUP_ROOT"   --daily "${FERREMICHAC_KEEP_DAILY:-7}"   --weekly "${FERREMICHAC_KEEP_WEEKLY:-4}"   --monthly "${FERREMICHAC_KEEP_MONTHLY:-3}"

echo
echo "Backup maintenance: OK"
