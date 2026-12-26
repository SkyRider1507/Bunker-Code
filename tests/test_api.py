from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.config import Settings


def _client(tmp_path: Path) -> TestClient:
    root = tmp_path / "files"
    data = tmp_path / "data"
    dist = tmp_path / "dist"
    root.mkdir()
    (root / "notes.txt").write_text("hello bunker", encoding="utf-8")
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
    return TestClient(create_app(settings))


def test_token_usage_checksum_and_roles(tmp_path: Path) -> None:
    with _client(tmp_path) as client:
        login = client.post("/api/login", json={"username": "admin", "password": "test-password-1"})
        assert login.status_code == 200
        assert login.json()["role"] == "admin"

        created = client.post(
            "/api/users",
            json={"username": "sam", "password": "viewer-pass", "role": "viewer", "folder": ""},
        )
        assert created.status_code == 200
        assert created.json()["role"] == "viewer"
        assert created.json()["perm"]["create"] is False

        usage = client.get("/api/usage")
        assert usage.status_code == 200
        assert usage.json()["files"] >= 1

        checksum = client.get("/api/checksum/notes.txt")
        assert checksum.status_code == 200
        assert checksum.json()["algorithm"] == "sha256"
        assert len(checksum.json()["checksum"]) == 64

        token = client.post("/api/tokens", json={"name": "Laptop"})
        assert token.status_code == 200
        secret = token.json()["token"]
        client.post("/api/logout")
        denied = client.get("/api/me")
        assert denied.status_code == 401
        me = client.get("/api/me", headers={"Authorization": f"Bearer {secret}"})
        assert me.status_code == 200
        assert me.json()["username"] == "admin"

        upload = client.post(
            "/api/resources",
            files={"files": ("gone.txt", b"bye", "text/plain")},
            headers={"Authorization": f"Bearer {secret}"},
        )
        assert upload.status_code == 200
        deleted = client.post(
            "/api/bulk-delete",
            json={"paths": ["/gone.txt"]},
            headers={"Authorization": f"Bearer {secret}"},
        )
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] == ["/gone.txt"]
