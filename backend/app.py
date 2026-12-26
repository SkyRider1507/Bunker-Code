from __future__ import annotations

import io
import mimetypes
import secrets
import zipfile
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from backend.auth import (
    authenticate,
    bootstrap_admin,
    clear_session_cookie,
    hash_api_token,
    create_session,
    delete_session,
    delete_user_sessions,
    get_user_by_id,
    require_admin,
    require_user,
    set_session_cookie,
)
from backend.config import SEARCH_LIMIT, SESSION_COOKIE, TEXT_EDIT_LIMIT, Settings, load_settings
from backend.db import Database, utcnow
from backend.fs import (
    copy_path,
    delete_path,
    file_checksum,
    file_type,
    item_dict,
    list_dir,
    move_path,
    read_text_if_allowed,
    resolve_in_scope,
    safe_filename,
    scope_usage,
    search_files,
    user_scope_root,
)
from backend.models import Share, User
from backend.passwords import hash_password, verify_password
from backend.preview import make_thumbnail
from backend.schemas import (
    BulkDeleteBody,
    CreateDirBody,
    LoginBody,
    PasswordBody,
    PatchBody,
    SaveBody,
    ShareCreateBody,
    ShareUnlockBody,
    ThemeBody,
    TokenCreateBody,
    UserCreateBody,
    UserUpdateBody,
    ZipBody,
)

ROLE_PERMS = {
    "admin": {"admin": True, "create": True, "delete": True, "modify": True, "download": True, "rename": True},
    "editor": {"admin": False, "create": True, "delete": True, "modify": True, "download": True, "rename": True},
    "viewer": {"admin": False, "create": False, "delete": False, "modify": False, "download": True, "rename": False},
}


def _folder_value(scope: str | None, folder: str | None) -> str:
    raw = folder if folder is not None else (scope or "")
    return raw.strip().strip("/")


def _role_from_flags(admin: bool, create: bool, modify: bool, delete: bool) -> str:
    if admin:
        return "admin"
    if not create and not modify and not delete:
        return "viewer"
    return "editor"

SHARE_COOKIE_PREFIX = "bunker_share_"


def _parse_expiry(value: str | None) -> str | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid expiry") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).replace(microsecond=0).isoformat()


def _share_expired(share: Share) -> bool:
    if not share.expires_at:
        return False
    expires = datetime.fromisoformat(share.expires_at)
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    return expires < datetime.now(timezone.utc)


def _get_share(db: Database, share_hash: str) -> Share:
    row = db.fetchone("SELECT * FROM shares WHERE hash = ?", (share_hash,))
    if not row:
        raise HTTPException(status_code=404, detail="Share not found")
    share = Share.from_row(row)
    if _share_expired(share):
        raise HTTPException(status_code=410, detail="Share has expired")
    return share


def _share_unlocked(request: Request, share: Share) -> bool:
    if not share.password_hash:
        return True
    cookie = request.cookies.get(f"{SHARE_COOKIE_PREFIX}{share.hash}")
    return cookie == share.hash


def _require_share_access(request: Request, share: Share) -> None:
    if not _share_unlocked(request, share):
        raise HTTPException(status_code=401, detail="Share password required")


def _media_type(path: Path) -> str:
    mime, _ = mimetypes.guess_type(path.name)
    return mime or "application/octet-stream"


def _zip_paths(paths: list[tuple[Path, str]]) -> io.BytesIO:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for source, arcname in paths:
            if source.is_dir():
                for child in source.rglob("*"):
                    if child.is_file():
                        relative = child.relative_to(source).as_posix()
                        archive.write(child, f"{arcname}/{relative}")
            elif source.is_file():
                archive.write(source, arcname)
    buffer.seek(0)
    return buffer


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings([])
    settings.file_root.mkdir(parents=True, exist_ok=True)
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.thumbs_dir.mkdir(parents=True, exist_ok=True)

    db = Database(settings.db_path)
    generated = bootstrap_admin(db, settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if generated:
            print("", flush=True)
            print("Bunker first boot", flush=True)
            print("Username: admin", flush=True)
            print(f"Password: {generated}", flush=True)
            print("Save this password. It is shown only once.", flush=True)
            print("", flush=True)
        print(
            f"Bunker listening on http://{settings.host}:{settings.port}",
            flush=True,
        )
        yield
        db.close()

    app = FastAPI(title="Bunker", lifespan=lifespan)
    app.state.settings = settings
    app.state.db = db

    @app.middleware("http")
    async def csrf_and_limits(request: Request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            site = request.headers.get("sec-fetch-site")
            if site and site not in {"same-origin", "none"}:
                return JSONResponse({"detail": "Cross-site request blocked"}, status_code=403)
        return await call_next(request)

    @app.get("/api/health")
    def health():
        return {"ok": True, "name": "Bunker"}

    @app.post("/api/login")
    def login(body: LoginBody, response: Response):
        user = authenticate(db, body.username.strip(), body.password)
        if not user:
            raise HTTPException(status_code=401, detail="Invalid username or password")
        token = create_session(db, user.id, settings.session_hours)
        set_session_cookie(response, token, settings.session_hours)
        return user.public_dict()

    @app.post("/api/logout")
    def logout(request: Request, response: Response):
        delete_session(db, request.cookies.get(SESSION_COOKIE))
        clear_session_cookie(response)
        return {"ok": True}

    @app.get("/api/me")
    def me(user: User = Depends(require_user)):
        return user.public_dict()

    @app.put("/api/me/password")
    def change_password(body: PasswordBody, request: Request, user: User = Depends(require_user)):
        if not verify_password(body.currentPassword, user.password_hash):
            raise HTTPException(status_code=400, detail="Current password is incorrect")
        db.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(body.newPassword), user.id),
        )
        delete_user_sessions(db, user.id)
        token = create_session(db, user.id, settings.session_hours)
        response = JSONResponse({"ok": True})
        set_session_cookie(response, token, settings.session_hours)
        return response

    @app.put("/api/me/theme")
    def change_theme(body: ThemeBody, user: User = Depends(require_user)):
        db.execute("UPDATE users SET theme = ? WHERE id = ?", (body.theme, user.id))
        updated = get_user_by_id(db, user.id)
        return updated.public_dict() if updated else user.public_dict()

    @app.get("/api/resources")
    @app.get("/api/resources/{path:path}")
    def get_resource(path: str = "", user: User = Depends(require_user)):
        target, rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target.is_dir():
            listing = item_dict(target, rel)
            listing["name"] = target.name if rel else settings.file_root.name
            listing["items"] = list_dir(target, rel)
            return listing
        payload = item_dict(target, rel)
        payload["editable"] = (
            user.perm_modify
            and payload["type"] == "text"
            and target.stat().st_size <= TEXT_EDIT_LIMIT
        )
        content = read_text_if_allowed(target)
        if content is not None:
            payload["content"] = content
        return payload

    @app.post("/api/resources")
    @app.post("/api/resources/{path:path}")
    async def create_resource(
        request: Request,
        path: str = "",
        user: User = Depends(require_user),
    ):
        if not user.perm_create:
            raise HTTPException(status_code=403, detail="Create permission required")

        content_type = request.headers.get("content-type", "")
        if content_type.startswith("multipart/form-data"):
            form = await request.form()
            uploads = form.getlist("files") or form.getlist("file")
            if not uploads:
                raise HTTPException(status_code=400, detail="No files uploaded")
            parent, parent_rel = resolve_in_scope(settings, user, path, must_exist=True)
            if not parent.is_dir():
                raise HTTPException(status_code=400, detail="Upload target must be a folder")
            saved = []
            for upload in uploads:
                if not hasattr(upload, "filename") or not hasattr(upload, "read"):
                    continue
                name = safe_filename(upload.filename or "upload.bin")
                dest = parent / name
                if dest.exists() and not user.perm_modify:
                    raise HTTPException(status_code=403, detail="Modify permission required to overwrite")
                size = 0
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("wb") as handle:
                    while True:
                        chunk = await upload.read(1024 * 1024)
                        if not chunk:
                            break
                        size += len(chunk)
                        if size > settings.max_upload_bytes:
                            handle.close()
                            dest.unlink(missing_ok=True)
                            raise HTTPException(status_code=413, detail="File is too large")
                        handle.write(chunk)
                child_rel = f"{parent_rel}/{name}" if parent_rel else name
                saved.append(item_dict(dest, child_rel))
            return {"items": saved}

        body = CreateDirBody.model_validate(await request.json())
        if not body.isDir:
            raise HTTPException(status_code=400, detail="Use multipart upload for files")
        target, rel = resolve_in_scope(settings, user, path, allow_missing_parent=False)
        if target.exists():
            raise HTTPException(status_code=409, detail="Already exists")
        if not rel:
            raise HTTPException(status_code=400, detail="Folder name required")
        target.mkdir(parents=False, exist_ok=False)
        return item_dict(target, rel)

    @app.put("/api/resources/{path:path}")
    def save_resource(path: str, body: SaveBody, user: User = Depends(require_user)):
        if not user.perm_modify:
            raise HTTPException(status_code=403, detail="Modify permission required")
        target, rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target.is_dir():
            raise HTTPException(status_code=400, detail="Cannot edit a folder")
        encoded = body.content.encode("utf-8")
        if len(encoded) > TEXT_EDIT_LIMIT:
            raise HTTPException(status_code=413, detail="File is too large to edit")
        target.write_text(body.content, encoding="utf-8")
        payload = item_dict(target, rel)
        payload["content"] = body.content
        payload["editable"] = True
        return payload

    @app.patch("/api/resources/{path:path}")
    def patch_resource(path: str, body: PatchBody, user: User = Depends(require_user)):
        source, source_rel = resolve_in_scope(settings, user, path, must_exist=True)
        dest, dest_rel = resolve_in_scope(settings, user, body.destination)
        if not dest_rel:
            raise HTTPException(status_code=400, detail="Destination required")
        if source == user_scope_root(settings, user):
            raise HTTPException(status_code=400, detail="Cannot modify the root folder")

        if body.action == "copy":
            if not user.perm_create:
                raise HTTPException(status_code=403, detail="Create permission required")
            copy_path(source, dest)
        else:
            if not user.perm_rename:
                raise HTTPException(status_code=403, detail="Rename permission required")
            move_path(source, dest)
        return item_dict(dest, dest_rel)

    @app.delete("/api/resources/{path:path}")
    def delete_resource(path: str, user: User = Depends(require_user)):
        if not user.perm_delete:
            raise HTTPException(status_code=403, detail="Delete permission required")
        target, _rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target == user_scope_root(settings, user):
            raise HTTPException(status_code=400, detail="Cannot delete the root folder")
        delete_path(target)
        return {"ok": True}

    @app.get("/api/usage")
    def usage(user: User = Depends(require_user)):
        return scope_usage(user_scope_root(settings, user))

    @app.get("/api/checksum/{path:path}")
    def checksum(path: str, user: User = Depends(require_user)):
        if not user.perm_download:
            raise HTTPException(status_code=403, detail="Download permission required")
        target, rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target.is_dir():
            raise HTTPException(status_code=400, detail="Checksums are only available for files")
        return {"path": f"/{rel}" if rel else "/", "algorithm": "sha256", "checksum": file_checksum(target)}

    @app.post("/api/bulk-delete")
    def bulk_delete(body: BulkDeleteBody, user: User = Depends(require_user)):
        if not user.perm_delete:
            raise HTTPException(status_code=403, detail="Delete permission required")
        deleted = []
        for raw in body.paths:
            target, rel = resolve_in_scope(settings, user, raw, must_exist=True)
            if target == user_scope_root(settings, user):
                raise HTTPException(status_code=400, detail="Cannot delete the root folder")
            delete_path(target)
            deleted.append(f"/{rel}" if rel else "/")
        return {"ok": True, "deleted": deleted}

    @app.get("/api/search")
    def search(q: str = "", user: User = Depends(require_user)):
        scope_root = user_scope_root(settings, user)
        return {"items": search_files(scope_root, q, SEARCH_LIMIT)}

    @app.get("/api/raw/{path:path}")
    def download_raw(path: str, user: User = Depends(require_user)):
        if not user.perm_download:
            raise HTTPException(status_code=403, detail="Download permission required")
        target, rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target.is_dir():
            buffer = _zip_paths([(target, target.name or "files")])
            filename = f"{target.name or 'files'}.zip"
            return StreamingResponse(
                buffer,
                media_type="application/zip",
                headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )
        return FileResponse(
            target,
            media_type=_media_type(target),
            filename=target.name,
        )

    @app.post("/api/raw/zip")
    def download_zip(body: ZipBody, user: User = Depends(require_user)):
        if not user.perm_download:
            raise HTTPException(status_code=403, detail="Download permission required")
        collected: list[tuple[Path, str]] = []
        for raw in body.paths:
            target, rel = resolve_in_scope(settings, user, raw, must_exist=True)
            collected.append((target, Path(rel).name or "files"))
        buffer = _zip_paths(collected)
        return StreamingResponse(
            buffer,
            media_type="application/zip",
            headers={"Content-Disposition": 'attachment; filename="download.zip"'},
        )

    @app.get("/api/preview/{path:path}")
    def preview(path: str, thumb: bool = False, user: User = Depends(require_user)):
        target, _rel = resolve_in_scope(settings, user, path, must_exist=True)
        if target.is_dir():
            raise HTTPException(status_code=400, detail="Cannot preview a folder")
        if thumb:
            cached = make_thumbnail(settings, target)
            if cached:
                return FileResponse(cached, media_type="image/jpeg")
        return FileResponse(target, media_type=_media_type(target))

    @app.get("/api/users")
    def list_users(_admin: User = Depends(require_admin)):
        rows = db.fetchall("SELECT * FROM users ORDER BY username COLLATE NOCASE")
        return {"items": [User.from_row(row).public_dict() for row in rows]}

    @app.post("/api/users")
    def create_user(body: UserCreateBody, _admin: User = Depends(require_admin)):
        username = body.username.strip()
        if db.fetchone("SELECT id FROM users WHERE username = ?", (username,)):
            raise HTTPException(status_code=409, detail="Username already exists")
        scope = _folder_value(body.scope, body.folder)
        role = body.role or _role_from_flags(body.admin, body.create, body.modify, body.delete)
        perms = ROLE_PERMS[role] if body.role else {
            "admin": body.admin,
            "create": body.create,
            "delete": body.delete,
            "modify": body.modify,
            "download": body.download,
            "rename": body.rename,
        }
        db.execute(
            """
            INSERT INTO users (
                username, password_hash, scope, perm_admin, perm_create, perm_delete,
                perm_modify, perm_download, perm_rename, theme, role, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)
            """,
            (
                username,
                hash_password(body.password),
                scope,
                int(perms["admin"]),
                int(perms["create"]),
                int(perms["delete"]),
                int(perms["modify"]),
                int(perms["download"]),
                int(perms["rename"]),
                role,
                utcnow(),
            ),
        )
        created = db.fetchone("SELECT * FROM users WHERE username = ?", (username,))
        return User.from_row(created).public_dict()

    @app.get("/api/users/{user_id}")
    def get_user(user_id: int, actor: User = Depends(require_user)):
        if actor.id != user_id and not actor.perm_admin:
            raise HTTPException(status_code=403, detail="Forbidden")
        user = get_user_by_id(db, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        return user.public_dict()

    @app.put("/api/users/{user_id}")
    def update_user(user_id: int, body: UserUpdateBody, actor: User = Depends(require_user)):
        target = get_user_by_id(db, user_id)
        if not target:
            raise HTTPException(status_code=404, detail="User not found")
        if actor.id != user_id and not actor.perm_admin:
            raise HTTPException(status_code=403, detail="Forbidden")
        if not actor.perm_admin and any(
            value is not None
            for value in (
                body.scope,
                body.folder,
                body.role,
                body.admin,
                body.create,
                body.delete,
                body.modify,
                body.download,
                body.rename,
            )
        ):
            raise HTTPException(status_code=403, detail="Admin permission required")

        fields: list[str] = []
        values: list[object] = []
        if body.password:
            fields.append("password_hash = ?")
            values.append(hash_password(body.password))
        if actor.perm_admin:
            folder = body.folder if body.folder is not None else body.scope
            mapping = {
                "scope": folder.strip().strip("/") if folder is not None else None,
                "role": body.role,
                "perm_admin": None if body.admin is None else int(body.admin),
                "perm_create": None if body.create is None else int(body.create),
                "perm_delete": None if body.delete is None else int(body.delete),
                "perm_modify": None if body.modify is None else int(body.modify),
                "perm_download": None if body.download is None else int(body.download),
                "perm_rename": None if body.rename is None else int(body.rename),
            }
            if body.role:
                perms = ROLE_PERMS[body.role]
                mapping.update(
                    {
                        "perm_admin": int(perms["admin"]),
                        "perm_create": int(perms["create"]),
                        "perm_delete": int(perms["delete"]),
                        "perm_modify": int(perms["modify"]),
                        "perm_download": int(perms["download"]),
                        "perm_rename": int(perms["rename"]),
                    }
                )
            for column, value in mapping.items():
                if value is not None:
                    fields.append(f"{column} = ?")
                    values.append(value)
        if body.theme:
            fields.append("theme = ?")
            values.append(body.theme)
        if not fields:
            return target.public_dict()
        values.append(user_id)
        db.execute(f"UPDATE users SET {', '.join(fields)} WHERE id = ?", tuple(values))
        if body.password:
            delete_user_sessions(db, user_id)
        updated = get_user_by_id(db, user_id)
        return updated.public_dict() if updated else target.public_dict()

    @app.delete("/api/users/{user_id}")
    def delete_user(user_id: int, actor: User = Depends(require_admin)):
        if actor.id == user_id:
            raise HTTPException(status_code=400, detail="You cannot delete your own account")
        target = get_user_by_id(db, user_id)
        if not target:
            raise HTTPException(status_code=404, detail="User not found")
        db.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return {"ok": True}

    @app.get("/api/tokens")
    def list_tokens(user: User = Depends(require_user)):
        rows = db.fetchall(
            "SELECT id, name, prefix, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC",
            (user.id,),
        )
        return {
            "items": [
                {
                    "id": row["id"],
                    "name": row["name"],
                    "prefix": row["prefix"],
                    "createdAt": row["created_at"],
                    "lastUsedAt": row["last_used_at"],
                }
                for row in rows
            ]
        }

    @app.post("/api/tokens")
    def create_token(body: TokenCreateBody, user: User = Depends(require_user)):
        token = f"bunker_{secrets.token_urlsafe(32)}"
        db.execute(
            """
            INSERT INTO api_tokens (user_id, name, token_hash, prefix, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (user.id, body.name.strip(), hash_api_token(token), token[:12], utcnow()),
        )
        row = db.fetchone("SELECT id FROM api_tokens WHERE token_hash = ?", (hash_api_token(token),))
        return {
            "id": row["id"],
            "name": body.name.strip(),
            "prefix": token[:12],
            "token": token,
            "createdAt": utcnow(),
        }

    @app.delete("/api/tokens/{token_id}")
    def delete_token(token_id: int, user: User = Depends(require_user)):
        row = db.fetchone("SELECT id FROM api_tokens WHERE id = ? AND user_id = ?", (token_id, user.id))
        if not row:
            raise HTTPException(status_code=404, detail="Token not found")
        db.execute("DELETE FROM api_tokens WHERE id = ?", (token_id,))
        return {"ok": True}

    @app.get("/api/shares")
    def list_shares(user: User = Depends(require_user)):
        if user.perm_admin:
            rows = db.fetchall("SELECT * FROM shares ORDER BY created_at DESC")
        else:
            rows = db.fetchall(
                "SELECT * FROM shares WHERE user_id = ? ORDER BY created_at DESC",
                (user.id,),
            )
        return {"items": [Share.from_row(row).public_dict() for row in rows]}

    @app.post("/api/shares")
    def create_share(body: ShareCreateBody, user: User = Depends(require_user)):
        target, rel = resolve_in_scope(settings, user, body.path, must_exist=True)
        share_hash = secrets.token_urlsafe(9)
        password_hash = hash_password(body.password) if body.password else None
        db.execute(
            """
            INSERT INTO shares (hash, user_id, path, password_hash, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (share_hash, user.id, f"/{rel}" if rel else "/", password_hash, _parse_expiry(body.expiresAt), utcnow()),
        )
        row = db.fetchone("SELECT * FROM shares WHERE hash = ?", (share_hash,))
        payload = Share.from_row(row).public_dict()
        payload["url"] = f"/share/{share_hash}"
        payload["isDir"] = target.is_dir()
        return payload

    @app.get("/api/shares/{share_hash}")
    def get_share(share_hash: str, user: User = Depends(require_user)):
        share = _get_share(db, share_hash)
        if share.user_id != user.id and not user.perm_admin:
            raise HTTPException(status_code=403, detail="Forbidden")
        payload = share.public_dict()
        payload["url"] = f"/share/{share.hash}"
        return payload

    @app.delete("/api/shares/{share_hash}")
    def delete_share(share_hash: str, user: User = Depends(require_user)):
        share = _get_share(db, share_hash)
        if share.user_id != user.id and not user.perm_admin:
            raise HTTPException(status_code=403, detail="Forbidden")
        db.execute("DELETE FROM shares WHERE hash = ?", (share_hash,))
        return {"ok": True}

    def _share_owner(share: Share) -> User:
        owner = get_user_by_id(db, share.user_id)
        if not owner:
            raise HTTPException(status_code=404, detail="Share owner not found")
        return owner

    def _share_target(share: Share, extra: str = "") -> tuple[User, Path, str]:
        owner = _share_owner(share)
        base = share.path.strip("/")
        combined = "/".join(part for part in (base, extra.strip("/")) if part)
        target, rel = resolve_in_scope(settings, owner, combined, must_exist=True)
        return owner, target, rel

    @app.get("/api/public/shares/{share_hash}")
    def public_share(share_hash: str, request: Request, path: str = ""):
        share = _get_share(db, share_hash)
        locked = not _share_unlocked(request, share)
        if locked:
            return {
                "hash": share.hash,
                "locked": True,
                "hasPassword": True,
                "expiresAt": share.expires_at,
            }
        _owner, target, rel = _share_target(share, path)
        if target.is_dir():
            listing = item_dict(target, rel)
            listing["items"] = list_dir(target, rel)
            listing["locked"] = False
            listing["sharePath"] = share.path
            listing["hash"] = share.hash
            return listing
        payload = item_dict(target, rel)
        payload["locked"] = False
        payload["sharePath"] = share.path
        payload["hash"] = share.hash
        content = read_text_if_allowed(target)
        if content is not None:
            payload["content"] = content
        return payload

    @app.post("/api/public/shares/{share_hash}/unlock")
    def unlock_share(share_hash: str, body: ShareUnlockBody, response: Response):
        share = _get_share(db, share_hash)
        if not share.password_hash or not verify_password(body.password, share.password_hash):
            raise HTTPException(status_code=401, detail="Invalid share password")
        response.set_cookie(
            key=f"{SHARE_COOKIE_PREFIX}{share.hash}",
            value=share.hash,
            httponly=True,
            samesite="lax",
            max_age=settings.session_hours * 3600,
            path="/",
        )
        return {"ok": True}

    @app.get("/api/public/shares/{share_hash}/raw")
    @app.get("/api/public/shares/{share_hash}/raw/{path:path}")
    def public_raw(share_hash: str, request: Request, path: str = ""):
        share = _get_share(db, share_hash)
        _require_share_access(request, share)
        _owner, target, _rel = _share_target(share, path)
        if target.is_dir():
            buffer = _zip_paths([(target, target.name or "share")])
            return StreamingResponse(
                buffer,
                media_type="application/zip",
                headers={"Content-Disposition": f'attachment; filename="{(target.name or "share")}.zip"'},
            )
        return FileResponse(target, media_type=_media_type(target), filename=target.name)

    @app.get("/api/public/shares/{share_hash}/preview")
    @app.get("/api/public/shares/{share_hash}/preview/{path:path}")
    def public_preview(share_hash: str, request: Request, path: str = "", thumb: bool = False):
        share = _get_share(db, share_hash)
        _require_share_access(request, share)
        _owner, target, _rel = _share_target(share, path)
        if target.is_dir():
            raise HTTPException(status_code=400, detail="Cannot preview a folder")
        if thumb:
            cached = make_thumbnail(settings, target)
            if cached:
                return FileResponse(cached, media_type="image/jpeg")
        return FileResponse(target, media_type=_media_type(target))

    dist = settings.frontend_dist
    if dist.exists():
        assets = dist / "assets"
        if assets.exists():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")

        @app.get("/{full_path:path}")
        def spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = dist / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            index = dist / "index.html"
            if index.exists():
                return FileResponse(index)
            raise HTTPException(status_code=404, detail="Frontend build missing")

    return app
