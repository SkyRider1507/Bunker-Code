from __future__ import annotations

from pydantic import BaseModel, Field


class LoginBody(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


class PasswordBody(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=256)
    newPassword: str = Field(min_length=8, max_length=256)


class ThemeBody(BaseModel):
    theme: str = Field(pattern="^(light|dark|system)$")


class CreateDirBody(BaseModel):
    isDir: bool = True


class SaveBody(BaseModel):
    content: str


class PatchBody(BaseModel):
    action: str = Field(pattern="^(rename|move|copy)$")
    destination: str = Field(min_length=1, max_length=4096)


class UserCreateBody(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=8, max_length=256)
    scope: str = ""
    folder: str | None = None
    role: str | None = Field(default=None, pattern="^(admin|editor|viewer)$")
    admin: bool = False
    create: bool = True
    delete: bool = True
    modify: bool = True
    download: bool = True
    rename: bool = True


class UserUpdateBody(BaseModel):
    password: str | None = Field(default=None, min_length=8, max_length=256)
    scope: str | None = None
    folder: str | None = None
    role: str | None = Field(default=None, pattern="^(admin|editor|viewer)$")
    admin: bool | None = None
    create: bool | None = None
    delete: bool | None = None
    modify: bool | None = None
    download: bool | None = None
    rename: bool | None = None
    theme: str | None = Field(default=None, pattern="^(light|dark|system)$")


class ShareCreateBody(BaseModel):
    path: str = Field(min_length=1, max_length=4096)
    password: str | None = Field(default=None, max_length=256)
    expiresAt: str | None = None


class ShareUnlockBody(BaseModel):
    password: str = Field(min_length=1, max_length=256)


class ZipBody(BaseModel):
    paths: list[str] = Field(min_length=1, max_length=200)


class BulkDeleteBody(BaseModel):
    paths: list[str] = Field(min_length=1, max_length=200)


class TokenCreateBody(BaseModel):
    name: str = Field(min_length=1, max_length=64)
