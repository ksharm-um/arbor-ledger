"""Arbor Ledger application control plane (FastAPI).

  /api/client/*    client portal backend   (business owner)
  /api/employee/*  employee portal backend (accountant / controller)
  /api/bot/*, /mcp native Grok Bot adapter (brief + scoped tools)
  /api/routines/*  in-app routine runner   (Grok API orchestration / simulated fallback)

Run:  cd backend && uv run uvicorn app.main:app --port 8000
The backend reaches itself (in-app runner, test webhook, the URLs it gives bots) on the port it listens on,
so --port alone is enough; PORT is only the fallback before the first request.
"""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import api_bot, api_client, api_employee, api_public, runner, seed_ops
from .config import settings
from .events import bus
from .store import store


class AccessPathFilter(logging.Filter):
    """Keep query credentials out of the HTTP access log for streams and downloads."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) == 5:
            client, method, target, version, status = record.args
            record.args = (client, method, str(target).partition("?")[0], version, status)
        return True


class ListenPortMiddleware:
    """Record the port this server listens on (the request's server socket) so local_base_url() matches --port."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope.get("type") in ("http", "websocket"):
            server = scope.get("server") or ()
            if len(server) > 1 and server[1]:
                settings.note_listen_port(server[1])
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(app: FastAPI):
    access = logging.getLogger("uvicorn.access")
    access_filter = AccessPathFilter()
    access.addFilter(access_filter)
    loop = asyncio.get_running_loop()
    bus.bind(loop)
    runner.bind(loop)
    seed_ops.ensure_loaded()
    store.start_writer()
    print(f"[arbor] {settings.firm_name} control plane ready - driver: {settings.effective_driver()} - "
          f"workbook: {store.path}")
    try:
        yield
    finally:
        store.stop_writer()
        access.removeFilter(access_filter)


app = FastAPI(title="Arbor Ledger control plane", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"], expose_headers=["*"])
app.add_middleware(ListenPortMiddleware)
app.include_router(api_public.router)
app.include_router(api_client.router)
app.include_router(api_employee.router)
app.include_router(api_bot.router)


@app.get("/")
def root() -> dict:
    return {"service": "Arbor Ledger control plane", "docs": "/docs", "health": "/api/health",
            "portals": "http://localhost:3000", "mcp": "/mcp"}
