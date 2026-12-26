from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.config import Settings


def make_settings(tmp_path: Path) -> Settings:
    root = tmp_path / "files"
    data = tmp_path / "data"
    root.mkdir()
    (root / "hello.txt").write_text("hello", encoding="utf-8")
    (root / ".data").mkdir()
    (root / ".data" / "secret.txt").write_text("nope", encoding="utf-8")
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html></html>", encoding="utf-8")
    return Settings(
        file_root=root,
        data_dir=data,
        host="127.0.0.1",
        port=8741,
        admin_password="test-password-1",
        session_hours=12,
        max_upload_bytes=1024 * 1024,
        frontend_dist=dist,
    )


def login(client: TestClient) -> None:
    response = client.post("/api/login", json={"username": "admin", "password": "test-password-1"})
    assert response.status_code == 200


def test_path_escape_and_hidden_dirs(tmp_path: Path) -> None:
    settings = make_settings(tmp_path)
    with TestClient(create_app(settings)) as client:
        login(client)
        escaped = client.get("/api/resources/../hello.txt")
        assert escaped.status_code in {400, 403, 404}
        hidden = client.get("/api/resources/.data/secret.txt")
        assert hidden.status_code == 404
        listing = client.get("/api/resources")
        assert listing.status_code == 200
        names = [item["name"] for item in listing.json()["items"]]
        assert "hello.txt" in names
        assert ".data" not in names


def test_login_required(tmp_path: Path) -> None:
    settings = make_settings(tmp_path)
    with TestClient(create_app(settings)) as client:
        response = client.get("/api/resources")
        assert response.status_code == 401
