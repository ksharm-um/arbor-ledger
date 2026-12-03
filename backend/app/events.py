"""Real-time portal updates (SSE) + the activity log / bot handoff feed.

Every store mutation is mapped to UI "topics" and pushed (coalesced) to connected portals, so
both dashboards stay in sync without each service remembering to emit.
Client streams only ever receive events for their own client, and never internal titles.

Event voice (contract C2): `title` is the firm's voice, third person; client-visible events may add
`client_title` in the client's voice. Employee streams get `title`, client streams get `client_title`
when there is one. Every event carries `waiting_on` - whose move it is after it (bots, employee,
client, blocked or None) - so the portals can colour it. Seeded history carries no title: restoring the
demo data refreshes the views without announcing old activity.
"""
from __future__ import annotations

import asyncio
import json
import threading
from typing import Any, AsyncIterator

from .store import store
from .util import now_iso

TABLE_TOPICS: dict[str, list[str]] = {
    "workflows": ["workflows"],
    "tasks": ["workflows", "bots"],
    "approvals": ["approvals", "workflows"],
    "documents": ["documents"],
    "journal_entries": ["finance"],
    "bills": ["finance", "documents"],
    "invoices": ["finance"],
    "bank_txns": ["finance"],
    "close_periods": ["finance", "workflows"],
    "firm_invoices": ["billing"],
    "events": ["activity"],
    "messages": ["messages"],
    "meetings": ["meetings"],
    "rules": ["knowledge"],
    "feedback": ["knowledge"],
    "policies": ["knowledge"],
    "connections": ["connections"],
    "webhook_log": ["activity"],
    "memory": ["knowledge"],
    "business_changes": ["messages", "connections"],
    "clients": ["admin", "finance"],
    "vendors": ["finance"],
}

TOAST_KINDS = {"approval", "decision", "guardrail", "payment", "learning"}

# whose move it is, from the workflow's status (failed and paused workflows stop until a person acts)
WAITING_ON = {"queued": "bots", "running": "bots", "awaiting_employee": "employee", "awaiting_client": "client",
              "blocked": "blocked", "paused": "blocked", "failed": "blocked"}
AUTO = object()  # log_event(waiting_on=AUTO): take it from the workflow's status when the event is logged


def waiting_on_for(workflow_id: str | None) -> str | None:
    """Whose move it is on a workflow now: bots | employee | client | blocked, or None (finished, or no workflow)."""
    wf = store.get("workflows", workflow_id) if workflow_id else None
    return WAITING_ON.get(str(wf.get("status"))) if wf else None


class Bus:
    def __init__(self) -> None:
        self.loop: asyncio.AbstractEventLoop | None = None
        self._subs: dict[asyncio.Queue, dict] = {}
        self._pending: dict[str, dict] = {}  # client_id or "*" -> coalesced event
        self._lock = threading.Lock()
        self._flush_scheduled = False

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    # ---- subscribers
    def subscribe(self, scope: dict) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=400)
        self._subs[q] = scope
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subs.pop(q, None)

    # ---- publishing (thread-safe, coalesced)
    def publish(self, topics: list[str], *, client_id: str | None = None, workflow_id: str | None = None,
                title: str | None = None, client_title: str | None = None, client_visible: bool = False,
                waiting_on: str | None = None, type_: str = "data.changed") -> None:
        key = client_id or "*"
        with self._lock:
            ev = self._pending.get(key)
            if ev is None:
                ev = {"type": type_, "topics": [], "client_id": client_id, "workflow_id": workflow_id,
                      "at": now_iso(), "title": None, "waiting_on": None, "client_title": None, "client_waiting_on": None}
                self._pending[key] = ev
            for t in topics:
                if t not in ev["topics"]:
                    ev["topics"].append(t)
            if workflow_id:
                ev["workflow_id"] = workflow_id
            if type_ != "data.changed":
                ev["type"] = type_
            if title:
                ev["title"], ev["waiting_on"] = title, waiting_on  # employee streams: the firm's voice
                if client_visible:
                    ev["client_title"], ev["client_waiting_on"] = client_title or title, waiting_on
            need_schedule = not self._flush_scheduled
            self._flush_scheduled = True
        if need_schedule and self.loop is not None:
            try:
                self.loop.call_soon_threadsafe(self._schedule_flush)
            except RuntimeError:
                with self._lock:
                    self._flush_scheduled = False

    def _schedule_flush(self) -> None:
        assert self.loop is not None
        self.loop.call_later(0.12, self._flush)

    def _flush(self) -> None:
        with self._lock:
            pending, self._pending = self._pending, {}
            self._flush_scheduled = False
        for ev in pending.values():
            current = waiting_on_for(ev["workflow_id"]) if ev["workflow_id"] else None
            for q, scope in list(self._subs.items()):
                scoped_client = scope.get("client_id")
                payload = {k: ev[k] for k in ("type", "topics", "client_id", "workflow_id", "at")}
                if scoped_client:
                    if ev["client_id"] not in (None, scoped_client):
                        continue
                    if ev["client_id"] is None:
                        payload["workflow_id"] = None  # a firm-wide refresh never names a workflow to a client
                    title, waiting = ev.get("client_title"), ev.get("client_waiting_on")
                else:
                    title, waiting = ev.get("title"), ev.get("waiting_on")
                payload["title"] = title
                payload["waiting_on"] = waiting if title else (current if payload["workflow_id"] else None)
                try:
                    q.put_nowait(payload)
                except asyncio.QueueFull:
                    pass

    async def stream(self, scope: dict) -> AsyncIterator[str]:
        q = self.subscribe(scope)
        try:
            yield ": connected\n\n"
            while True:
                try:
                    payload = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"data: {json.dumps(payload)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            self.unsubscribe(q)


bus = Bus()


def _on_store_change(table: str, op: str, row: dict) -> None:
    topics = TABLE_TOPICS.get(table)
    if not topics:
        return
    client_id = row.get("client_id")
    if client_id is None and row.get("workflow_id"):
        # rows that only name a workflow (the webhook log) belong to that workflow's client, so no other client's
        # stream ever carries them
        client_id = (store.get("workflows", row["workflow_id"]) or {}).get("client_id")
    title = client_title = waiting_on = None
    client_visible = False
    seeded = isinstance(row.get("meta"), dict) and bool(row["meta"].get("seed"))
    if table == "events" and op == "insert" and row.get("kind") in TOAST_KINDS and not seeded:
        # seeded history (re-inserted by Reset demo data) refreshes the views silently: it is not news
        title = row.get("title")
        client_title = row.get("client_title")
        client_visible = bool(row.get("client_visible"))
        waiting_on = row.get("waiting_on")
    bus.publish(list(topics), client_id=client_id, workflow_id=row.get("workflow_id"),
                title=title, client_title=client_title, client_visible=client_visible, waiting_on=waiting_on)


store.on_change(_on_store_change)


def emit(topics: list[str], *, client_id: str | None = None, workflow_id: str | None = None,
         title: str | None = None, type_: str = "data.changed") -> None:
    """Push an explicit refresh hint (for changes that are not store rows, e.g. settings)."""
    bus.publish(topics, client_id=client_id, workflow_id=workflow_id, title=title, type_=type_)


def log_event(*, title: str, workflow_id: str | None = None, client_id: str | None = None,
              actor_type: str = "system", actor: str = "system", kind: str = "system", detail: str = "",
              to_bot: str | None = None, tool: str | None = None, verdict: str | None = None,
              evidence_refs: list[str] | None = None, client_visible: bool = False,
              meta: dict[str, Any] | None = None, client_title: str | None = None, waiting_on: Any = AUTO) -> dict:
    """Append one row to the audit trail / handoff feed (and notify the portals).

    title is the firm's voice; client_title (client-visible events only) is what the client reads. waiting_on is
    whose move it is after the event; by default it comes from the workflow's status as it stands now, so callers
    that log before they move the workflow on pass it explicitly.
    """
    return store.insert("events", {
        "ts": now_iso(),
        "workflow_id": workflow_id,
        "client_id": client_id,
        "actor_type": actor_type,
        "actor": actor,
        "kind": kind,
        "title": title,
        "detail": detail or "",
        "to_bot": to_bot,
        "tool": tool,
        "verdict": verdict,
        "evidence_refs": evidence_refs or [],
        "client_visible": bool(client_visible),
        "meta": meta or {},
        "client_title": (client_title or None) if client_visible else None,
        "waiting_on": waiting_on_for(workflow_id) if waiting_on is AUTO else waiting_on,
    })
