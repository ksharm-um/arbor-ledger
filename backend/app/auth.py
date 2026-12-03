"""Identity & API gateway: role + assigned client on every request.

Demo identity: one-click sign-in issues an HMAC-signed token. Every router depends on one of
the guards below, so a client user can only ever reach their own client's records and bot
callers must present the bot token.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

from fastapi import HTTPException, Request

from .config import settings
from .store import store


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _sign(payload: str) -> str:
    return _b64(hmac.new(str(settings.session_secret).encode(), payload.encode(), hashlib.sha256).digest())


def make_token(user_id: str) -> str:
    payload = _b64(json.dumps({"uid": user_id, "iat": int(time.time())}).encode())
    return f"{payload}.{_sign(payload)}"


def _same(given: str, expected: str) -> bool:
    """Constant-time comparison of a presented secret. Bytes, so a token with non-ASCII characters is simply wrong
    (401) instead of raising."""
    return hmac.compare_digest(given.encode("utf-8", "surrogatepass"), expected.encode("utf-8", "surrogatepass"))


def read_token(token: str | None) -> dict | None:
    if not token or "." not in token:
        return None
    payload, _, sig = token.partition(".")
    if not _same(sig, _sign(payload)):
        return None
    try:
        data = json.loads(_unb64(payload))
    except Exception:
        return None
    return store.get("users", data.get("uid"))


def _bearer(request: Request) -> str | None:
    header = request.headers.get("authorization") or ""
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return request.query_params.get("token")


def current_user(request: Request) -> dict:
    user = read_token(_bearer(request))
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required")
    return user


def client_user(request: Request) -> dict:
    user = current_user(request)
    if user.get("role") != "client" or not user.get("client_id"):
        raise HTTPException(status_code=403, detail="Client portal access only")
    return user


def employee_user(request: Request) -> dict:
    user = current_user(request)
    if user.get("role") != "employee":
        raise HTTPException(status_code=403, detail="Employee portal access only")
    return user


def bot_caller(request: Request) -> str:
    """Bot-facing endpoints: the Grok Bot token, or the in-app routine runner key."""
    if getattr(request.state, "native_callback", False):
        return "native"
    token = _bearer(request) or ""
    if token and _same(token, str(settings.bot_api_token)):
        return "native"
    if token and _same(token, str(settings.local_routine_key)):
        return "local"
    raise HTTPException(status_code=401, detail="Bot token required (Authorization: Bearer <ARBOR_BOT_TOKEN>)")


def assert_client_scope(user: dict, client_id: str | None) -> None:
    """Tenant isolation for client users (employees may see every assigned client)."""
    if user.get("role") == "client" and client_id != user.get("client_id"):
        raise HTTPException(status_code=404, detail="Not found")
