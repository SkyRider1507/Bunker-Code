from __future__ import annotations

import hashlib
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from backend.config import THUMB_SIZE, Settings
from backend.fs import file_type


def thumb_cache_path(settings: Settings, source: Path) -> Path:
    stat = source.stat()
    key = f"{source.resolve()}|{stat.st_mtime_ns}|{stat.st_size}|{THUMB_SIZE}"
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    settings.thumbs_dir.mkdir(parents=True, exist_ok=True)
    return settings.thumbs_dir / f"{digest}.jpg"


def make_thumbnail(settings: Settings, source: Path) -> Path | None:
    if file_type(source) != "image" or source.suffix.lower() == ".svg":
        return None
    cache = thumb_cache_path(settings, source)
    if cache.exists():
        return cache
    try:
        with Image.open(source) as image:
            image = image.convert("RGB")
            image.thumbnail((THUMB_SIZE, THUMB_SIZE))
            cache.parent.mkdir(parents=True, exist_ok=True)
            image.save(cache, format="JPEG", quality=82)
        return cache
    except (UnidentifiedImageError, OSError):
        return None
