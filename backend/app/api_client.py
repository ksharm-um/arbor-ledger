"""Client portal backend (business owner): see, ask, provide, approve.

Every route is scoped to the signed-in user's own client. Uploading a document fires the
Bill-to-Pay webhook that starts workflow 1.
"""
from __future__ import annotations

import re

from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile

from . import accounting, closing, comms, decisions, documents, engine, runner, views
from .auth import client_user
from .config import settings
from .documents import doc_out
from .events import log_event
from .out import business_change_out, close_out, connection_out, firm_invoice_out, workflow_out
from .store import store
from .util import money, now_iso, period_bounds

router = APIRouter(prefix="/api/client")
MAX_UPLOAD = 20 * 1024 * 1024


def _cid(user: dict) -> str:
    return user["client_id"]


def _owned(table: str, row_id: str, user: dict, what: str) -> dict:
    row = store.get(table, row_id)
    if not row or row.get("client_id") != _cid(user):
        raise HTTPException(status_code=404, detail=f"{what} not found")
    return row


# ───────────────────────── home ─────────────────────────
@router.get("/home")
def home(user: dict = Depends(client_user)) -> dict:
    return views.client_home(_cid(user))


@router.get("/activity")
def activity(user: dict = Depends(client_user)) -> list[dict]:
    return views.client_activity(_cid(user), 40)


# ───────────────────────── to-do ─────────────────────────
@router.get("/todos")
def todos(user: dict = Depends(client_user)) -> dict:
    return views.client_todos(_cid(user))


@router.post("/todos/{approval_id}/decide")
async def decide_todo(approval_id: str, payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    approval = _owned("approvals", approval_id, user, "To-do")
    try:
        approval, resume = decisions.decide(approval_id, user, payload)
    except decisions.DecisionError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    if resume and approval.get("workflow_id"):
        runner.dispatch(approval["workflow_id"], "approval.decided")
    return views.todo_item(approval)


@router.post("/todos/{approval_id}/upload")
async def upload_for_todo(approval_id: str, file: UploadFile = File(...), user: dict = Depends(client_user)) -> dict:
    _owned("approvals", approval_id, user, "To-do")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="The file is empty")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(status_code=413, detail="Files up to 20 MB are supported")
    try:
        approval = decisions.complete_missing_document(approval_id, user, file.filename or "upload", data, file.content_type)
    except decisions.DecisionError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return views.todo_item(approval)


# ───────────────────────── finances ─────────────────────────
@router.get("/finances/overview")
def overview(user: dict = Depends(client_user)) -> dict:
    return accounting.overview(_cid(user))


@router.get("/finances/periods")
def periods(user: dict = Depends(client_user)) -> list[dict]:
    return accounting.periods(_cid(user))


@router.get("/finances/pnl")
def pnl(period: str | None = None, user: dict = Depends(client_user)) -> dict:
    return accounting.pnl(_cid(user), period)


@router.get("/finances/balance-sheet")
def balance_sheet(as_of: str | None = None, user: dict = Depends(client_user)) -> dict:
    return accounting.balance_sheet(_cid(user), as_of)


@router.get("/finances/cash-flow")
def cash_flow(period: str | None = None, user: dict = Depends(client_user)) -> dict:
    return accounting.cash_flow(_cid(user), period)


@router.get("/finances/ar")
def ar(user: dict = Depends(client_user)) -> dict:
    return accounting.ar_view(_cid(user))


@router.get("/finances/ap")
def ap(user: dict = Depends(client_user)) -> dict:
    return accounting.ap_view(_cid(user))


@router.get("/finances/accounts/{code}/ledger")
def account_ledger(code: str, period: str | None = None, user: dict = Depends(client_user)) -> list[dict]:
    try:
        if code == "3900":  # computed "current year earnings" line has no ledger of its own
            return []
        return accounting.account_ledger(_cid(user), code, period)
    except accounting.AccountingError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/finances/close")
def close_package(period: str | None = None, user: dict = Depends(client_user)) -> dict | None:
    row = closing.close_row(_cid(user), period or str(settings.demo_period))
    if not row:
        return None
    out = close_out(row)
    if out["status"] != "closed":  # the client only sees the package once a person signed it off
        out.update(package=None, commentary=None, checklist=[], exceptions=[], variances=[], adjusting_entry_ids=[])
    return out


# ───────────────────────── documents (workflow 1 trigger) ─────────────────────────
async def _start_bill_to_pay(user: dict, filename: str, data: bytes, mime: str | None, sample_id: str | None = None) -> dict:
    doc = documents.save_document(_cid(user), filename, data, mime, user["name"], sample_id=sample_id)
    wf = engine.create_ap_workflow(_cid(user), doc, user["name"])
    runner.dispatch(wf["id"], "document.uploaded")  # webhook -> Grok Bot routine (or the in-app Grok runner)
    return {"document": doc_out(store.get("documents", doc["id"])), "workflow": workflow_out(engine.get(wf["id"]))}


@router.get("/documents")
def list_documents(user: dict = Depends(client_user)) -> list[dict]:
    rows = sorted(store.find("documents", client_id=_cid(user)), key=lambda d: d.get("uploaded_at") or "", reverse=True)
    return [doc_out(d) for d in rows]


@router.get("/documents/samples")
def samples(user: dict = Depends(client_user)) -> list[dict]:
    from . import seed

    return [{k: s[k] for k in ("id", "title", "description", "filename", "vendor", "amount", "scenario")} for s in seed.SAMPLES]


@router.post("/documents/upload")
async def upload(file: UploadFile = File(...), user: dict = Depends(client_user)) -> dict:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="The file is empty")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(status_code=413, detail="Files up to 20 MB are supported")
    return await _start_bill_to_pay(user, file.filename or "upload", data, file.content_type)


@router.post("/documents/sample")
async def upload_sample(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    from . import seed

    sample = next((s for s in seed.SAMPLES if s["id"] == payload.get("sample_id")), None)
    if not sample:
        raise HTTPException(status_code=404, detail="Unknown sample")
    path = documents.sample_path(sample["filename"])
    if not path.exists():
        seed.write_samples()
    return await _start_bill_to_pay(user, sample["filename"], path.read_bytes(), "application/pdf", sample_id=sample["id"])


@router.get("/documents/{doc_id}")
def document(doc_id: str, user: dict = Depends(client_user)) -> dict:
    doc = _owned("documents", doc_id, user, "Document")
    wf = store.get("workflows", doc.get("workflow_id")) if doc.get("workflow_id") else None
    return {"document": doc_out(doc), "workflow": views.client_workflow_detail(wf) if wf else None}


@router.get("/workflows")
def workflows(user: dict = Depends(client_user)) -> list[dict]:
    rows = sorted(store.find("workflows", client_id=_cid(user)), key=lambda w: w.get("updated_at") or "", reverse=True)
    return [workflow_out(w) for w in rows[:60]]


@router.get("/workflows/{workflow_id}")
def workflow(workflow_id: str, user: dict = Depends(client_user)) -> dict:
    return views.client_workflow_detail(_owned("workflows", workflow_id, user, "Workflow"))


# ───────────────────────── connect ─────────────────────────
@router.get("/connect")
def connect(user: dict = Depends(client_user)) -> dict:
    return views.connect_view(_cid(user))


@router.get("/messages")
def messages(user: dict = Depends(client_user)) -> list[dict]:
    rows = [comms.message_out(m) for m in comms.thread(_cid(user))]
    comms.mark_read(_cid(user), "client")
    return rows


@router.post("/messages")
async def send_message(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    body = str(payload.get("body") or "").strip()
    if not body:
        raise HTTPException(status_code=422, detail="Write a message first")
    message = comms.post_message(_cid(user), "client", user["name"], body[:4000])
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="message",
              title=f"New message from {user['name']}", detail=body[:240])
    reply = None
    try:  # Client Relations answers routine questions right away; anything sensitive is left to the controller
        from . import assistant

        answer = await assistant.chat("client", user, [{"role": "user", "content": body}], page="/client/connect")
        text = str(answer.get("reply") or "").strip()
        if text:
            reply = comms.post_message(_cid(user), "bot", "client_relations", text)
    except Exception as exc:
        print(f"[client] instant reply failed: {exc!r}")
    return {"message": comms.message_out(message), "reply": comms.message_out(reply) if reply else None}


@router.get("/meetings/slots")
def meeting_slots(user: dict = Depends(client_user)) -> list[dict]:
    return comms.available_slots(_cid(user))


@router.post("/meetings")
def book_meeting(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    try:
        row = comms.book_meeting(_cid(user), str(payload.get("start") or ""), str(payload.get("topic") or ""), user["name"])
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return comms.meeting_out(row)


@router.post("/meetings/{meeting_id}/cancel")
def cancel_meeting(meeting_id: str, user: dict = Depends(client_user)) -> dict:
    _owned("meetings", meeting_id, user, "Meeting")
    return comms.meeting_out(comms.cancel_meeting(meeting_id, user["name"]))


@router.post("/business-changes")
def business_change(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    kind = str(payload.get("type") or "").strip()
    details = str(payload.get("details") or "").strip()
    if not kind or not details:
        raise HTTPException(status_code=422, detail="Tell us what changed and a few details")
    row = store.insert("business_changes", {
        "client_id": _cid(user), "type": kind[:80], "details": details[:2000],
        "effective_date": payload.get("effective_date") or None, "status": "received", "created_at": now_iso(),
        "created_by": user["name"]})
    comms.post_message(_cid(user), "client", user["name"], f"Business change - {kind}: {details}", kind="request")
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="message",
              title=f"{user['name']} reported a business change: {kind}", client_title=f"You reported a business change: {kind}",
              detail=details[:240], client_visible=True)
    return business_change_out(row)


@router.post("/billing/{invoice_id}/pay")
def pay_firm_invoice(invoice_id: str, user: dict = Depends(client_user)) -> dict:
    row = _owned("firm_invoices", invoice_id, user, "Invoice")
    if row.get("status") == "paid":
        raise HTTPException(status_code=409, detail="This invoice is already paid")
    row = store.update("firm_invoices", invoice_id, status="paid", paid_at=now_iso())
    paid = f"{settings.firm_name} invoice {invoice_id}: {money(float(row['amount']))}"
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="payment",
              title=f"{user['name']} paid {paid}", client_title=f"You paid {paid}",
              detail="Simulated payment - no real money moved.", client_visible=True)
    return firm_invoice_out(row)


@router.post("/connections/{connection_id}/connect")
def connect_account(connection_id: str, user: dict = Depends(client_user)) -> dict:
    row = _owned("connections", connection_id, user, "Connection")
    # the status says what was wrong; a label from older data that still names the problem drops it once fixed
    label = re.sub(r"\s+-\s+sign-in expired$", "", str(row.get("label") or ""), flags=re.IGNORECASE)
    row = store.update("connections", connection_id, status="connected", last_sync=now_iso(), label=label)
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="status",
              title=f"{user['name']} connected {row['provider']}", client_title=f"You connected {row['provider']}",
              detail="Simulated connection.", client_visible=True)
    setup = [dict(s) for s in (store.get("clients", _cid(user)).get("setup") or [])]
    if row.get("kind") == "billing":
        for step in setup:
            if "billing" in step.get("key", "") or "billing" in step.get("label", "").lower():
                step["done"] = True
        store.update("clients", _cid(user), setup=setup)
    return connection_out(row)


@router.post("/connections/{connection_id}/disconnect")
def disconnect_account(connection_id: str, user: dict = Depends(client_user)) -> dict:
    row = _owned("connections", connection_id, user, "Connection")
    row = store.update("connections", connection_id, status="disconnected")
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="status",
              title=f"{user['name']} disconnected {row['provider']}", client_title=f"You disconnected {row['provider']}",
              client_visible=True)
    return connection_out(row)


FEED = [("TILLPOINT *KERRYTOWN COFFEE DEPOSIT", 1948.20), ("TILLPOINT *KERRYTOWN COFFEE DEPOSIT", 2104.75),
        ("WOLVERINE P&L AUTOPAY", -88.14), ("TILLPOINT *KERRYTOWN COFFEE DEPOSIT", 1765.30)]


@router.post("/connections/{connection_id}/sync")
def sync_account(connection_id: str, user: dict = Depends(client_user)) -> dict:
    """Pull the mock CSV bank feed. New transactions wait for the next reconciliation."""
    row = _owned("connections", connection_id, user, "Connection")
    if row.get("status") != "connected":
        raise HTTPException(status_code=409, detail="Connect this account before syncing")
    added = 0
    if row.get("kind") == "bank" and _cid(user) == "CL-001":
        date = closing.posting_date(_cid(user), str(settings.demo_today))
        existing = [t for t in store.find("bank_txns", client_id=_cid(user), source="bank_feed_sync")]
        for description, amount in FEED[len(existing):len(existing) + 2]:
            store.insert("bank_txns", {
                "client_id": _cid(user), "date": date, "period": date[:7], "description": description, "amount": amount,
                "account": f"{row['provider']} {row['label']}".strip(), "status": "unmatched", "matched_entry_id": None,
                "suggested_account": None, "explanation": None, "source": "bank_feed_sync"})
            added += 1
    row = store.update("connections", connection_id, last_sync=now_iso())
    synced = f"{row['provider']}: {added} new transaction{'s' if added != 1 else ''}"
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="status",
              title=f"{user['name']} synced {synced}", client_title=f"You synced {synced}",
              detail="Mock bank feed." if added else "Already up to date.", client_visible=True)
    return {"connection": connection_out(row), "new_transactions": added}


@router.post("/setup/{key}/complete")
def complete_setup(key: str, user: dict = Depends(client_user)) -> list[dict]:
    client = store.get("clients", _cid(user))
    setup = [dict(s) for s in client.get("setup") or []]
    if not any(s.get("key") == key for s in setup):
        raise HTTPException(status_code=404, detail="Unknown setup step")
    for step in setup:
        if step.get("key") == key:
            step["done"] = True
    store.update("clients", _cid(user), setup=setup)
    return setup


@router.post("/callback-request")
def callback_request(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    reason = str(payload.get("reason") or "").strip()
    if not reason:
        raise HTTPException(status_code=422, detail="Tell us briefly what the call is about")
    message = comms.post_message(_cid(user), "client", user["name"], f"Please call me back: {reason}", kind="request")
    log_event(client_id=_cid(user), actor_type="client", actor=user["name"], kind="message",
              title=f"Callback requested by {user['name']}", client_title="You asked for a callback",
              detail=reason[:240], client_visible=True)
    return comms.message_out(message)


# ───────────────────────── Grok ─────────────────────────
@router.post("/assistant/chat")
async def chat(payload: dict = Body(default={}), user: dict = Depends(client_user)) -> dict:
    from . import assistant

    return await assistant.chat("client", user, payload.get("messages") or [], page=payload.get("page"))
