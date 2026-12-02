"""Arbor Ledger application control plane (FastAPI).

  /api/client/*    client portal backend   (business owner)
  /api/employee/*  employee portal backend (accountant / controller)
  /api/bot/*, /mcp native Grok Bot adapter (brief + scoped tools)
  /api/routines/*  in-app routine runner   (Grok API orchestration / simulated fallback)

Run:  cd backend && uv run uvicorn app.main:app --port 8000
"""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import api_bot, api_client, api_employee, api_public, runner, seed_ops
from .config import settings
from .events import bus
from .store import store


@asynccontextmanager
async def lifespan(app: FastAPI):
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


app = FastAPI(title="Arbor Ledger control plane", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"], expose_headers=["*"])
app.include_router(api_public.router)
app.include_router(api_client.router)
app.include_router(api_employee.router)
app.include_router(api_bot.router)


@app.get("/")
def root() -> dict:
    return {"service": "Arbor Ledger control plane", "docs": "/docs", "health": "/api/health",
            "portals": "http://localhost:3000", "mcp": "/mcp"}
