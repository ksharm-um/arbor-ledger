"""API hardening and the words people read (simulated bots, fresh demo data per test).

Covers the second backend pass: bad input answered with 4xx instead of 500 (tokens, integrations, close periods, MCP),
the webhook log, workbook downloads, live-stream scoping, and the copy the portals show (review reasons, bill
descriptions, held payments, the briefing, the plain-English summary, meetings, policies, receipts).
"""
from __future__ import annotations

import asyncio
import io
import threading
import zipfile

import pytest
from fastapi import HTTPException
from openpyxl import load_workbook

from app import (accounting, api_client, api_employee, bots, comms, decisions, documents, drivers, engine, events, runner,
                 seed, seed_ops, tools, views)
from app.auth import make_token
from app.config import settings
from app.documents import doc_out
from app.store import store

JORDAN, MAYA, MARCUS = "U-001", "U-002", "U-005"
quiet_testclient = pytest.mark.filterwarnings("ignore:Using `httpx` with `starlette.testclient`")  # third-party notice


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
    settings.update(paused_bots=None, system_paused=None, public_base_url=None, grokbot_ap_invoice_url=None,
                    grokbot_ap_invoice_key=None, bot_driver=None)


@pytest.fixture
def api():
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app, base_url="http://127.0.0.1:8124")  # no lifespan: the fixture's store is the data


def user(user_id: str) -> dict:
    return dict(store.get("users", user_id))


def auth(user_id: str) -> dict:
    return {"Authorization": f"Bearer {make_token(user_id)}"}


def bot_headers() -> dict:
    return {"Authorization": f"Bearer {settings.bot_api_token}"}


def run(workflow_id: str) -> dict:
    asyncio.run(runner.run_workflow(workflow_id))
    return engine.get(workflow_id)


def start_bill(sample_id: str, *, go: bool = True, client_id: str = "CL-001", by: str = "Maya Okafor") -> dict:
    sample = next(s for s in seed.SAMPLES if s["id"] == sample_id)
    data = documents.sample_path(sample["filename"]).read_bytes()
    doc = documents.save_document(client_id, sample["filename"], data, "application/pdf", by, sample_id=sample_id)
    wf = engine.create_ap_workflow(client_id, doc, by)
    return run(wf["id"]) if go else wf


def upload(filename: str, data: bytes, mime: str, *, go: bool = True) -> dict:
    doc = documents.save_document("CL-001", filename, data, mime, "Maya Okafor")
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


def close_at_client_question() -> dict:
    wf = run(engine.create_close_workflow("CL-001", "2026-11", "Jordan Reyes")["id"])
    assert (wf["status"], wf["stage"]) == ("awaiting_client", "explain")
    return wf


# ───────────────────────── F015: a strange token is refused, never a 500 ─────────────────────────
@quiet_testclient
def test_non_ascii_tokens_are_refused_not_crashed(api):
    assert api.get("/api/bot/tools", headers={"Authorization": b"Bearer arb_\xc3\xa9"}).status_code == 401
    assert api.get("/api/client/home", headers={"Authorization": b"Bearer abc.\xc3\xa9"}).status_code == 401
    assert api.get("/api/auth/me?token=abc.%C3%A9").status_code == 401
    assert api.get("/api/client/home", headers=auth(MAYA)).status_code == 200  # a real token still works


# ───────────────────────── F016 / F017: what live streams carry ─────────────────────────
def _drain_bus() -> None:
    events.bus._flush()  # nothing is subscribed yet: whatever the fixture's seeding queued is dropped


def test_client_streams_never_name_another_clients_workflow():
    marcus_wf = start_bill("S2", go=False, client_id="CL-002", by="Marcus Bell")
    _drain_bus()
    maya, marcus, staff = (events.bus.subscribe({"client_id": "CL-001"}), events.bus.subscribe({"client_id": "CL-002"}),
                           events.bus.subscribe({}))
    try:
        store.insert("webhook_log", {"ts": "2026-11-30T10:00:00-05:00", "direction": "outbound", "event": "document.uploaded",
                                     "target": "In-app routine runner", "status_code": 200, "ok": True, "latency_ms": 3,
                                     "workflow_id": marcus_wf["id"], "detail": "Run started", "driver": "sim"})
        events.emit(["activity"], workflow_id="WF-9999")  # a firm-wide refresh: client streams get it without the id
        events.bus._flush()
        got_maya = [maya.get_nowait() for _ in range(maya.qsize())]
        got_marcus = [marcus.get_nowait() for _ in range(marcus.qsize())]
        assert got_maya and all(p["workflow_id"] is None and p["client_id"] in (None, "CL-001") for p in got_maya)
        assert any(p["workflow_id"] == marcus_wf["id"] for p in got_marcus)
        got_staff = [staff.get_nowait() for _ in range(staff.qsize())]
        assert {p["workflow_id"] for p in got_staff} == {marcus_wf["id"], "WF-9999"}  # the firm sees every id
    finally:
        for q in (maya, marcus, staff):
            events.bus.unsubscribe(q)


def test_restored_seed_history_is_not_announced():
    _drain_bus()
    maya = events.bus.subscribe({"client_id": "CL-001"})
    try:
        row = {"ts": "2026-11-24T16:20:00-05:00", "workflow_id": None, "client_id": "CL-001", "actor_type": "bot",
               "actor": "client_relations", "kind": "approval", "title": "Asked Maya Okafor for a missing receipt",
               "client_title": "We asked you for a missing receipt", "detail": "", "client_visible": True,
               "evidence_refs": [], "waiting_on": "client"}
        store.insert("events", {**row, "meta": {"seed": True}})  # what Reset demo data re-inserts
        events.bus._flush()
        assert [p["title"] for p in [maya.get_nowait() for _ in range(maya.qsize())]] == [None]  # refresh, no toast
        store.insert("events", {**row, "meta": {}})  # the same request made now is news
        events.bus._flush()
        assert [p["title"] for p in [maya.get_nowait() for _ in range(maya.qsize())]] == ["We asked you for a missing receipt"]
    finally:
        events.bus.unsubscribe(maya)


# ───────────────────────── F022: integrations take only well-formed settings ─────────────────────────
def test_integrations_refuse_malformed_routines_and_urls_without_a_host():
    jordan = user(JORDAN)
    for body in ({"routines": "ap_invoice"}, {"routines": [None]}, {"routines": ["ap_invoice"]}):
        with pytest.raises(HTTPException) as bad:
            api_employee.update_integrations(body, user=jordan)
        assert bad.value.status_code == 422 and "list of objects" in bad.value.detail
    for url in ("https://", "http://hooks.example/x", "https://:443/x"):
        with pytest.raises(HTTPException) as bad:
            api_employee.update_integrations({"routines": [{"key": "ap_invoice", "webhook_url": url}]}, user=jordan)
        assert bad.value.status_code == 422 and "https://" in bad.value.detail
    for url in ("ftp://x", "http://", "https://"):
        with pytest.raises(HTTPException) as bad:
            api_employee.update_integrations({"public_base_url": url}, user=jordan)
        assert bad.value.detail == "Enter a full http:// or https:// URL"
    assert settings.routine("ap_invoice")["url"] == "" and not settings.get("public_base_url")  # nothing was saved
    ok = api_employee.update_integrations({"public_base_url": "http://tunnel.example",
                                           "routines": [{"key": "ap_invoice", "webhook_url": "https://hooks.example/run"}]},
                                          user=jordan)
    assert ok["public_base_url"] == "http://tunnel.example" and ok["grokbot"]["routines"][0]["webhook_host"] == "hooks.example"


# ───────────────────────── F030: only a month that has ended can be closed ─────────────────────────
def test_close_start_takes_only_a_finished_month():
    jordan = user(JORDAN)

    def start(period: str) -> dict:
        return asyncio.run(api_employee.start_close({"client_id": "CL-002", "period": period}, user=jordan))

    for period in ("garbage", "2030-13", "2026-1", "2026-00"):
        with pytest.raises(HTTPException) as bad:
            start(period)
        assert bad.value.status_code == 422 and bad.value.detail.startswith("period must be YYYY-MM")
    for period, month in (("2026-12", "December 2026"), ("2027-05", "May 2027")):
        with pytest.raises(HTTPException) as bad:
            start(period)
        assert bad.value.status_code == 422
        assert bad.value.detail == f"{month} has not ended yet. November 2026 is the latest month that can be closed."
    assert not store.find("close_periods", client_id="CL-002", period="2026-12")
    assert start("2026-11")["type"] == engine.CLOSE


# ───────────────────────── F059: MCP answers bad params with a JSON-RPC error ─────────────────────────
@quiet_testclient
def test_mcp_bad_params_get_a_json_rpc_error(api):
    for params in (["x"], {"name": "get_brief", "arguments": "WF-2017"}, {"name": "get_brief", "arguments": [1, 2]},
                   {"arguments": {}}):
        r = api.post("/mcp", headers=bot_headers(), json={"jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": params})
        assert r.status_code == 200 and r.json()["error"]["code"] == -32602, params
    r = api.post("/mcp", headers=bot_headers(), json=[{"jsonrpc": "2.0", "id": 1, "method": "ping"},
                                                      {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": ["x"]}])
    assert r.status_code == 200
    assert [m.get("result") is not None for m in r.json()] == [True, False] and r.json()[1]["error"]["code"] == -32602
    listed = api.post("/mcp", headers=bot_headers(), json={"jsonrpc": "2.0", "id": 3, "method": "tools/list"})
    assert listed.status_code == 200 and listed.json()["result"]["tools"]  # good messages are unchanged


# ───────────────────────── F074: the webhook log says what the caller got ─────────────────────────
@quiet_testclient
def test_tool_calls_are_logged_with_the_status_the_caller_got(api):
    r = api.post("/api/bot/tools/read_document", headers=bot_headers(),
                 json={"workflow_id": "WF-9999", "bot": "document_intelligence", "args": {}})
    assert r.status_code == 404 and r.json()["detail"] == "Unknown workflow WF-9999"
    unknown = store.all("webhook_log")[-1]
    assert (unknown["status_code"], unknown["ok"], unknown["event"]) == (404, False, "tool.read_document")
    assert "WF-9999" in unknown["detail"]

    wf = start_bill("S2", go=False)
    r = api.post("/api/bot/tools/propose_journal_entry", headers=bot_headers(),
                 json={"workflow_id": wf["id"], "bot": "accounting", "args": {"account_code": "6500", "rationale": "x"}})
    assert r.status_code == 200 and r.json()["ok"] is False
    refused = store.all("webhook_log")[-1]
    assert (refused["status_code"], refused["ok"]) == (200, False)  # answered 200, refused - never logged as 422
    assert refused["detail"].startswith("Refused: It is Document Intelligence's turn")
    r = api.post("/api/bot/tools/read_document", headers=bot_headers(),
                 json={"workflow_id": wf["id"], "bot": "document_intelligence", "args": {}})
    done = store.all("webhook_log")[-1]
    assert r.json()["ok"] and (done["status_code"], done["ok"]) == (200, True) and not done["detail"].startswith("Refused")


# ───────────────────────── F029: the workbook download is always a whole workbook ─────────────────────────
@quiet_testclient
def test_workbook_download_is_whole_while_the_store_is_written(api):
    stop = threading.Event()

    def churn() -> None:  # a writer that keeps changing and saving the store, like busy bots
        while not stop.is_set():
            row = store.insert("memory", {"client_id": "CL-001", "kind": "context", "note": "x" * 400, "created_by": "t",
                                          "created_at": "2026-11-30T10:00:00-05:00"})
            store.delete("memory", row["id"])
            store.flush()

    writer = threading.Thread(target=churn, daemon=True)
    writer.start()
    try:
        for _ in range(6):
            r = api.get("/api/employee/admin/workbook", params={"token": make_token(JORDAN)})
            assert r.status_code == 200 and r.headers["content-disposition"] == 'attachment; filename="arbor_ledger.xlsx"'
            assert zipfile.ZipFile(io.BytesIO(r.content)).testzip() is None
            book = load_workbook(io.BytesIO(r.content), read_only=True)
            assert {"clients", "journal_entries", "general_ledger"} <= set(book.sheetnames)
            book.close()
    finally:
        stop.set()
        writer.join(timeout=10)


# ───────────────────────── F031 / F040: extraction ─────────────────────────
def test_an_invoice_needs_a_total_above_zero():
    memo = b"STAFF MEMO\nPlease keep the back door locked after 6pm.\n"
    wf = upload("memo2.txt", memo, "text/plain", go=False)
    assert call(wf["id"], "document_intelligence", "read_document")["ok"]
    zero = call(wf["id"], "document_intelligence", "submit_extraction", vendor_name="Staff Memo", total=0, kind="invoice")
    assert not zero["ok"]
    assert zero["error"] == 'An invoice needs a total above $0.00. If this document is not a bill, submit kind "other".'
    assert engine.get(wf["id"])["stage"] == "extract" and not store.find("bills", workflow_id=wf["id"])
    filed = call(wf["id"], "document_intelligence", "submit_extraction", vendor_name="Staff Memo", total=0, kind="other")
    assert filed["ok"] and engine.get(wf["id"])["status"] == "completed" and doc_of(wf)["status"] == "needs_review"


def test_a_file_that_is_not_a_bill_keeps_no_invoice_placeholders():
    for name, data, mime in (("bank-statement.csv", b"date,description,amount\n2026-11-02,COFFEE BEANS,12.00\n", "text/csv"),
                             ("receipt-photo.png", b"\x89PNG\r\n\x1a\n not a real image", "image/png")):
        wf = upload(name, data, mime)
        doc = doc_of(wf)
        assert (wf["status"], doc["status"]) == ("completed", "needs_review"), name
        x = doc["extracted"]
        assert x["vendor_name"] is None and x["invoice_number"] is None and x["total"] is None and x["due_date"] is None
        assert x["line_items"] == [] and x["field_confidence"] == {} and x["remit_to_bank_last4"] is None
        assert not set(x["source_snippets"]) - {"injection"} and doc["flags"] == []


# ───────────────────────── F065 / F072: the bill says what it is for ─────────────────────────
def test_bill_description_covers_every_line():
    wf = start_bill("S2")
    bill = store.get("bills", wf["context"]["bill_id"])
    assert bill["description"] == "Ethiopia Guji G1 - 60kg bag + 1 more"
    entry = store.get("journal_entries", bill["entry_id"])
    assert "Ethiopia Guji G1 - 60kg bag + 1 more" in entry["memo"]
    assert entry["lines"][0]["memo"] == "Ethiopia Guji G1 - 60kg bag + 1 more"
    assert pending(wf["id"], "payment_authorization")  # still the client's move, as before


# ───────────────────────── F021 / F070 / F071: review reasons read as sentences ─────────────────────────
def test_review_reasons_read_as_sentences():
    wf = start_bill("S1")
    flagged = next(e for e in events_of(wf["id"], "guardrail") if e["title"] == "Flagged for employee review")
    assert ".;" not in flagged["detail"]
    assert flagged["detail"].startswith("$8,450.00 is at or above the $2,500.00 capitalization threshold but is proposed "
                                        "as an expense. No approved rule covers this vendor and amount.")
    review = next(s for s in engine.get(wf["id"])["steps"] if s["key"] == "review")
    assert review["summary"].startswith("Flagged for the controller's judgment: ") and ".;" not in review["summary"]
    package = pending(wf["id"], "journal_entry_review")[0]
    assert len(package["summary"].split("; ")) == 3  # the package keeps one reason per item (the portal lists them)


# ───────────────────────── F032: a duplicate is named by its file, never a raw bill id ─────────────────────────
def test_duplicate_outcome_names_the_original_file():
    start_bill("S2")
    second = start_bill("S2")
    assert second["status"] == "rejected"
    summary = second["context"]["summary"]
    assert summary.startswith("Duplicate of mitten-green-coffee.pdf (Mitten Coffee Importers MC-5582, $4,024.00)")
    extract = next(s for s in second["steps"] if s["key"] == "extract")
    for text in (summary, extract["summary"], events_of(second["id"], "status")[-1]["detail"]):
        assert "BILL-" not in text and "declined" not in text.lower()


# ───────────────────────── F026: a requested receipt is tagged in words ─────────────────────────
def test_requested_receipt_is_tagged_in_words_and_linked_to_its_bank_line():
    todo = next(a for a in store.find("approvals", client_id="CL-001") if a["kind"] == "missing_document")
    decisions.complete_missing_document(todo["id"], user(MAYA), "receipt.png", b"\x89PNG\r\n\x1a\nfake", "image/png")
    doc = store.get("documents", store.get("approvals", todo["id"])["action"]["payload"]["document_id"])
    assert doc["flags"] == ["requested_receipt"] and (doc["kind"], doc["status"]) == ("receipt", "processed")
    assert doc_out(doc)["txn_id"] == todo["action"]["payload"]["txn_id"]


# ───────────────────────── F027: a reconnected account no longer names its old problem ─────────────────────────
def test_reconnected_account_drops_the_old_problem_from_its_label():
    dock = store.first("connections", client_id="CL-001", provider="InvoiceDock")
    assert (dock["label"], dock["status"]) == ("Wholesale invoicing", "needs_attention")  # the status carries it
    store.update("connections", dock["id"], label="Wholesale invoicing - sign-in expired")  # an older dataset
    out = api_client.connect_account(dock["id"], user=user(MAYA))
    assert (out["status"], out["label"]) == ("connected", "Wholesale invoicing")


# ───────────────────────── F038: runway only when cash is really falling ─────────────────────────
def test_runway_is_left_out_when_cash_only_drifts():
    paid = 8450.00 + 4024.00 + 3200.00  # the standard demo payments (S1, S2, S4) all leave the bank on Nov 30
    accounting.create_entry("CL-001", "2026-11-30", "Demo payments", [
        {"account_code": "2000", "debit": paid, "credit": 0}, {"account_code": "1000", "debit": 0, "credit": paid}],
        status="posted", source_type="payment", created_by="cash_operations", approved_by="Maya Okafor")
    ov = accounting.overview("CL-001")
    three_months = ov["cash"] - accounting.cash_balance("CL-001", "2026-08-31")
    assert -three_months / 3 < accounting.MATERIAL_BURN * ov["cash"]  # cash fell, but by well under 2% a month
    assert ov["runway_months"] is None  # was "about 146.0 months of runway"
    hvac = accounting.overview("CL-002")
    assert hvac["runway_months"] is not None and 0 < hvac["runway_months"] <= 50  # a real burn still has a runway


# ───────────────────────── F067 / F073: the summary of a closed month ─────────────────────────
def test_closed_month_is_told_in_the_past_and_bills_waiting_for_the_client_are_not_approved():
    before = accounting.overview("CL-001")["plain_english"]
    assert before[0].startswith("Sales so far in November are $")
    close = store.first("close_periods", client_id="CL-001", period="2026-11") or store.insert(
        "close_periods", {"client_id": "CL-001", "period": "2026-11"})
    store.update("close_periods", close["id"], status="closed")
    bill = next(b for b in store.find("bills", client_id="CL-001") if b["status"] == "approved")
    store.update("bills", bill["id"], status="awaiting_authorization")
    lines = accounting.overview("CL-001")["plain_english"]
    assert lines[0].startswith("Sales in November were $") and "so far" not in " ".join(lines)
    assert any(line.startswith("After all costs you were ahead by") for line in lines)
    assert not any("is not closed yet" in line for line in lines)
    ap = accounting.ap_view("CL-001")
    waiting = sum(b["amount"] for b in ap["bills"] if b["status"] == "awaiting_authorization")
    approved = sum(b["amount"] for b in ap["bills"] if b["status"] == "approved")
    assert (f"You have {accounting.money(ap['total'])} in open bills: {accounting.money(approved)} approved to pay and "
            f"{accounting.money(waiting)} waiting for your OK.") in " ".join(lines)


# ───────────────────────── F039 / F044 / F045: held payments, the briefing, the queue ─────────────────────────
def test_each_held_payment_is_named_and_opens_its_own_document():
    wf = start_bill("S3")
    assert wf["status"] == "blocked"
    held = [a for a in views.client_home("CL-001")["alerts"] if a["id"].startswith("blocked-")]
    assert held == [{"id": f"blocked-{wf['id']}", "severity": "warning",
                     "title": "$1,136.50 to Packline Supply Co. is paused for a safety check",
                     "detail": "We are confirming Packline Supply Co.'s bank details by phone before anything is paid.",
                     "link": f"/client/documents#{wf['id']}"}]


def test_briefing_tells_a_blocked_decision_once():
    start_bill("S3")
    facts = views._briefing_facts()
    assert facts["decision_count"] == 1 and facts["blocked"] == []
    brief = views._simulated_briefing(facts)
    assert brief["headline"] == "1 decision needs you."
    assert not [b for b in brief["bullets"] if b.startswith("Blocked:")]


def test_queue_counts_only_work_a_bot_can_start():
    start_bill("S3")  # blocked on a person: its later steps are not anyone's queue yet
    assert bots.bot_out("cash_operations")["queue_depth"] == 0 and bots.bot_out("learning")["queue_depth"] == 0
    running = start_bill("S2", go=False)  # in flight: the steps after extract are queued work
    assert engine.get(running["id"])["status"] == "running"
    assert bots.bot_out("accounting")["queue_depth"] == 1 and bots.bot_out("cash_operations")["queue_depth"] == 2


# ───────────────────────── F058: the AI mode says when Grok Bot is unreachable ─────────────────────────
def test_ai_mode_says_when_grok_bot_is_unreachable():
    settings.update(bot_driver="auto", grokbot_ap_invoice_url="https://127.0.0.1:9/hook", grokbot_ap_invoice_key="k-ap")
    assert views.ai_mode()["label"] == "Grok Bot routines" and views.ai_mode()["degraded"] is False
    wf = start_bill("S2", go=False)
    assert asyncio.run(runner._post_native(wf, "ap_invoice", runner.payload_for(wf, "document.uploaded"))) is False
    mode = views.ai_mode()
    assert (mode["driver"], mode["degraded"], mode["label"]) == ("native", True, "Grok Bot unreachable (simulation running)")
    routine = views.integration_status()["grokbot"]["routines"][0]
    assert routine["last_status"] is None and routine["last_ok"] is False and "ConnectError" in routine["last_detail"]
    settings.update(grokbot_ap_invoice_url="https://hooks.example/run")  # a new URL: the old failures say nothing about it
    assert views.ai_mode()["degraded"] is False and views.integration_status()["grokbot"]["routines"][0]["last_ok"] is None


# ───────────────────────── F066: a booked call is titled once ─────────────────────────
def test_booked_call_names_the_person_and_the_topic_once():
    slot = comms.available_slots("CL-001")[0]
    row = comms.book_meeting("CL-001", slot["start"], "Monthly review - Wholesale pricing for Q1", "Maya Okafor")
    assert (row["title"], row["with_name"], row["topic"]) == ("Call with Jordan Reyes", "Jordan Reyes",
                                                              "Monthly review - Wholesale pricing for Q1")
    booked = [e for e in store.find("events", client_id="CL-001") if e["kind"] == "message"][-1]
    assert booked["title"] == "Meeting booked with Jordan Reyes: Monthly review - Wholesale pricing for Q1"
    assert booked["client_title"] == "You booked a call with Jordan Reyes: Monthly review - Wholesale pricing for Q1"


# ───────────────────────── F069 / F075: client input cites a client-input policy ─────────────────────────
def test_client_questions_cite_the_client_input_policy():
    wf = close_at_client_question()
    ask = pending(wf["id"], "transaction_explanation")[0]
    assert ask["guardrail_class"] == "C" and ask["policy"] == "POL-C3 Client input on unexplained items"
    receipt = next(a for a in store.find("approvals", client_id="CL-001") if a["kind"] == "missing_document")
    assert receipt["policy"].startswith("POL-C3 ")
    store.delete("policies", "POL-C3")  # a workbook saved before the policy existed gets it when it is loaded
    assert seed.add_missing_policies(store) == ["POL-C3"] and store.get("policies", "POL-C3")["klass"] == "C"
    assert seed.add_missing_policies(store) == []


# ───────────────────────── F068: the client's own answer, in both voices ─────────────────────────
def test_unrecognized_transaction_names_the_client_to_the_firm_and_says_you_to_her():
    wf = close_at_client_question()
    ask = pending(wf["id"], "transaction_explanation")[0]
    decisions.decide(ask["id"], user(MAYA), {"decision": "reject", "note": "I do not know this"})
    said = events_of(wf["id"], "guardrail")[-1]
    assert said["title"] == "Maya Okafor does not recognize a $1,840.00 bank transaction - escalated to the controller"
    assert said["client_title"].startswith("You did not recognize")  # the portal does not toast her own action back


# ───────────────────────── F024: one paused bot is not an emergency pause ─────────────────────────
def test_a_paused_bot_is_named_and_only_the_system_pause_is_an_emergency():
    wf = start_bill("S2", go=False)
    settings.update(paused_bots=["document_intelligence"])
    refused = call(wf["id"], "document_intelligence", "submit_extraction", vendor_name="Mitten", total=10, kind="invoice")
    assert refused["error"] == ("Document Intelligence is paused by an employee in AI Workforce: it may not start new "
                                "work until it is resumed.")
    assert tools.brief(wf["id"])["goal"].startswith("Document Intelligence is paused by an employee")
    settings.update(paused_bots=None, system_paused=True)
    again = call(wf["id"], "document_intelligence", "submit_extraction", vendor_name="Mitten", total=10, kind="invoice")
    assert again["error"].startswith("Emergency pause is on")
    settings.update(system_paused=None, paused_bots=["document_intelligence"])
    api_employee.pause_bot("document_intelligence", user=user(JORDAN))  # the running workflow now waits as 'paused'
    assert engine.get(wf["id"])["status"] == "paused"
    goal = tools.brief(wf["id"])["goal"]
    assert goal.startswith("Document Intelligence is paused by an employee") and "decision" not in goal
