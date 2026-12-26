from __future__ import annotations

import argparse
import os
from dataclasses import dataclass
from pathlib import Path


HIDDEN_NAMES = frozenset({".app", ".data", ".git", ".local", "__pycache__"})
TEXT_EDIT_LIMIT = 10 * 1024 * 1024
SEARCH_LIMIT = 200
THUMB_SIZE = 256
SESSION_COOKIE = "mfb_session"


@dataclass
class Settings:
    file_root: Path
    data_dir: Path
    host: str
    port: int
    admin_password: str | None
    session_hours: int
    max_upload_bytes: int
    frontend_dist: Path

    @property
    def db_path(self) -> Path:
        return self.data_dir / "filebrowser.db"

    @property
    def thumbs_dir(self) -> Path:
        return self.data_dir / "thumbs"


def _default_root() -> Path:
    env = os.environ.get("FILE_ROOT")
    if env:
        return Path(env)
    return Path.cwd() / "sample-files"


def _default_data() -> Path:
    env = os.environ.get("DATA_DIR")
    if env:
        return Path(env)
    return Path.cwd() / ".data"


def load_settings(argv: list[str] | None = None) -> Settings:
    parser = argparse.ArgumentParser(description="Material File Browser")
    parser.add_argument("--root", default=None, help="Directory to serve")
    parser.add_argument("--data", default=None, help="Database and cache directory")
    parser.add_argument("--host", default=os.environ.get("HOST", "0.0.0.0"))
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("PORT") or os.environ.get("SERVER_PORT") or "8741"),
    )
    parser.add_argument("--admin-password", default=os.environ.get("ADMIN_PASSWORD"))
    args = parser.parse_args(argv)

    repo_root = Path(__file__).resolve().parent.parent
    file_root = Path(args.root).expanduser() if args.root else _default_root()
    data_dir = Path(args.data).expanduser() if args.data else _default_data()

    return Settings(
        file_root=file_root.resolve(),
        data_dir=data_dir.resolve(),
        host=args.host,
        port=args.port,
        admin_password=args.admin_password or None,
        session_hours=int(os.environ.get("SESSION_HOURS", "12")),
        max_upload_bytes=int(os.environ.get("MAX_UPLOAD_BYTES", str(512 * 1024 * 1024))),
        frontend_dist=repo_root / "frontend" / "dist",
    )
