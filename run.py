#!/usr/bin/env python3
"""Start Bunker from a path the Pterodactyl Python yolk can execute directly."""

from __future__ import annotations

import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
PACKAGES = Path("/home/container/.local/packages")


def _prepare_path() -> None:
    for entry in (PACKAGES, APP_DIR):
        text = str(entry)
        if entry.exists() and text not in sys.path:
            sys.path.insert(0, text)


def main() -> None:
    _prepare_path()
    from backend.__main__ import main as start

    start()


if __name__ == "__main__":
    main()
