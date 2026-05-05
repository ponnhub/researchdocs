#!/usr/bin/env python3
from __future__ import annotations

from datetime import datetime
from pathlib import Path
import json
import re
import shutil
import argparse


ROOT = Path(__file__).resolve().parent
BACKUP_DIR = ROOT / "backups"
TARGET_EXTS = {".docx", ".pdf", ".txt"}


def should_backup(path: Path) -> bool:
    if not path.is_file():
        return False
    if path.name.startswith("~$"):
        return False
    if path.suffix.lower() not in TARGET_EXTS:
        return False
    return True


def slugify(text: str) -> str:
    text = text.strip().lower()
    text = re.sub(r"\s+", "-", text)
    text = re.sub(r"[^a-z0-9ก-๙_-]", "", text)
    return text[:64].strip("-_")


def main() -> None:
    parser = argparse.ArgumentParser(description="Create local backup snapshot.")
    parser.add_argument("--label", default="", help="Optional label for backup folder.")
    args = parser.parse_args()

    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    label = slugify(args.label)
    folder_name = f"{timestamp}__{label}" if label else timestamp
    snapshot_dir = BACKUP_DIR / folder_name
    snapshot_dir.mkdir(parents=True, exist_ok=False)

    copied: list[str] = []
    for path in sorted(ROOT.iterdir()):
        if should_backup(path):
            shutil.copy2(path, snapshot_dir / path.name)
            copied.append(path.name)

    manifest = {
        "timestamp": timestamp,
        "label": args.label,
        "source": str(ROOT),
        "files": copied,
    }
    (snapshot_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"Backup created: {snapshot_dir}")
    print(f"Files: {len(copied)}")


if __name__ == "__main__":
    main()
