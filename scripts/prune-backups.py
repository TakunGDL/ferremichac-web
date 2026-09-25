#!/usr/bin/env python3
from __future__ import annotations

import argparse
import re
import shutil
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path

STAMP_RE = re.compile(r"^\d{8}T\d{6}Z$")


def parse_stamp(name: str) -> datetime | None:
    if not STAMP_RE.fullmatch(name):
        return None
    try:
        return datetime.strptime(name, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def choose_latest_per_key(items, key_fn, limit):
    selected = OrderedDict()
    for path, dt in sorted(items, key=lambda x: x[1], reverse=True):
        key = key_fn(dt)
        if key not in selected:
            selected[key] = path
        if len(selected) >= limit:
            break
    return set(selected.values())


def main() -> int:
    parser = argparse.ArgumentParser(
        description="FerreMichac backup retention: 7 daily, 4 weekly, 3 monthly."
    )
    parser.add_argument(
        "--root",
        default=str(Path.home() / "ferremichac-backups"),
        help="Backup root directory.",
    )
    parser.add_argument("--daily", type=int, default=7)
    parser.add_argument("--weekly", type=int, default=4)
    parser.add_argument("--monthly", type=int, default=3)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Show what would be deleted without deleting anything.",
    )
    args = parser.parse_args()

    root = Path(args.root).expanduser().resolve()
    if not root.is_dir():
        raise SystemExit(f"Backup root does not exist: {root}")

    backups = []
    for child in root.iterdir():
        if not child.is_dir() or child.is_symlink():
            continue
        dt = parse_stamp(child.name)
        if dt is not None:
            backups.append((child, dt))

    if not backups:
        print("No timestamped backups found.")
        return 0

    keep = set()

    keep |= choose_latest_per_key(
        backups,
        lambda dt: dt.strftime("%Y-%m-%d"),
        max(args.daily, 0),
    )

    keep |= choose_latest_per_key(
        backups,
        lambda dt: f"{dt.isocalendar().year}-W{dt.isocalendar().week:02d}",
        max(args.weekly, 0),
    )

    keep |= choose_latest_per_key(
        backups,
        lambda dt: dt.strftime("%Y-%m"),
        max(args.monthly, 0),
    )

    latest = max(backups, key=lambda x: x[1])[0]
    keep.add(latest)

    deleted = []
    for path, _ in sorted(backups, key=lambda x: x[1]):
        if path in keep:
            continue

        deleted.append(path)
        if args.dry_run:
            print(f"DRY-RUN delete: {path}")
        else:
            shutil.rmtree(path)
            print(f"Deleted: {path}")

    print()
    print(f"Backups found: {len(backups)}")
    print(f"Backups kept: {len(keep)}")
    print(f"Backups deleted: {len(deleted)}")
    print(f"Latest kept: {latest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
