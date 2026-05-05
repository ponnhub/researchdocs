#!/usr/bin/env python3
from __future__ import annotations

import argparse
import subprocess
import sys
from datetime import datetime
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


def collect_changed_files(limit: int = 3) -> list[str]:
    status = run(["git", "status", "--porcelain"], check=True).stdout.strip().splitlines()
    files: list[str] = []
    for line in status:
        if len(line) < 4:
            continue
        files.append(line[3:].strip())
    return files[:limit]


def run_once() -> int:
    status = run(["git", "status", "--porcelain"], check=True).stdout.strip()
    if not status:
        print("No changes; skip auto savepoint.")
        return 0

    changed = collect_changed_files()
    summary = ", ".join(changed) if changed else "working tree changes"
    label = f"auto {datetime.now().strftime('%Y-%m-%d %H:%M')} - {summary}"

    proc = run([sys.executable, "savepoint.py", label], check=False)
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr)
        return proc.returncode

    print(proc.stdout.strip())
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Create automatic savepoint if changes exist.")
    parser.add_argument("--once", action="store_true", help="Run one cycle and exit.")
    args = parser.parse_args()

    rc = run_once()
    if rc != 0:
        raise SystemExit(rc)

    if not args.once:
        print("Tip: use launchd setup script for scheduling on macOS.")


if __name__ == "__main__":
    main()
