#!/usr/bin/env python3
from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


LABEL = "com.researchdocs.autosavepoint"
ROOT = Path(__file__).resolve().parent
PYTHON = ROOT / ".venv" / "bin" / "python"
SCRIPT = ROOT / "auto_savepoint.py"
PLIST_PATH = Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, text=True, capture_output=True, check=check)


def plist_content(interval_seconds: int) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{PYTHON}</string>
    <string>{SCRIPT}</string>
    <string>--once</string>
  </array>
  <key>WorkingDirectory</key>
  <string>{ROOT}</string>
  <key>StartInterval</key>
  <integer>{interval_seconds}</integer>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>{ROOT / "auto_savepoint.log"}</string>
  <key>StandardErrorPath</key>
  <string>{ROOT / "auto_savepoint.err.log"}</string>
</dict>
</plist>
"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Install auto savepoint LaunchAgent on macOS.")
    parser.add_argument(
        "--interval",
        type=int,
        default=600,
        help="Run interval in seconds (default: 600 = 10 min).",
    )
    args = parser.parse_args()

    if not PYTHON.exists():
        raise SystemExit(f"Python not found: {PYTHON}")
    if not SCRIPT.exists():
        raise SystemExit(f"Script not found: {SCRIPT}")

    PLIST_PATH.parent.mkdir(parents=True, exist_ok=True)
    PLIST_PATH.write_text(plist_content(args.interval), encoding="utf-8")

    # Reload agent safely
    run(["launchctl", "unload", str(PLIST_PATH)], check=False)
    run(["launchctl", "load", str(PLIST_PATH)], check=True)

    print(f"Installed: {PLIST_PATH}")
    print(f"Interval: {args.interval}s")
    print(f"Logs: {ROOT / 'auto_savepoint.log'}")


if __name__ == "__main__":
    main()
