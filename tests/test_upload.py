from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.config import Settings


def test_multipart_upload(tmp_path: Path) -> None:
    root = tmp_path / "files"
    data = tmp_path / "data"
    dist = tmp_path / "dist"
    root.mkdir()
    dist.mkdir()
    (dist / "index.html").write_text("<html></html>", encoding="utf-8")
    settings = Settings(
        file_root=root,
        data_dir=data,
        host="127.0.0.1",
        port=8741,
        admin_password="test-password-1",
        session_hours=12,
        max_upload_bytes=1024 * 1024,
        frontend_dist=dist,
    )
    with TestClient(create_app(settings)) as client:
        login = client.post("/api/login", json={"username": "admin", "password": "test-password-1"})
        assert login.status_code == 200
        uploaded = client.post(
            "/api/resources",
            files={"files": ("hello.txt", b"abc", "text/plain")},
        )
        assert uploaded.status_code == 200
        assert uploaded.json()["items"][0]["name"] == "hello.txt"
        listing = client.get("/api/resources")
        names = [item["name"] for item in listing.json()["items"]]
        assert "hello.txt" in names
