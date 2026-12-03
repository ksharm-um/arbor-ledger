"""Workflow behaviour across the gateway, the engine and the human decisions (simulated bots, fresh demo data per test).

Covers the cross-layer contracts: document statuses (C1), event voice and whose move it is (C2), the demo clock (C3),
the tool gateway and the native watchdog (C4), bank-change verification (C5) and Redirect > Reassign (C6), plus the
workbook's crash safety and the close's answer-during-reconcile race.
"""
from __future__ import annotations

import asyncio
import os
import re
import threading
from datetime import datetime, timedelta

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app import (api_employee, bots, config, decisions, documents, drivers, engine, events, runner, seed, seed_ops, tools,
                 util, views)
from app.config import settings
from app.out import event_out, task_out
from app.store import Store, store
from app import api_public

JORDAN, MAYA = "U-001", "U-002"
ISO_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")


# ───────────────────────── fixtures & helpers ─────────────────────────
@pytest.fixture(autouse=True)
def fresh(tmp_path, monkeypatch):
    """A fresh demo dataset per test; the simulated bots run without pauses; webhooks are not sent."""
    store.path = tmp_path / "t.xlsx"
    store.clear()
    seed.build(store)
    seed_ops.build(store)
    tools.NATIVE_ACTIVITY.clear()
    runner._locks.clear()
    runner._rerun.clear()

    async def no_pause(factor: float = 1.0) -> None:
        return None

    monkeypatch.setattr(drivers, "_pause", no_pause)
    monkeypatch.setattr(runner, "dispatch", lambda workflow_id, event="workflow.resume": None)
    yield
    settings.update(paused_bots=None, system_paused=None)


def user(user_id: str) -> dict:
    return dict(store.get("users", user_id))


def test_hosted_mode_is_shared_but_credentials_stay_server_side(monkeypatch):
    hosted_request = Request({"type": "http", "state": {"ledger_revision": "v1"}})
    for name in ("GROKBOT_WEBHOOK_URL_AP", "GROKBOT_WEBHOOK_URL_CLOSE"):
        monkeypatch.setenv(name, "https://routine.invalid/hook")
    for name in ("GROKBOT_WEBHOOK_KEY_AP", "GROKBOT_WEBHOOK_KEY_CLOSE"):
        monkeypatch.setenv(name, "test-key")
    previous = settings.get("bot_driver")
    try:
        result = api_public.change_demo_mode(hosted_request, {"mode": "native"}, user(MAYA))
        assert result["driver"] == "native" and result["routines_ready"]
        info = api_employee.integrations(hosted_request, user(JORDAN))
        assert info["effective_driver"] == "native" and info["bot_token"] == ""
        with pytest.raises(HTTPException) as refused:
            api_employee.update_integrations({"public_base_url": "https://other.invalid"}, user(JORDAN), hosted_request)
        assert refused.value.status_code == 403
        masked = api_employee.update_integrations({"driver": "sim"}, user(JORDAN), hosted_request)
        assert masked["effective_driver"] == "sim" and masked["bot_token"] == ""
        access = config.routine_access.set(False)
        try:
            with pytest.raises(HTTPException) as private:
                api_public.change_demo_mode(hosted_request, {"mode": "native"}, user(MAYA))
            assert private.value.status_code == 409
        finally:
            config.routine_access.reset(access)
    finally:
        settings.update(bot_driver=previous)


def test_hosted_delivery_waits_for_commit_and_resumes_in_selected_mode(monkeypatch):
    monkeypatch.setenv("GROKBOT_WEBHOOK_URL_AP", "https://routine.invalid/hook")
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://arbor-ledger.vercel.app")
    monkeypatch.setattr(runner, "send_native", lambda *_: pytest.fail("sent before workbook commit"))
    async def in_app(_wf, _routine, _payload):
        return None
    monkeypatch.setattr(runner, "_post_local", in_app)
    previous = settings.get("bot_driver")
    wf = start_bill("S1", go=False)

    async def collect():
        async with runner.finish_in_request(None) as invocation:
            await runner._deliver(wf["id"], "document.uploaded")
        return invocation.native_deliveries

    try:
        settings.update(bot_driver="native")
        first, = asyncio.run(collect())
        settings.update(bot_driver="sim")
        resumed = asyncio.run(collect())
        assert first["brief_url"].startswith("https://arbor-ledger.vercel.app/")
        assert first["connection_profile"] == "vercel"
        assert resumed == []
        assert not store.find("webhook_log", workflow_id=wf["id"])
        assert engine.context(engine.get(wf["id"]))["demo_driver"] == "sim"
        assert not engine.get(wf["id"]).get("lease_owner")
        late = asyncio.run(tools.call_tool("read_document", workflow_id=wf["id"], bot="document_intelligence", via="native"))
        assert not late["ok"]
    finally:
        settings.update(bot_driver=previous)


def test_regular_demo_and_callback_select_the_same_workbook(monkeypatch):
    import httpx
    from starlette.responses import JSONResponse
    from hosted import WorkbookSession

    async def report(workspace, is_new, scope, receive, send):
        response = JSONResponse({"workspace": workspace, "callback": settings.callback_base_url(),
                                 "path": scope["path"], "available": config.routine_access.get()})
        await response(scope, receive, send)

    monkeypatch.setenv("ARBOR_NATIVE_CALLBACK_TOKEN", "test-callback")
    monkeypatch.setenv("ARBOR_ROUTINES_WORKSPACE", "a" * 32)
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://arbor-ledger.vercel.app")
    workspace = "b" * 32
    middleware = object.__new__(WorkbookSession)
    monkeypatch.setattr(middleware, "serve_workspace", report)

    async def check():
        transport = httpx.ASGITransport(app=middleware)
        async with httpx.AsyncClient(transport=transport, base_url="https://arbor-ledger.vercel.app") as client:
            portal = await client.get("/api/meta", headers={"Cookie": "arbor_demo=" + workspace})
            data = portal.json()
            assert data["available"] and data["workspace"] == workspace
            url = data["callback"] + "/api/bot/workflows/WF-2017/brief"
            assert (await client.get(url)).status_code == 401
            bot = await client.get(url, headers={"Authorization": "Bearer test-callback"})
            assert bot.json()["workspace"] == workspace
            assert bot.json()["path"] == "/api/bot/workflows/WF-2017/brief"
    asyncio.run(check())


def run(workflow_id: str) -> dict:
    asyncio.run(runner.run_workflow(workflow_id))
    return engine.get(workflow_id)


def start_bill(sample_id: str, *, go: bool = True) -> dict:
    sample = next(s for s in seed.SAMPLES if s["id"] == sample_id)
    data = documents.sample_path(sample["filename"]).read_bytes()
    doc = documents.save_document("CL-001", sample["filename"], data, "application/pdf", "Maya Okafor", sample_id=sample_id)
    wf = engine.create_ap_workflow("CL-001", doc, "Maya Okafor")
    return run(wf["id"]) if go else wf


def call(workflow_id: str, bot: str, name: str, via: str = "native", **args) -> dict:
    return asyncio.run(tools.call_tool(name, workflow_id=workflow_id, bot=bot, args=args, via=via))


def pending(workflow_id: str, kind: str | None = None) -> list[dict]:
    rows = store.find("approvals", workflow_id=workflow_id, status="pending")
    return [a for a in rows if kind is None or a["kind"] == kind]


def doc_of(wf: dict) -> dict:
    return store.get("documents", engine.get(wf["id"])["context"]["document_id"])


def events_of(workflow_id: str, kind: str | None = None) -> list[dict]:
    rows = sorted(store.find("events", workflow_id=workflow_id), key=lambda e: e["id"])
    return [e for e in rows if kind is None or e["kind"] == kind]


def steps_of(wf: dict) -> dict:
    return {s["key"]: s["status"] for s in engine.get(wf["id"])["steps"]}


def at_authorize(sample_id: str = "S2") -> dict:
    """A bill whose turn is Cash Operations' at authorize (running): pause the bot so the run stops there, then lift it."""
    settings.update(paused_bots=["cash_operations"])
    wf = start_bill(sample_id)
    assert (wf["status"], wf["stage"]) == ("paused", "authorize")
    settings.update(paused_bots=None)
    engine.resume(wf["id"])
    return engine.get(wf["id"])


def extraction_args(wf: dict) -> dict:
    doc = doc_of(wf)
    f = documents.heuristic_extract(doc["text"], doc["filename"])
    keys = ("vendor_name", "invoice_number", "invoice_date", "due_date", "total", "line_items", "remit_to_bank_last4")
    return {"kind": "invoice", **{k: f[k] for k in keys}}


# ───────────────────────── F060: test isolation ─────────────────────────
def test_tests_never_use_backend_data():
    live = (config.BASE_DIR / "data").resolve()
    assert config.DATA_DIR.resolve() != live and live not in config.DATA_DIR.resolve().parents
    assert os.environ["ARBOR_DATA_DIR"] == str(config.DATA_DIR)
    assert config.RUNTIME_SETTINGS_PATH.parent == config.DATA_DIR
    assert not settings.grok_configured() and not settings.native_configured()


# ───────────────────────── F001: the workbook survives a crash mid-write ─────────────────────────
def test_unreadable_workbook_is_restored_from_its_last_good_copy(tmp_path):
    s = Store(tmp_path / "arbor_ledger.xlsx")
    s.insert("clients", {"name": "Kerrytown Coffee Roasters"})
    s.flush()
    assert s.backup_path.name == "arbor_ledger.bak.xlsx" and s.backup_path.read_bytes() == s.path.read_bytes()
    whole = s.path.read_bytes()
    s.path.write_bytes(whole[: len(whole) // 2])  # what a crash or kill in the middle of a rewrite leaves behind
    fresh = Store(s.path)
    seed_ops.ensure_loaded(fresh)
    assert [c["name"] for c in fresh.all("clients")] == ["Kerrytown Coffee Roasters"]
    assert s.path.read_bytes() == whole  # the good copy is back in place
    kept = list(tmp_path.glob("arbor_ledger.unreadable-*.xlsx"))
    assert len(kept) == 1 and kept[0].stat().st_size == len(whole) // 2  # and nothing was thrown away


def test_unreadable_workbook_without_a_good_copy_is_never_overwritten(tmp_path):
    path = tmp_path / "arbor_ledger.xlsx"
    path.write_bytes(b"PK\x03\x04 half a workbook")
    with pytest.raises(seed_ops.WorkbookUnreadable, match="Nothing was overwritten"):
        seed_ops.ensure_loaded(Store(path))
    assert path.read_bytes() == b"PK\x03\x04 half a workbook"


def test_unreadable_last_good_copy_is_kept_before_anything_replaces_it(tmp_path):
    s = Store(tmp_path / "arbor_ledger.xlsx")
    s.backup_path.write_bytes(b"not a workbook either")  # the workbook itself is missing
    with pytest.raises(seed_ops.WorkbookUnreadable):  # a store other than the app's own is never seeded
        seed_ops.ensure_loaded(s)
    kept = list(tmp_path.glob("arbor_ledger.bak.unreadable-*.xlsx"))
    assert len(kept) == 1 and kept[0].read_bytes() == b"not a workbook either"


def test_concurrent_saves_are_serialized(tmp_path):
    s = Store(tmp_path / "arbor_ledger.xlsx")
    for i in range(40):
        s.insert("memory", {"client_id": "CL-001", "note": f"note {i}"})

    def writer() -> None:
        for _ in range(5):
            s._dirty = True
            s.flush()

    threads = [threading.Thread(target=writer) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    for path in (s.path, s.backup_path):
        copy = Store(path)
        copy.load()
        assert len(copy.all("memory")) == 40


# ───────────────────────── F002: the backend calls itself on the port it listens on ─────────────────────────
@pytest.mark.filterwarnings("ignore:Using `httpx` with `starlette.testclient`")  # a third-party notice, not ours
def test_backend_reaches_itself_on_the_port_it_listens_on(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app

    monkeypatch.setattr(settings, "_listen_port", None)
    monkeypatch.setenv("PORT", "8000")
    assert settings.local_base_url() == "http://127.0.0.1:8000"
    client = TestClient(app, base_url="http://127.0.0.1:8123")  # no lifespan: only the middleware runs
    assert client.get("/api/health").status_code == 200
    assert settings.local_base_url() == "http://127.0.0.1:8123"
    assert views.integration_status()["local_base_url"] == "http://127.0.0.1:8123"


# ───────────────────────── C3: the demo clock ─────────────────────────
def test_demo_clock_stamps_the_demo_day():
    assert util.now_iso().startswith("2026-11-30T") and util.today() == "2026-11-30"
    meta = views.meta()
    assert meta["demo_today"] == "2026-11-30" and meta["now"].startswith("2026-11-30T") and meta["today"] == "2026-11-30"
    assert util.nice_date("2026-12-13") == "Dec 13" and util.nice_date("2027-01-05") == "Jan 5, 2027"
    wf = start_bill("S2")
    assert wf["created_at"].startswith("2026-11-30T") and wf["updated_at"].startswith("2026-11-30T")


# ───────────────────────── C1 + C2: Bill to Pay end to end ─────────────────────────
def test_routine_bill_waits_on_the_client_in_both_voices():
    wf = start_bill("S2")
    assert (wf["status"], wf["stage"]) == ("awaiting_client", "authorize")
    assert doc_of(wf)["status"] == "awaiting_authorization"  # C1: not 'extracted' while the client must act

    ask = events_of(wf["id"], "approval")[-1]
    assert ask["title"] == "Asked Maya Okafor to authorize $4,024.00 to Mitten Coffee Importers"
    assert ask["client_title"] == "Payment ready for your authorization: $4,024.00 to Mitten Coffee Importers"
    assert ask["waiting_on"] == "client"
    read = next(e for e in events_of(wf["id"]) if e["client_visible"] and e["kind"] == "status")
    assert read["title"] == "Read the Mitten Coffee Importers invoice MC-5582: $4,024.00, due Dec 13"
    assert read["client_title"] == "We read your invoice from Mitten Coffee Importers: $4,024.00, due Dec 13"

    employee_titles = [e["title"] for e in views.workflow_detail(engine.get(wf["id"]))["events"]]
    client_titles = [e["title"] for e in views.client_activity("CL-001")]
    assert ask["title"] in employee_titles and ask["client_title"] not in employee_titles
    assert ask["client_title"] in client_titles and ask["title"] not in client_titles
    assert event_out(ask)["waiting_on"] == event_out(ask, "client")["waiting_on"] == "client"
    for e in events_of(wf["id"]):
        if e["client_visible"]:
            assert not ISO_DATE.search(f"{e['client_title'] or e['title']} {e['detail']}"), e
    todo = pending(wf["id"], "payment_authorization")[0]
    assert not ISO_DATE.search(f"{todo['title']} {todo['summary']} {todo['impact']} {todo['action']['description']}")


def test_corrected_bill_is_paid_on_the_day_the_client_authorizes():
    wf = start_bill("S1")
    assert (wf["status"], wf["stage"]) == ("awaiting_employee", "review")
    assert doc_of(wf)["status"] == "needs_review"
    flagged = next(e for e in events_of(wf["id"]) if e["client_visible"] and e["kind"] == "status" and "review" in e["title"])
    assert flagged["title"] == "Waiting on Jordan Reyes to review how to book the Great Lakes Restaurant Supply invoice"
    assert flagged["client_title"].startswith("Your controller is reviewing") and flagged["waiting_on"] == "employee"

    review = pending(wf["id"], "journal_entry_review")[0]
    decisions.decide(review["id"], user(JORDAN), {"decision": "correct", "correction": {"account_code": "1500"},
                                                  "note": "Espresso machine is equipment"})
    assert doc_of(wf)["status"] == "needs_review"  # C1: the decision leaves the document alone (no 'extracted')
    reviewed = events_of(wf["id"], "status")[-1]
    assert (reviewed["title"], reviewed["waiting_on"]) == ("Jordan Reyes reviewed the Great Lakes Restaurant Supply invoice", "bots")

    wf = run(wf["id"])
    assert wf["status"] == "awaiting_client" and doc_of(wf)["status"] == "awaiting_authorization"
    payment = wf["context"]["payment"]
    assert payment["pay_date"] == "2026-11-30"  # F025: the simulated payment settles the day it is authorized
    auth = pending(wf["id"], "payment_authorization")[0]
    assert "Nov 30" in auth["impact"] and "Dec 27" not in auth["impact"]

    decisions.decide(auth["id"], user(MAYA), {"decision": "approve"})
    said = events_of(wf["id"], "decision")[-1]
    assert said["title"] == "Maya Okafor authorized $8,450.00 to Great Lakes Restaurant Supply"
    assert said["client_title"] == "You authorized $8,450.00 to Great Lakes Restaurant Supply"
    assert said["waiting_on"] == "bots"

    wf = run(wf["id"])
    bill = store.get("bills", wf["context"]["bill_id"])
    entry = store.get("journal_entries", bill["payment_entry_id"])
    assert doc_of(wf)["status"] == "paid"  # C1
    assert bill["paid_at"].startswith("2026-11-30") and entry["date"] == "2026-11-30"
    handoffs = [e["title"] for e in events_of(wf["id"], "handoff")]
    assert "Cash Operations moved on to paying the bill" in handoffs  # F102: no "Cash Operations handed off to Cash Operations"
    assert not [t for t in handoffs if re.fullmatch(r"(.+) handed off to \1", t)]


def test_declined_payment_is_rejected_everywhere():
    wf = start_bill("S2")
    auth = pending(wf["id"], "payment_authorization")[0]
    decisions.decide(auth["id"], user(MAYA), {"decision": "reject", "note": "Hold until next week"})
    wf = engine.get(wf["id"])
    assert wf["status"] == "rejected" and doc_of(wf)["status"] == "rejected"  # C1: no longer 'extracted' forever
    assert steps_of(wf)["authorize"] == "rejected"  # F053: the stopped step names the outcome, not 'failed'
    declined = events_of(wf["id"], "decision")[-1]
    assert declined["client_title"] == "You declined the payment of $4,024.00 to Mitten Coffee Importers"


def test_upload_that_is_not_a_bill_goes_to_the_accountant():
    doc = documents.save_document("CL-001", "receipt-photo.png", b"\x89PNG\r\n\x1a\n not a real image", "image/png", "Maya Okafor")
    wf = run(engine.create_ap_workflow("CL-001", doc, "Maya Okafor")["id"])
    doc = store.get("documents", doc["id"])
    assert wf["status"] == "completed"
    assert doc["status"] == "needs_review" and doc["kind"] == "unknown"  # C1: never 'processed'
    ext = doc["extracted"]
    assert ext["vendor_name"] is None and ext["invoice_number"] is None and ext["total"] is None
    assert ext["invoice_date"] is None and ext["due_date"] is None and "new_vendor" not in doc["flags"]
    filed = [e for e in events_of(wf["id"]) if e["client_visible"] and e["kind"] == "tool_call"][-1]
    assert filed["client_title"] == "receipt-photo.png is with your accountant: it does not look like a bill"


def test_duplicate_names_the_original_file():
    start_bill("S2")
    second = start_bill("S2")
    doc = doc_of(second)
    assert second["status"] == "rejected" and doc["status"] == "duplicate"
    assert doc["extracted"]["duplicate_of_filename"] == "mitten-green-coffee.pdf"
    stopped = next(e for e in events_of(second["id"], "guardrail") if e["client_visible"])
    assert stopped["client_title"] == "Duplicate of mitten-green-coffee.pdf: not booked or paid twice"
    assert "BILL-" not in stopped["detail"] and "declined" not in stopped["detail"].lower()


# ───────────────────────── C2: live streams per audience ─────────────────────────
def test_live_streams_carry_their_own_voice_and_whose_move_it_is():
    bus = events.Bus()
    staff, client, other = bus.subscribe({}), bus.subscribe({"client_id": "CL-001"}), bus.subscribe({"client_id": "CL-002"})
    bus.publish(["activity"], client_id="CL-001", workflow_id="WF-9001",
                title="Asked Maya Okafor to authorize $4,024.00 to Mitten Coffee Importers",
                client_title="Payment ready for your authorization: $4,024.00 to Mitten Coffee Importers",
                client_visible=True, waiting_on="client")
    bus._flush()
    a, b = staff.get_nowait(), client.get_nowait()
    assert a["title"].startswith("Asked Maya") and b["title"].startswith("Payment ready for your authorization")
    assert a["waiting_on"] == b["waiting_on"] == "client"
    assert other.empty()
    bus.publish(["activity"], client_id="CL-001", title="Flagged for employee review", waiting_on="employee")
    bus._flush()
    assert staff.get_nowait()["title"] == "Flagged for employee review"
    hidden = client.get_nowait()
    assert hidden["title"] is None  # internal titles never reach a client stream


# ───────────────────────── F003 / F005 / F049 / F054 / F105: the close ─────────────────────────
def test_answer_during_reconcile_still_books_every_bank_line(monkeypatch):
    wf = engine.create_close_workflow("CL-001", "2026-11", "Jordan Reyes")
    answered: list[bool] = []

    async def pause(factor: float = 1.0) -> None:  # the client answers the moment the question appears
        now = engine.get(wf["id"])
        if now["stage"] == "reconcile" and not answered:
            for a in pending(wf["id"], "transaction_explanation"):
                answered.append(decisions.decide(a["id"], user(MAYA), {"decision": "approve", "option_id": "opt1"})[1])

    monkeypatch.setattr(drivers, "_pause", pause)
    wf = run(wf["id"])
    assert answered == [False]  # recorded; the reconcile stage carried on instead of jumping ahead
    assert (wf["status"], wf["stage"]) == ("awaiting_employee", "signoff")
    close = store.get("close_periods", wf["context"]["close_id"])
    checks = {c["key"]: c["status"] for c in close["checklist"]}
    assert close["reconciliation"]["difference"] == 0
    assert checks["bank_rec"] == "pass" and checks["uncategorized_txns"] == "pass"
    steps = steps_of(wf)
    assert steps["reconcile"] == "done" and steps["explain"] == "done" and "running" not in steps.values()
    task = engine.task_for(wf["id"], "reconcile")
    assert task["status"] == "completed"
    for txn in store.find("bank_txns", client_id="CL-001"):
        if txn["date"] in ("2026-11-25", "2026-11-28") and txn["description"].startswith(("WOLVERINE", "TILLPOINT")):
            assert txn["status"] == "categorized", txn
    ask = events_of(wf["id"], "approval")[0]
    assert ask["title"] == "Asked Maya Okafor to identify a $1,840.00 payment on Nov 24"
    assert ask["client_title"] == "We need your help identifying a $1,840.00 payment"

    signoff = pending(wf["id"], "close_signoff")[0]
    decisions.decide(signoff["id"], user(JORDAN), {"decision": "approve"})
    assert tools.brief(wf["id"])["bot"] == "controller"  # F105: the Controller publishes first
    early = call(wf["id"], "controller", "handoff", via="sim", to_bot="client_relations", summary="Over to you")
    assert not early["ok"] and early["error"].startswith("Call publish_close_package first")
    wf = run(wf["id"])
    close = store.get("close_periods", wf["context"]["close_id"])
    assert close["status"] == "closed"
    assert not [e for e in close["exceptions"] if e["kind"] == "duplicate" and e["status"] == "open"]  # F054
    handoffs = [e["title"] for e in events_of(wf["id"], "handoff")]
    assert "Controller started publishing the package" in handoffs  # F105: the Controller owns publish
    assert "Controller handed off to Client Relations" in handoffs
    assert "Accounting moved on to proposing the adjusting entries" in handoffs
    assert not [t for t in handoffs if t.startswith(settings.firm_name) or re.fullmatch(r"(.+) handed off to \1", t)]
    assert engine.STAGE_BOT[engine.CLOSE]["publish"] == "controller" and engine.task_for(wf["id"], "publish")["bot"] == "controller"
    closed = next(e for e in events_of(wf["id"]) if e["client_visible"] and e["kind"] == "status" and "books" in e["title"])
    assert closed["title"] == "Closed and locked the November 2026 books"
    assert closed["client_title"] == "Your November 2026 books are closed"


# ───────────────────────── C4: tool gateway, escalate, stage completion ─────────────────────────
def test_stage_completing_call_says_who_acts_next():
    wf = start_bill("S2", go=False)
    assert call(wf["id"], "document_intelligence", "read_document")["ok"]
    out = call(wf["id"], "document_intelligence", "submit_extraction", **extraction_args(wf))
    assert out["ok"] and out["stage_complete"] is True
    assert (out["next_stage"], out["next_bot"]) == ("classify", "accounting")
    assert out["info"] == "Stage extract is complete; the workflow moved to classify (Accounting). No handoff is needed."
    assert out["result"]["stage_complete"] is True
    brief = tools.brief(wf["id"])
    assert (brief["bot"], brief["next_stage"], brief["next_bot"]) == ("accounting", "review", "controller")
    assert "moves on by itself to review (Controller)" in brief["goal"]
    again = call(wf["id"], "document_intelligence", "handoff", to_bot="accounting", summary="Extraction done")
    assert again["ok"] and "No handoff is needed" in again["result"]["info"]  # the closing note of the previous bot


def test_handoff_to_the_wrong_bot_is_refused_and_escalate_stops_the_line():
    wf = at_authorize()
    out = call(wf["id"], "cash_operations", "handoff", to_bot="controller", summary="The bank account does not match")
    assert not out["ok"]
    assert out["error"] == ("Cash Operations can only hand authorize on to Cash Operations. If something is wrong and the "
                            "work must stop, call escalate with the reason.")
    assert engine.get(wf["id"])["status"] == "running"
    early = call(wf["id"], "cash_operations", "handoff", to_bot="cash_operations", summary="Ready to pay")
    assert early["ok"] and early["result"]["stage_complete"] is False  # the right bot, but the stage is not done
    assert "finish it with prepare_payment, request_client_authorization" in early["result"]["info"]
    assert engine.get(wf["id"])["stage"] == "authorize"

    stop = call(wf["id"], "cash_operations", "escalate", reason="Invoice bank ends 2210 but the phone-verified account ends 7731")
    assert stop["ok"] and stop["result"]["escalated"] is True
    wf = engine.get(wf["id"])
    assert wf["status"] == "blocked" and "7731" in wf["error"]
    assert events_of(wf["id"], "guardrail")[-1]["waiting_on"] == "blocked"

    again = call(wf["id"], "controller", "escalate", reason="Same concern")
    assert again["ok"] and again["result"]["info"] == "Already waiting on an employee - nothing more to do."
    # every bot can stop the line, at every stage
    assert set(tools.REGISTRY["escalate"].bots) == set(bots.BOT_IDS)
    assert all("escalate" in names for stages in tools.STAGE_TOOLS.values() for names in stages.values())


def test_escalate_while_waiting_on_the_client_withdraws_the_to_do():
    wf = start_bill("S2")
    out = call(wf["id"], "cash_operations", "escalate", reason="The payee looks wrong")
    assert out["ok"]
    wf = engine.get(wf["id"])
    assert wf["status"] == "blocked" and not pending(wf["id"], "payment_authorization")
    assert doc_of(wf)["status"] == "blocked"  # no longer 'Waiting on you'


def test_read_only_tools_stay_inside_the_bots_own_row():
    wf = start_bill("S2", go=False)
    out = call(wf["id"], "document_intelligence", "compute_report", kind="pnl")
    assert not out["ok"] and out["error"] == "compute_report is outside Document Intelligence's tool scope."


# ───────────────────────── C4: the native watchdog ─────────────────────────
@pytest.fixture
def no_sleep(monkeypatch):
    async def instant(seconds: float) -> None:
        return None

    monkeypatch.setattr(runner.asyncio, "sleep", instant)


def _expire(workflow_id: str, lease: str) -> None:
    past = (datetime.now().astimezone() - timedelta(seconds=5)).isoformat(timespec="seconds")
    engine.touch(workflow_id, driver="native", lease_owner="native", lease_expires_at=past)
    tools.NATIVE_ACTIVITY.setdefault(workflow_id, {"calls": 0})["lease"] = lease


def test_watchdog_hands_over_only_when_grok_bot_never_acted(monkeypatch, no_sleep):
    taken: list[str] = []

    async def in_app(workflow_id: str) -> None:
        taken.append(workflow_id)

    monkeypatch.setattr(runner, "run_workflow", in_app)
    wf = start_bill("S2", go=False)
    _expire(wf["id"], "L1")
    asyncio.run(runner._watch_native(wf["id"], 12, "L1"))
    assert taken == [wf["id"]]
    took = events_of(wf["id"], "webhook")[-1]["title"]
    assert took == "Grok Bot did not act within 12s - the simulation took over"  # F100: names the real runner


def test_watchdog_never_overrides_a_native_bot_that_acted(monkeypatch, no_sleep):
    taken: list[str] = []

    async def in_app(workflow_id: str) -> None:
        taken.append(workflow_id)

    monkeypatch.setattr(runner, "run_workflow", in_app)
    wf = start_bill("S2", go=False)
    tools.NATIVE_ACTIVITY[wf["id"]] = {"calls": 0, "lease": "L2"}
    refused = call(wf["id"], "document_intelligence", "compute_report", kind="pnl")  # a refused call still counts
    assert not refused["ok"]
    _expire(wf["id"], "L2")
    asyncio.run(runner._watch_native(wf["id"], 12, "L2"))
    assert taken == []
    wf = engine.get(wf["id"])
    assert wf["status"] == "blocked" and "Retry" in wf["error"]
    assert events_of(wf["id"], "webhook")[-1]["title"] == "Grok Bot stopped at Extract - waiting for an employee"


def test_watchdog_leaves_an_escalated_workflow_alone(monkeypatch, no_sleep):
    taken: list[str] = []

    async def in_app(workflow_id: str) -> None:
        taken.append(workflow_id)

    wf = at_authorize()
    monkeypatch.setattr(runner, "run_workflow", in_app)
    tools.NATIVE_ACTIVITY[wf["id"]] = {"calls": 0, "lease": "L3"}
    _expire(wf["id"], "L3")
    assert call(wf["id"], "cash_operations", "escalate", reason="Bank account mismatch")["ok"]
    asyncio.run(runner._watch_native(wf["id"], 12, "L3"))
    assert taken == [] and engine.get(wf["id"])["status"] == "blocked"


# ───────────────────────── F012: pause and resume hand native work back ─────────────────────────
def test_resume_after_a_pause_resends_the_webhook(monkeypatch):
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(runner, "dispatch", lambda workflow_id, event="workflow.resume": sent.append((workflow_id, event)))
    wf = start_bill("S2", go=False)
    engine.touch(wf["id"], driver="native", lease_owner="native",
                 lease_expires_at=(datetime.now().astimezone() + timedelta(minutes=5)).isoformat(timespec="seconds"))
    jordan = user(JORDAN)
    assert api_employee.pause_all(user=jordan)["paused_workflows"] == 1
    paused = engine.get(wf["id"])
    assert paused["status"] == "paused" and paused["lease_owner"] is None
    assert tools.brief(wf["id"])["status"] == "wait"
    assert api_employee.resume_all(user=jordan)["resumed_workflows"] == 1
    assert sent == [(wf["id"], "workflow.resumed")] and engine.get(wf["id"])["status"] == "running"

    api_employee.pause_bot("document_intelligence", user=jordan)
    note = events_of(wf["id"], "guardrail")[-1]["detail"]
    assert note == "Document Intelligence is paused in AI Workforce. Resume it to continue."


# ───────────────────────── C5: bank-change verification ─────────────────────────
def test_verified_last_four_must_match_the_invoice():
    wf = start_bill("S3")
    assert wf["status"] == "blocked"
    check = pending(wf["id"], "bank_change_verification")[0]
    jordan = user(JORDAN)
    with pytest.raises(decisions.DecisionError) as wrong:
        decisions.decide(check["id"], jordan, {"decision": "approve", "note": "Called Dana", "verified_last4": "7731"})
    assert str(wrong.value) == ("You verified the account ending 7731, but the invoice pays the account ending 9026. "
                                "Verify the account on the invoice, or reject.")
    with pytest.raises(decisions.DecisionError, match="4 digits"):
        decisions.decide(check["id"], jordan, {"decision": "approve", "note": "Called Dana", "verified_last4": "90a6"})
    assert store.get("approvals", check["id"])["status"] == "pending"
    decisions.decide(check["id"], jordan, {"decision": "approve", "note": "Called Dana on the number on file",
                                           "verified_last4": "9026"})
    bill = store.get("bills", engine.get(wf["id"])["context"]["bill_id"])
    assert store.get("vendors", bill["vendor_id"])["bank_last4"] == "9026"
    assert store.get("approvals", check["id"])["decision"] == {"verified_last4": "9026"}
    assert engine.get(wf["id"])["status"] == "running"


# ───────────────────────── C6: Redirect > Reassign ─────────────────────────
def test_reassign_only_to_a_bot_that_holds_the_steps_tools():
    settings.update(paused_bots=["accounting"])
    wf = start_bill("S2")
    assert (wf["status"], wf["stage"]) == ("paused", "classify")
    task = engine.task_for(wf["id"], "classify")
    assert task_out(task)["eligible_bots"] == ["accounting"]
    with pytest.raises(HTTPException) as refused:
        api_employee.redirect_task(task["id"], {"bot": "client_relations"}, user=user(JORDAN))
    assert refused.value.status_code == 422 and "propose_journal_entry" in refused.value.detail
    overridden = {**engine.get(wf["id"]), "context": {**wf["context"], "step_overrides": {"classify": "client_relations"}}}
    assert "propose_journal_entry" not in tools.stage_tool_names(overridden, "client_relations")  # no borrowed tools
    assert tools.eligible_bots(engine.CLOSE, "publish") == []


# ───────────────────────── F104: answer options must map to sensible accounts ─────────────────────────
def test_explanation_options_are_validated_and_named():
    wf = engine.create_close_workflow("CL-001", "2026-11", "Jordan Reyes")
    assert call(wf["id"], "chief_of_staff", "plan_workflow", via="sim", tasks=[{"bot": "accounting", "task": "Reconcile"}])["ok"]
    txn = next(t for t in store.find("bank_txns", client_id="CL-001") if t["description"] == "ACH DEBIT LAKESHORE EQUIP LEASING")
    bad = call(wf["id"], "accounting", "request_explanation", via="sim", txn_id=txn["id"], question="What was this?",
               options=[{"label": "Equipment lease payment", "account_code": "1000"}])
    assert not bad["ok"] and "1000 Operating Cash" in bad["error"]
    good = call(wf["id"], "accounting", "request_explanation", via="sim", txn_id=txn["id"], question="What was this?",
                options=[{"label": "Equipment lease payment", "account_code": "6550"}])
    assert good["ok"]
    options = store.get("approvals", good["result"]["approval_id"])["options"]
    assert options[0] == {"id": "opt1", "label": "Equipment lease payment", "account_code": "6550",
                          "account_name": "Equipment Lease"}


# ───────────────────────── F010 / F087: employee views ─────────────────────────
def test_client_360_does_not_mark_messages_read():
    from app import comms

    before = comms.unread_count("CL-001", "firm")
    assert before >= 1
    out = api_employee.client("CL-001", user=user(JORDAN))
    assert out["unread_messages"] == before and comms.unread_count("CL-001", "firm") == before


def test_seeded_receipt_request_reads_in_each_voice():
    ask = next(e for e in store.find("events", client_id="CL-001") if e["kind"] == "approval" and e.get("meta", {}).get("seed"))
    assert ask["title"] == "Asked Maya Okafor for a missing receipt: $148.00 on Nov 24"
    assert ask["client_title"] == "We asked you for a missing receipt" and ask["waiting_on"] == "client"
    todo = next(a for a in store.find("approvals", client_id="CL-001") if a["kind"] == "missing_document")
    assert todo["title"] == "Receipt needed: $148.00 on Nov 24"
