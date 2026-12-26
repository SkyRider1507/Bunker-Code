from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Cookie, Depends, HTTPException, Request, Response

from backend.config import SESSION_COOKIE, Settings
from backend.db import Database, utcnow
from backend.models import User
from backend.passwords import hash_password, verify_password


def parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value)


def create_session(db: Database, user_id: int, hours: int) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    expires = now + timedelta(hours=hours)
    db.execute(
        "INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, user_id, now.isoformat(), expires.isoformat()),
    )
    return token


def delete_session(db: Database, token: str | None) -> None:
    if token:
        db.execute("DELETE FROM sessions WHERE id = ?", (token,))


def delete_user_sessions(db: Database, user_id: int) -> None:
    db.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def set_session_cookie(response: Response, token: str, hours: int) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=hours * 3600,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")


def get_user_by_username(db: Database, username: str) -> User | None:
    row = db.fetchone("SELECT * FROM users WHERE username = ?", (username,))
    return User.from_row(row) if row else None


def get_user_by_id(db: Database, user_id: int) -> User | None:
    row = db.fetchone("SELECT * FROM users WHERE id = ?", (user_id,))
    return User.from_row(row) if row else None


def authenticate(db: Database, username: str, password: str) -> User | None:
    user = get_user_by_username(db, username)
    if not user or not verify_password(password, user.password_hash):
        return None
    return user


def user_from_session(db: Database, token: str | None) -> User | None:
    if not token:
        return None
    row = db.fetchone("SELECT * FROM sessions WHERE id = ?", (token,))
    if not row:
        return None
    expires = parse_iso(row["expires_at"])
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        db.execute("DELETE FROM sessions WHERE id = ?", (token,))
        return None
    return get_user_by_id(db, row["user_id"])


def bootstrap_admin(db: Database, settings: Settings) -> str | None:
    row = db.fetchone("SELECT COUNT(*) AS n FROM users")
    if row and row["n"] > 0:
        return None
    password = settings.admin_password or secrets.token_urlsafe(12)
    db.execute(
        """
        INSERT INTO users (
            username, password_hash, scope, perm_admin, perm_create, perm_delete,
            perm_modify, perm_download, perm_rename, theme, role, created_at
        ) VALUES (?, ?, '', 1, 1, 1, 1, 1, 1, 'system', 'admin', ?)
        """,
        ("admin", hash_password(password), utcnow()),
    )
    return password


def hash_api_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def user_from_api_token(db: Database, token: str | None) -> User | None:
    if not token:
        return None
    row = db.fetchone("SELECT * FROM api_tokens WHERE token_hash = ?", (hash_api_token(token),))
    if not row:
        return None
    db.execute("UPDATE api_tokens SET last_used_at = ? WHERE id = ?", (utcnow(), row["id"]))
    return get_user_by_id(db, row["user_id"])


def require_user(request: Request, bunker_session: str | None = Cookie(default=None)) -> User:
    db: Database = request.app.state.db
    user = user_from_session(db, bunker_session)
    if not user:
        header = request.headers.get("authorization", "")
        if header.lower().startswith("bearer "):
            user = user_from_api_token(db, header[7:].strip())
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def require_admin(user: User = Depends(require_user)) -> User:
    if not user.perm_admin:
        raise HTTPException(status_code=403, detail="Admin permission required")
    return user
