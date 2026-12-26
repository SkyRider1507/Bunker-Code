from __future__ import annotations

from dataclasses import dataclass
from sqlite3 import Row


@dataclass
class User:
    id: int
    username: str
    password_hash: str
    scope: str
    perm_admin: bool
    perm_create: bool
    perm_delete: bool
    perm_modify: bool
    perm_download: bool
    perm_rename: bool
    theme: str
    role: str
    created_at: str

    @classmethod
    def from_row(cls, row: Row) -> "User":
        return cls(
            id=row["id"],
            username=row["username"],
            password_hash=row["password_hash"],
            scope=row["scope"] or "",
            perm_admin=bool(row["perm_admin"]),
            perm_create=bool(row["perm_create"]),
            perm_delete=bool(row["perm_delete"]),
            perm_modify=bool(row["perm_modify"]),
            perm_download=bool(row["perm_download"]),
            perm_rename=bool(row["perm_rename"]),
            theme=row["theme"] or "system",
            role=row["role"] if "role" in row.keys() and row["role"] else ("admin" if row["perm_admin"] else "editor"),
            created_at=row["created_at"],
        )

    def public_dict(self) -> dict:
        return {
            "id": self.id,
            "username": self.username,
            "scope": self.scope,
            "role": self.role,
            "theme": self.theme,
            "perm": {
                "admin": self.perm_admin,
                "create": self.perm_create,
                "delete": self.perm_delete,
                "modify": self.perm_modify,
                "download": self.perm_download,
                "rename": self.perm_rename,
            },
        }


@dataclass
class Share:
    hash: str
    user_id: int
    path: str
    password_hash: str | None
    expires_at: str | None
    created_at: str

    @classmethod
    def from_row(cls, row: Row) -> "Share":
        return cls(
            hash=row["hash"],
            user_id=row["user_id"],
            path=row["path"],
            password_hash=row["password_hash"],
            expires_at=row["expires_at"],
            created_at=row["created_at"],
        )

    def public_dict(self) -> dict:
        return {
            "hash": self.hash,
            "path": self.path,
            "hasPassword": bool(self.password_hash),
            "expiresAt": self.expires_at,
            "createdAt": self.created_at,
        }
