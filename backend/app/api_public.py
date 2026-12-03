"""Public + shared endpoints: meta, demo sign-in, file vault, calendar invites, live event stream."""
from __future__ import annotations

from pathlib import Path
import hashlib
import json

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse

from . import comms, views
from .auth import assert_client_scope, current_user, make_token
from .events import TABLE_TOPICS, bus
from .out import client_out, user_out
from .store import store

router = APIRouter()


def session_for(user: dict) -> dict:
    client = store.get("clients", user.get("client_id")) if user.get("client_id") else None
    return {"token": make_token(user["id"]), "user": user_out(user), "client": client_out(client) if client else None}


@router.get("/api/health")
def health() -> dict:
    return {"ok": True, "clients": store.count("clients"), "ai": views.ai_mode()}


@router.get("/api/meta")
def meta() -> dict:
    return views.meta()


@router.post("/api/auth/demo-login")
def demo_login(payload: dict = Body(default={})) -> dict:
    role = payload.get("role") or "client"
    user = store.get("users", payload.get("user_id")) if payload.get("user_id") else None
    if user and user.get("role") != role:
        user = None
    if not user:
        candidates = [u for u in store.all("users") if u.get("role") == role]
        if not candidates:
            raise HTTPException(status_code=404, detail=f"No demo user with role '{role}'")
        user = sorted(candidates, key=lambda u: u["id"])[0]
    return session_for(user)


@router.get("/api/auth/me")
def me(user: dict = Depends(current_user)) -> dict:
    return session_for(user)


@router.get("/api/files/{doc_id}")
def file(doc_id: str, user: dict = Depends(current_user)):
    doc = store.get("documents", doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    assert_client_scope(user, doc.get("client_id"))
    path = Path(str(doc.get("path") or ""))
    if not path.exists():
        raise HTTPException(status_code=404, detail="The file is no longer in the vault")
    return FileResponse(path, media_type=doc.get("mime") or "application/octet-stream", filename=doc.get("filename"),
                        content_disposition_type="inline")


@router.get("/api/meetings/{meeting_id}/ics")
def meeting_ics(meeting_id: str, user: dict = Depends(current_user)):
    meeting = store.get("meetings", meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    assert_client_scope(user, meeting.get("client_id"))
    return Response(content=comms.ics(meeting), media_type="text/calendar",
                    headers={"Content-Disposition": f'attachment; filename="{meeting_id}.ics"'})


@router.get("/api/events/stream")
async def events_stream(request: Request, user: dict = Depends(current_user)):
    scope = {"client_id": user.get("client_id")} if user.get("role") == "client" else {}
    revision = getattr(request.state, "ledger_revision", None)
    if revision is not None:
        # EventSource reconnects with Last-Event-ID. A fresh function instance can see
        # a committed update even if another instance processed the original request.
        cursor = hashlib.sha256(revision.strip('"').encode()).hexdigest()
        body = "retry: 4500\n"
        if request.headers.get("last-event-id") != cursor:
            topics = sorted({topic for group in TABLE_TOPICS.values() for topic in group} | {"meetings"})
            event = {"type": "data.changed", "topics": topics, "client_id": scope.get("client_id")}
            body += f"id: {cursor}\ndata: {json.dumps(event)}\n"
        return Response(body + "\n", media_type="text/event-stream", headers={"Cache-Control": "no-store"})
    return StreamingResponse(bus.stream(scope), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
                                      "Connection": "keep-alive"})
