from __future__ import annotations

import mimetypes
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from backend.config import HIDDEN_NAMES, TEXT_EDIT_LIMIT, Settings
from backend.models import User

TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".markdown",
    ".json",
    ".yml",
    ".yaml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".xml",
    ".csv",
    ".log",
    ".py",
    ".js",
    ".ts",
    ".tsx",
    ".jsx",
    ".css",
    ".html",
    ".htm",
    ".sh",
    ".bash",
    ".env",
    ".sql",
    ".rs",
    ".go",
    ".java",
    ".c",
    ".h",
    ".cpp",
    ".hpp",
    ".rb",
    ".php",
    ".vue",
    ".svelte",
}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".ico"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".ogg", ".mov", ".mkv"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac", ".aac", ".m4a", ".oga"}
PDF_EXTENSIONS = {".pdf"}


def normalize_rel(path: str | None) -> str:
    raw = (path or "").replace("\\", "/").strip()
    parts: list[str] = []
    for part in raw.split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            raise HTTPException(status_code=400, detail="Invalid path")
        parts.append(part)
    return "/".join(parts)


def is_hidden_name(name: str) -> bool:
    return name in HIDDEN_NAMES


def contains_hidden(rel: str) -> bool:
    return any(is_hidden_name(part) for part in rel.split("/") if part)


def user_scope_root(settings: Settings, user: User) -> Path:
    root = settings.file_root.resolve()
    scope = normalize_rel(user.scope)
    scoped = (root / scope).resolve() if scope else root
    if not scoped.is_relative_to(root):
        raise HTTPException(status_code=403, detail="Invalid user scope")
    return scoped


def resolve_in_scope(
    settings: Settings,
    user: User,
    rel_path: str | None,
    *,
    must_exist: bool = False,
    allow_missing_parent: bool = False,
) -> tuple[Path, str]:
    rel = normalize_rel(rel_path)
    if contains_hidden(rel):
        raise HTTPException(status_code=404, detail="Not found")

    scope_root = user_scope_root(settings, user)
    target = (scope_root / rel).resolve() if rel else scope_root

    if not target.is_relative_to(scope_root):
        raise HTTPException(status_code=403, detail="Path is outside your scope")

    # Block access if the resolved path landed inside a hidden directory.
    try:
        relative_to_file_root = target.relative_to(settings.file_root.resolve())
        if contains_hidden(relative_to_file_root.as_posix()):
            raise HTTPException(status_code=404, detail="Not found")
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Path is outside the file root") from exc

    if must_exist and not target.exists():
        raise HTTPException(status_code=404, detail="Not found")

    if not allow_missing_parent and not target.exists():
        parent = target.parent
        if not parent.exists():
            raise HTTPException(status_code=404, detail="Parent folder not found")

    return target, rel


def file_type(path: Path) -> str:
    if path.is_dir():
        return "dir"
    ext = path.suffix.lower()
    if ext in IMAGE_EXTENSIONS:
        return "image"
    if ext in VIDEO_EXTENSIONS:
        return "video"
    if ext in AUDIO_EXTENSIONS:
        return "audio"
    if ext in PDF_EXTENSIONS:
        return "pdf"
    if ext in TEXT_EXTENSIONS:
        return "text"
    mime, _ = mimetypes.guess_type(path.name)
    if mime:
        if mime.startswith("text/"):
            return "text"
        if mime.startswith("image/"):
            return "image"
        if mime.startswith("video/"):
            return "video"
        if mime.startswith("audio/"):
            return "audio"
        if mime == "application/pdf":
            return "pdf"
        if mime in {"application/json", "application/xml", "application/javascript"}:
            return "text"
    return "blob"


def iso_mtime(path: Path) -> str:
    stamp = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
    return stamp.replace(microsecond=0).isoformat()


def item_dict(path: Path, rel: str) -> dict:
    stat = path.stat()
    kind = file_type(path)
    return {
        "name": path.name if rel else path.name,
        "path": f"/{rel}" if rel else "/",
        "isDir": path.is_dir(),
        "size": 0 if path.is_dir() else stat.st_size,
        "modified": iso_mtime(path),
        "type": kind,
        "extension": path.suffix.lower(),
    }


def list_dir(path: Path, rel: str) -> list[dict]:
    items: list[dict] = []
    try:
        entries = list(path.iterdir())
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail="Permission denied") from exc

    for entry in entries:
        if is_hidden_name(entry.name):
            continue
        child_rel = f"{rel}/{entry.name}" if rel else entry.name
        try:
            items.append(item_dict(entry, child_rel))
        except OSError:
            continue

    items.sort(key=lambda item: (not item["isDir"], item["name"].lower()))
    return items


def read_text_if_allowed(path: Path) -> str | None:
    if file_type(path) != "text":
        return None
    if path.stat().st_size > TEXT_EDIT_LIMIT:
        return None
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return path.read_text(encoding="utf-8", errors="replace")


def safe_filename(name: str) -> str:
    cleaned = os.path.basename(name.replace("\\", "/")).strip()
    if not cleaned or cleaned in {".", ".."} or is_hidden_name(cleaned):
        raise HTTPException(status_code=400, detail="Invalid file name")
    if "/" in cleaned or "\\" in cleaned:
        raise HTTPException(status_code=400, detail="Invalid file name")
    return cleaned


def copy_path(src: Path, dest: Path) -> None:
    if dest.exists():
        raise HTTPException(status_code=409, detail="Destination already exists")
    dest.parent.mkdir(parents=True, exist_ok=True)
    if src.is_dir():
        shutil.copytree(src, dest)
    else:
        shutil.copy2(src, dest)


def move_path(src: Path, dest: Path) -> None:
    if dest.exists():
        raise HTTPException(status_code=409, detail="Destination already exists")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(src), str(dest))


def delete_path(path: Path) -> None:
    if path.is_dir():
        shutil.rmtree(path)
    else:
        path.unlink()


def scope_usage(scope_root: Path) -> dict:
    files = 0
    folders = 0
    size = 0
    for dirpath, dirnames, filenames in os.walk(scope_root):
        dirnames[:] = [name for name in dirnames if not is_hidden_name(name)]
        folders += len(dirnames)
        for name in filenames:
            if is_hidden_name(name):
                continue
            full = Path(dirpath) / name
            try:
                size += full.stat().st_size
            except OSError:
                continue
            files += 1
    return {"files": files, "folders": folders, "bytes": size}


def file_checksum(path: Path) -> str:
    import hashlib

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while True:
            chunk = handle.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def search_files(scope_root: Path, query: str, limit: int) -> list[dict]:
    needle = query.strip().lower()
    if not needle:
        return []
    results: list[dict] = []
    for dirpath, dirnames, filenames in os.walk(scope_root):
        dirnames[:] = [name for name in dirnames if not is_hidden_name(name)]
        current = Path(dirpath)
        for name in dirnames + filenames:
            if needle not in name.lower():
                continue
            full = current / name
            try:
                rel = full.relative_to(scope_root).as_posix()
            except ValueError:
                continue
            if contains_hidden(rel):
                continue
            try:
                results.append(item_dict(full, rel))
            except OSError:
                continue
            if len(results) >= limit:
                return results
    return results
