"""Vercel entrypoint. A private Blob holds each demo's workbook, settings and invoice files."""
from __future__ import annotations

import asyncio
import hmac
import io
import logging
import os
import re
import secrets
import shutil
import zipfile
from pathlib import Path

import httpx
from fastapi import FastAPI
from starlette.requests import Request
from starlette.responses import JSONResponse, RedirectResponse

# The bundled application is read-only. Workbook paths must agree across function instances.
os.environ.setdefault("ARBOR_DATA_DIR", "/tmp/arbor-ledger-hosted")
os.environ["BOT_DRIVER"] = "sim"
os.environ["SIM_STEP_DELAY"] = "0"
if os.environ.get("VERCEL_URL"):
    os.environ.setdefault("PUBLIC_BASE_URL", "https://" + os.environ["VERCEL_URL"])

from app import runner, seed_ops, views
from app.config import DATA_DIR, RUNTIME_SETTINGS_PATH, SAMPLES_DIR, VAULT_DIR, WORKBOOK_PATH, hosted_workspace, routine_access, settings
from app.main import app as accounting_app
from app.store import store


COOKIE = "arbor_demo"
WORKSPACE_ID = re.compile(r"[a-f0-9]{32}")
CALLBACK_PATH = re.compile(r"/api/demo/workspaces/([a-f0-9]{32})(/api/bot/.+|/mcp)")
ROOT_FILES = {WORKBOOK_PATH.name, RUNTIME_SETTINGS_PATH.name}
FILE_DIRS = {VAULT_DIR.name, SAMPLES_DIR.name}
log = logging.getLogger("arbor.hosted")


def archive_workbook() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=2) as archive:
        archive.writestr(WORKBOOK_PATH.name, store.workbook_bytes())
        archive.write(RUNTIME_SETTINGS_PATH, RUNTIME_SETTINGS_PATH.name)
        for directory in (VAULT_DIR, SAMPLES_DIR):
            for path in directory.rglob("*"):
                if path.is_file():
                    archive.write(path, path.relative_to(DATA_DIR))
    return buf.getvalue()


def restore_workbook(data: bytes | None) -> None:
    for path in (WORKBOOK_PATH, store.backup_path, RUNTIME_SETTINGS_PATH):
        path.unlink(missing_ok=True)
    for directory in (VAULT_DIR, SAMPLES_DIR):
        if directory.exists():
            shutil.rmtree(directory)
    if data is not None:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if not ROOT_FILES.issubset(archive.namelist()):
                raise ValueError("Incomplete ledger archive")
            for name in archive.namelist():
                path = Path(name)
                if (path.is_absolute() or ".." in path.parts or
                        (name not in ROOT_FILES and path.parts[0] not in FILE_DIRS)):
                    raise ValueError("Invalid ledger archive path")
                archive.extract(name, DATA_DIR)
    settings.reload_runtime()
    if data is None:
        store.load()  # Clear any previous workspace before seeding an empty one.
    seed_ops.ensure_loaded()
    views.reset_briefing()


class SnapshotConflict(Exception):
    """Another invocation has already committed a newer workbook."""


class PrivateSnapshots:
    def __init__(self, client: httpx.AsyncClient, workspace: str):
        self.client = client
        token = os.environ["BLOB_READ_WRITE_TOKEN"]
        store_id = token.split("_")[3].lower()
        environment = os.environ.get("VERCEL_ENV", "development")
        self.path = f"ledgers/{environment}/{workspace}.zip"
        self.url = f"https://{store_id}.private.blob.vercel-storage.com/{self.path}"
        self.auth = {"Authorization": f"Bearer {token}"}

    async def read(self, previous: str | None):
        headers = dict(self.auth)
        if previous:
            headers["If-None-Match"] = previous
        response = await self.client.get(self.url, params={"cache": "0"}, headers=headers)
        if response.status_code in (304, 404):
            return response.status_code, None, previous if response.status_code == 304 else None
        response.raise_for_status()
        return 200, response.content, response.headers["etag"]

    async def write(self, content: bytes, previous: str | None) -> str:
        # Vercel Blob's conditional write protects both the books and their source files as one update.
        headers = {**self.auth, "x-api-version": "13", "x-vercel-blob-access": "private",
                   "x-content-type": "application/zip", "x-add-random-suffix": "0",
                   "x-allow-overwrite": "1" if previous else "0"}
        if previous:
            headers["x-if-match"] = previous
        response = await self.client.put("https://vercel.com/api/blob/", params={"pathname": self.path},
                                         headers=headers, content=content)
        if response.status_code in (409, 412) or (
                response.is_error and "already exists" in response.text.lower()):
            raise SnapshotConflict
        response.raise_for_status()
        return response.json()["etag"]


def set_workspace(response, workspace: str) -> None:
    response.set_cookie(COOKIE, workspace, max_age=60 * 60 * 24 * 90, httponly=True,
                        samesite="lax", secure=bool(os.environ.get("VERCEL")), path="/")


class WorkbookSession:
    """Restore the latest workbook, run the request and commit before returning success."""

    def __init__(self, app):
        self.app = app
        self.lock = asyncio.Lock()
        self.workspace = self.etag = None
        self.changes = 0
        store.on_change(self.changed)

    def changed(self, table, operation, row):
        self.changes += 1

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        req = Request(scope, receive)
        path = req.url.path
        workspace = req.cookies.get(COOKIE, "")
        is_new = not WORKSPACE_ID.fullmatch(workspace)
        if path.startswith("/api/demo/join/"):
            workspace = path.rsplit("/", 1)[-1]
            if not WORKSPACE_ID.fullmatch(workspace):
                return await JSONResponse({"detail": "Invalid demo link."}, 404)(scope, receive, send)
            portal = req.query_params.get("portal")
            destination = {"client": "/client", "employee": "/employee", "integrations": "/employee/admin"}.get(portal, "/")
            response = RedirectResponse(destination, status_code=303, headers={"Cache-Control": "no-store"})
            set_workspace(response, workspace)
            return await response(scope, receive, send)
        live_space = os.environ.get("ARBOR_ROUTINES_WORKSPACE", "")
        callback_token = os.environ.get("ARBOR_NATIVE_CALLBACK_TOKEN", "")
        callback = CALLBACK_PATH.fullmatch(path)
        authorized_bot = bool(callback_token and hmac.compare_digest(req.headers.get("authorization", "").encode(),
                                                                     ("Bearer " + callback_token).encode()))
        if callback:
            if not authorized_bot:
                return await JSONResponse({"detail": "Bot token required."}, 401)(scope, receive, send)
            workspace, path = callback.groups()
            is_new = False
            scope = dict(scope, path=path, raw_path=path.encode())
            scope.setdefault("state", {})["native_callback"] = True
        elif authorized_bot and WORKSPACE_ID.fullmatch(live_space) and (path.startswith("/api/bot/") or path == "/mcp"):
            # Finish runs already sent by the first hosted version.
            workspace, is_new = live_space, False
            scope.setdefault("state", {})["native_callback"] = True
        if is_new:
            if path == "/api/auth/demo-login":
                workspace = secrets.token_hex(16)
            elif req.method == "GET" and path in ("/api/health", "/api/meta"):
                workspace = "initial"
            else:
                return await JSONResponse({"detail": "Open a portal to start a demo."}, 401)(scope, receive, send)
        token = routine_access.set(bool(callback_token))
        selected = hosted_workspace.set(workspace if workspace != "initial" else "")
        try:
            return await self.serve_workspace(workspace, is_new, scope, receive, send)
        finally:
            hosted_workspace.reset(selected)
            routine_access.reset(token)

    async def serve_workspace(self, workspace, is_new, scope, receive, send):
        messages = []
        async def collect(message):
            messages.append(message)

        async with self.lock:
            try:
                async with httpx.AsyncClient(timeout=30) as client:
                    snapshots = PrivateSnapshots(client, workspace)
                    status, data, etag = await snapshots.read(self.etag if workspace == self.workspace else None)
                    if status != 304:
                        await asyncio.to_thread(restore_workbook, data)
                    self.workspace, self.etag = workspace, etag
                    scope.setdefault("state", {})["ledger_revision"] = etag or "initial"
                    before = self.changes, RUNTIME_SETTINGS_PATH.stat().st_mtime_ns
                    if routine_access.get():
                        runner.expire_hosted_leases()
                    async with runner.finish_in_request(accounting_app) as invocation:
                        await self.app(scope, receive, collect)
                    after = self.changes, RUNTIME_SETTINGS_PATH.stat().st_mtime_ns
                    if messages[0]["status"] >= 500:
                        self.etag = None
                    elif status == 404 or before != after:
                        self.etag = await snapshots.write(await asyncio.to_thread(archive_workbook), etag)
                    if messages[0]["status"] < 400:
                        for payload in invocation.native_deliveries:
                            # The brief and approvals are now durable and available to the Mac.
                            receipt = await runner.send_native(payload["routine"], payload)
                            await self.save_receipt(snapshots, payload, receipt)
            except SnapshotConflict:
                self.etag = None
                return await JSONResponse({"detail": "Another update just finished. Refresh and try this action again."}, 409)(scope, receive, send)
            except Exception as exc:
                self.etag = None
                log.error("Could not finish ledger request (%s)", type(exc).__name__, exc_info=True)
                return await JSONResponse({"detail": "The ledger could not finish this request. Please try again."}, 503)(scope, receive, send)
        headers = list(messages[0].get("headers", []))
        if is_new and workspace != "initial":
            cookie = JSONResponse(None)
            set_workspace(cookie, workspace)
            headers.extend(h for h in cookie.raw_headers if h[0] == b"set-cookie")
        messages[0]["headers"] = [(k, v) for k, v in headers if k.lower() != b"cache-control"] + [(b"cache-control", b"private, no-store")]
        for message in messages:
            await send(message)

    async def save_receipt(self, snapshots, payload, receipt):
        for attempt in range(6):
            status, data, etag = await snapshots.read(self.etag)
            if status == 404:
                raise ValueError("The committed workbook is missing")
            if status == 200:
                await asyncio.to_thread(restore_workbook, data)
            runner.record_hosted_delivery(payload, receipt)
            try:
                self.etag = await snapshots.write(await asyncio.to_thread(archive_workbook), etag)
                return
            except SnapshotConflict:
                self.etag = None
                if attempt == 5:
                    log.error("Webhook delivered but its audit receipt could not be saved for %s", payload["workflow_id"])
                    return
                await asyncio.sleep(0.05 * (attempt + 1))


# The local app's background Excel writer belongs to its desktop lifespan. In Vercel the
# outer application owns the lifespan and each request saves its own completed transaction.
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/", accounting_app)
app.add_middleware(WorkbookSession)
