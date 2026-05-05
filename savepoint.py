#!/usr/bin/env python3
from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(ROOT),
        text=True,
        capture_output=True,
        check=check,
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create backup + git commit savepoint with label."
    )
    parser.add_argument("label", help="What you changed in this savepoint.")
    args = parser.parse_args()

    # 1) Local backup snapshot with label
    backup = run(["python3", "backup_local.py", "--label", args.label])
    print(backup.stdout.strip())

    # 2) Git commit with same label
    run(["git", "add", "-A"])
    status = run(["git", "status", "--porcelain"])
    if not status.stdout.strip():
        print("No changes to commit.")
        return

    message = f"savepoint: {args.label}"
    run(["git", "commit", "-m", message])
    print(f"Committed: {message}")


if __name__ == "__main__":
    main()
