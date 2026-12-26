#!/usr/bin/env python3
"""Start Bunker from a path the Pterodactyl Python yolk can execute directly."""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
CONTAINER = Path("/home/container")
PACKAGES = CONTAINER / ".local" / "packages"
PACKAGE_PREFIXES = (
    "annotated_types",
    "anyio",
    "bcrypt",
    "click",
    "fastapi",
    "h11",
    "idna",
    "multipart",
    "PIL",
    "pydantic",
    "pydantic_core",
    "python_multipart",
    "sniffio",
    "starlette",
    "typing_extensions",
    "uvicorn",
    "watchfiles",
    "websockets",
)


def _in_pterodactyl() -> bool:
    return CONTAINER.is_dir() and APP_DIR == CONTAINER / ".app"


def _prepare_path() -> None:
    for entry in (PACKAGES, APP_DIR):
        text = str(entry)
        if entry.exists() and text not in sys.path:
            sys.path.insert(0, text)


def _drop_package_modules() -> None:
    for name in list(sys.modules):
        if name in PACKAGE_PREFIXES or name.startswith(tuple(prefix + "." for prefix in PACKAGE_PREFIXES)):
            del sys.modules[name]


def _packages_usable() -> bool:
    try:
        import bcrypt  # noqa: F401
        import fastapi  # noqa: F401
        import pydantic_core._pydantic_core as core
        from PIL import Image  # noqa: F401
    except Exception:
        return False
    return hasattr(core, "ArgsKwargs")


def _install_packages() -> None:
    print("Installing Python packages for this container", flush=True)
    if PACKAGES.exists():
        shutil.rmtree(PACKAGES)
    PACKAGES.mkdir(parents=True, exist_ok=True)
    subprocess.check_call(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "--target",
            str(PACKAGES),
            "-r",
            str(APP_DIR / "requirements.txt"),
        ]
    )


def _ensure_packages() -> None:
    if not _in_pterodactyl():
        return
    _prepare_path()
    if PACKAGES.is_dir() and _packages_usable():
        return
    _drop_package_modules()
    _install_packages()
    _drop_package_modules()
    _prepare_path()
    if not _packages_usable():
        raise SystemExit("Python packages could not be loaded in this container.")


def main() -> None:
    _ensure_packages()
    _prepare_path()
    from backend.__main__ import main as start

    start()


if __name__ == "__main__":
    main()
