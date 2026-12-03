"""Composite read models for the two portals (exact shapes from frontend/src/lib/types.ts)."""
from __future__ import annotations

from datetime import timedelta

from . import accounting, bots, comms, engine, grok, learning
from .config import DRIVER_LABELS, ROUTINES, WORKBOOK_PATH, ai_mode_label, settings
from .documents import doc_out
from .out import (approval_out, business_change_out, client_name, client_out, close_out, connection_out, event_out,
                  firm_invoice_out, memory_out, rule_out, task_out, txn_out, user_out, vendor_out, webhook_out, workflow_out)
from .store import store
from .util import demo_date, money, now_iso, parse_date, period_label, plural, today as demo_today_iso

_BRIEFING: dict | None = None


def ai_mode() -> dict:
    """The AI mode both portals show. When Grok Bot is the driver but the last webhook to a routine failed, the work is
    really being run by the in-app runner: `degraded` is true and the label says so."""
    driver = settings.effective_driver()
    label = ai_mode_label(driver)
    degraded = driver == "native" and any(
        (last := last_native_delivery(key)) is not None and not last.get("ok") for key in ROUTINES)
    if degraded and any((wf.get("context") or {}).get("hosted_delivery") for wf in store.all("workflows")):
        label = "Grok Bot delivery needs attention"
    elif degraded:
        label = f"Grok Bot unreachable ({'Grok API' if settings.grok_configured() else 'simulation'} running)"
    return {"driver": driver, "label": label, "degraded": degraded, "grok_api": settings.grok_configured(),
            "native_bot": settings.native_configured(), "routines_ready": settings.both_routines_ready(),
            "model": str(settings.xai_model)}


def last_native_delivery(key: str) -> dict | None:
    """The latest webhook sent to the routine's Grok Bot URL as it is set now (pings included), or None. Deliveries to
    an earlier URL do not count: after the URL is fixed, its old failures say nothing."""
    url = settings.routine(key)["url"]
    if not url:
        return None
    target = f"Grok Bot routine ({settings.host_of(url) or url})"
    rows = [h for h in store.all("webhook_log") if h.get("direction") == "outbound" and h.get("driver") == "native"
            and h.get("target") == target and _webhook_routine(h) == key]
    return max(rows, key=lambda h: (h.get("ts") or "", h["id"]), default=None)


def meta() -> dict:
    period = str(settings.demo_period)
    day = demo_date()
    return {
        "firm_name": str(settings.firm_name), "tagline": str(settings.tagline), "today": str(settings.demo_today),
        # the demo clock (contract C3): the pinned day, and now = that day plus the real local time of day
        "demo_today": day.isoformat() if day else None, "now": now_iso(),
        "period": period, "period_label": period_label(period), "ai": ai_mode(),
        "demo_users": [user_out(u) for u in store.all("users")], "system_paused": bots.system_paused(),
    }


def _events(pred, limit: int, audience: str = "employee") -> list[dict]:
    rows = [e for e in store.all("events") if pred(e)]
    rows.sort(key=lambda e: (e.get("ts") or "", e["id"]), reverse=True)
    return [event_out(e, audience) for e in rows[:limit]]


def _cutoff(days: int) -> str:
    return (parse_date(str(settings.demo_today)) - timedelta(days=days)).isoformat()


# ───────────────────────── client portal ─────────────────────────
def _booked_as(code: str | None) -> str | None:
    if not code:
        return None
    try:
        acct = accounting.account(str(code))
    except Exception:
        return None
    if str(code) == "1500":
        return "Equipment (an asset) - its cost is spread over its useful life instead of hitting one month's profit"
    kind = {"cogs": "cost of goods sold", "expense": "operating expense", "asset": "asset", "revenue": "income"}.get(acct["type"], acct["type"])
    return f"{acct['name']} ({kind})"


def todo_item(approval: dict) -> dict:
    out = approval_out(approval)
    bill = store.get("bills", out.get("bill_id")) if out.get("bill_id") else None
    doc = store.get("documents", out.get("document_id")) if out.get("document_id") else None
    txn = store.get("bank_txns", out.get("txn_id")) if out.get("txn_id") else None
    return {"approval": out, "bill": accounting.bill_out(bill) if bill else None, "document": doc_out(doc),
            "txn": txn_out(txn), "booked_as": _booked_as(bill.get("category_code")) if bill else None}


def client_todos(client_id: str) -> dict:
    rows = [a for a in store.find("approvals", client_id=client_id, audience="client")]
    pending = sorted([a for a in rows if a["status"] == "pending"],
                     key=lambda a: (a.get("due_date") or "9999", a.get("requested_at") or ""))
    done = sorted([a for a in rows if a["status"] not in ("pending", "superseded")],
                  key=lambda a: a.get("decided_at") or "", reverse=True)
    return {"pending": [todo_item(a) for a in pending], "completed": [todo_item(a) for a in done[:30]]}


def client_activity(client_id: str, limit: int = 40) -> list[dict]:
    return _events(lambda e: e.get("client_id") == client_id and e.get("client_visible"), limit, "client")


def _held_payment_alert(wf: dict) -> dict:
    """A bill held for the firm, named so each one can be told apart: '$1,136.50 to Packline Supply Co. is paused for a
    safety check'. View opens that document (the Documents page opens a workflow id)."""
    ctx = wf.get("context") or {}
    bill = store.get("bills", ctx.get("bill_id")) if ctx.get("bill_id") else None
    doc = store.get("documents", ctx.get("document_id")) if ctx.get("document_id") else None
    vendor = (bill or {}).get("vendor_name")
    what = (f"{money(float(bill.get('amount') or 0))} to {vendor}" if bill and vendor
            else doc["filename"] if doc else "A payment")
    bank_check = any(a.get("kind") == "bank_change_verification"
                     for a in store.find("approvals", workflow_id=wf["id"], status="pending"))
    if bank_check:
        title = f"{what} is paused for a safety check"
        detail = f"We are confirming {vendor or 'the vendor'}'s bank details by phone before anything is paid."
    else:
        title = f"{what} is on hold"
        detail = "Your accountant is looking into it. Nothing is paid until it is sorted out."
    return {"id": f"blocked-{wf['id']}", "severity": "warning", "title": title, "detail": detail,
            "link": f"/client/documents#{wf['id']}"}


def client_alerts(client_id: str, overview: dict, todos: dict) -> list[dict]:
    alerts: list[dict] = []
    if todos["pending"]:
        n = len(todos["pending"])
        alerts.append({"id": "todo", "severity": "warning", "title": f"{n} item{'s' if n != 1 else ''} need{'s' if n == 1 else ''} you",
                       "detail": todos["pending"][0]["approval"]["title"], "link": "/client/todo"})
    for wf in store.find("workflows", client_id=client_id, status="blocked"):
        if wf.get("type") != engine.AP:
            continue  # a held close is covered by the close alert below
        alerts.append(_held_payment_alert(wf))
    if overview.get("ap_due_7d", 0) > overview.get("cash", 0) > 0:
        alerts.append({"id": "cash", "severity": "critical", "title": "Bills due this week are more than the cash on hand",
                       "detail": f"{money(overview['ap_due_7d'])} due in 7 days vs {money(overview['cash'])} in the bank.", "link": "/client/finances"})
    if overview.get("ar_overdue", 0) > 0:
        alerts.append({"id": "ar", "severity": "info", "title": f"{money(overview['ar_overdue'])} of customer invoices are overdue",
                       "detail": "Reminders can go out today - ask Grok to draft them.", "link": "/client/finances"})
    close = store.first("close_periods", client_id=client_id, period=overview.get("period"))
    if close and close.get("status") == "closed":
        alerts.append({"id": "closed", "severity": "success", "title": f"{period_label(close['period'])} books are closed",
                       "detail": f"Signed off by {close.get('signed_off_by')}. Your summary is in Finances.", "link": "/client/finances"})
    elif close and close.get("status") in ("in_progress", "awaiting_signoff"):
        alerts.append({"id": "closing", "severity": "info", "title": f"{period_label(close['period'])} month-end close is in progress",
                       "detail": "The bots are reconciling the bank feed and preparing the package for your controller.", "link": "/client/finances"})
    for conn in store.find("connections", client_id=client_id):
        if conn.get("status") == "needs_attention":
            alerts.append({"id": f"conn-{conn['id']}", "severity": "warning", "title": f"Reconnect {conn['provider']}",
                           "detail": "The connection needs your attention so data keeps flowing.", "link": "/client/connect"})
    return alerts


def client_stats(client_id: str) -> dict:
    cutoff = _cutoff(30)
    docs = sum(1 for d in store.find("documents", client_id=client_id) if str(d.get("uploaded_at") or "")[:10] >= cutoff)
    txns = sum(1 for t in store.find("bank_txns", client_id=client_id)
               if str(t.get("date") or "") >= cutoff and t.get("status") in ("matched", "categorized"))
    done = [w for w in store.find("workflows", client_id=client_id) if w.get("status") == "completed" and w.get("type") == "ap_invoice"]
    touched = {a.get("workflow_id") for a in store.find("approvals", client_id=client_id) if a.get("audience") == "employee"}
    auto = sum(1 for w in done if w["id"] not in touched)
    return {"documents_processed_30d": docs, "transactions_categorized_30d": txns,
            "hours_saved_30d": round((docs * 6 + txns * 1.5) / 60, 1), "auto_rate": round(auto / len(done), 3) if done else 0.0}


def client_home(client_id: str) -> dict:
    client = store.get("clients", client_id)
    overview = accounting.overview(client_id)
    todos = client_todos(client_id)
    active = [w for w in store.find("workflows", client_id=client_id) if w.get("status") in engine.ACTIVE]
    active.sort(key=lambda w: w.get("updated_at") or "", reverse=True)
    meeting = comms.next_meeting(client_id)
    return {
        "client": client_out(client), "overview": overview, "alerts": client_alerts(client_id, overview, todos),
        "todos": todos["pending"][:5], "todo_count": len(todos["pending"]),
        "work_completed": client_activity(client_id, 14), "active_workflows": [workflow_out(w) for w in active[:6]],
        "stats": client_stats(client_id), "unread_messages": comms.unread_count(client_id, "client"),
        "next_meeting": comms.meeting_out(meeting) if meeting else None,
    }


def client_workflow_detail(wf: dict) -> dict:
    ctx = wf.get("context") or {}
    doc = store.get("documents", ctx.get("document_id")) if ctx.get("document_id") else None
    bill = store.get("bills", ctx.get("bill_id")) if ctx.get("bill_id") else None
    todos = [todo_item(a) for a in store.find("approvals", workflow_id=wf["id"], audience="client") if a["status"] == "pending"]
    return {
        "workflow": workflow_out(wf),
        "events": _events(lambda e: e.get("workflow_id") == wf["id"] and e.get("client_visible"), 60, "client"),
        "document": doc_out(doc), "bill": accounting.bill_out(bill) if bill else None, "todos": todos,
    }


def connect_view(client_id: str) -> dict:
    client = store.get("clients", client_id)
    controller = store.get("users", client.get("controller_id")) or {}
    meetings = sorted(store.find("meetings", client_id=client_id), key=lambda m: m.get("start") or "")
    return {
        "client": client_out(client), "controller": user_out(controller),
        "connections": [connection_out(c) for c in store.find("connections", client_id=client_id)],
        "firm_invoices": [firm_invoice_out(f) for f in sorted(store.find("firm_invoices", client_id=client_id),
                                                             key=lambda f: f.get("period") or "", reverse=True)],
        "meetings": [comms.meeting_out(m) for m in meetings],
        "business_changes": [business_change_out(b) for b in sorted(store.find("business_changes", client_id=client_id),
                                                                   key=lambda b: b.get("created_at") or "", reverse=True)],
    }


# ───────────────────────── employee portal ─────────────────────────
def portfolio_row(client: dict) -> dict:
    cid = client["id"]
    overview = accounting.overview(cid)
    wfs = store.find("workflows", client_id=cid)
    pending = [a for a in store.find("approvals", client_id=cid, status="pending")]
    last = max((e.get("ts") or "" for e in store.find("events", client_id=cid)), default="") or None
    return {
        "client": client_out(client), "cash": overview["cash"], "revenue_mtd": overview["revenue_mtd"],
        "net_income_mtd": overview["net_income_mtd"], "gross_margin": overview["gross_margin"],
        "open_workflows": sum(1 for w in wfs if w.get("status") in engine.ACTIVE),
        "pending_decisions": sum(1 for a in pending if a.get("audience") == "employee"),
        "waiting_on_client": sum(1 for a in pending if a.get("audience") == "client"),
        "close_status": overview["close_status"], "close_period": overview["period"], "last_activity_at": last,
        "ar_overdue": overview["ar_overdue"], "ap_due_7d": overview["ap_due_7d"],
    }


def pending_decisions() -> list[dict]:
    rows = [a for a in store.find("approvals", status="pending") if a.get("audience") == "employee"]
    rank = {"D": 0, "B": 1, "C": 2, "A": 3}
    rows.sort(key=lambda a: (rank.get(a.get("guardrail_class"), 9), -(float(a.get("amount") or 0)), a.get("requested_at") or ""))
    return [approval_out(a) for a in rows]


def _briefing_facts() -> dict:
    decisions = pending_decisions()
    decided = {d.get("workflow_id") for d in decisions}  # a blocked workflow with a decision is told once, as the decision
    wfs = store.all("workflows")
    clients = store.all("clients")
    period = str(settings.demo_period)
    not_started = [c["name"] for c in clients if not store.first("close_periods", client_id=c["id"], period=period)]
    overdue = []
    for c in clients:
        ar = accounting.ar_view(c["id"])
        if ar.get("overdue"):
            overdue.append((c["name"], ar["overdue"]))
    return {
        "today": str(settings.demo_today), "decisions": [{"title": d["title"], "client": d["client_name"], "class": d["guardrail_class"]} for d in decisions[:6]],
        "decision_count": len(decisions),
        "blocked": [w["title"] for w in wfs if w.get("status") in ("blocked", "failed", "paused") and w["id"] not in decided],
        "waiting_on_clients": sum(1 for w in wfs if w.get("status") == "awaiting_client"),
        "in_flight": sum(1 for w in wfs if w.get("status") in ("running", "queued")),
        "close_not_started": not_started, "period_label": period_label(period),
        "overdue_receivables": [{"client": n, "amount": a} for n, a in sorted(overdue, key=lambda x: -x[1])],
        "rules_awaiting_approval": sum(1 for r in store.all("rules") if r.get("status") == "proposed"),
    }


def _simulated_briefing(facts: dict) -> dict:
    n = facts["decision_count"]
    headline = (f"{n} decision{'s' if n != 1 else ''} need{'s' if n == 1 else ''} you" if n else "Nothing is waiting on you") + \
               (f"; {plural(len(facts['blocked']), 'workflow')} blocked" if facts["blocked"] else "") + "."
    bullets = []
    for d in facts["decisions"][:3]:
        bullets.append(f"[{d['class']}] {d['client']}: {d['title']}")
    if facts["blocked"]:
        bullets.append("Blocked: " + "; ".join(facts["blocked"][:3]))
    if facts["close_not_started"]:
        bullets.append(f"{facts['period_label']} close not started for: " + ", ".join(facts["close_not_started"]) + ".")
    if facts["waiting_on_clients"]:
        bullets.append(f"{plural(facts['waiting_on_clients'], 'workflow')} {'is' if facts['waiting_on_clients'] == 1 else 'are'} waiting on a client.")
    if facts["overdue_receivables"]:
        top = facts["overdue_receivables"][0]
        bullets.append(f"Largest overdue receivables: {top['client']} ({money(top['amount'])}).")
    if facts["rules_awaiting_approval"]:
        bullets.append(f"{plural(facts['rules_awaiting_approval'], 'proposed rule')} {'awaits' if facts['rules_awaiting_approval'] == 1 else 'await'} your approval in Knowledge & Learning.")
    if not bullets:
        bullets.append("All workflows are moving. No exceptions were raised overnight.")
    return {"generated_at": now_iso(), "headline": headline, "bullets": bullets[:6], "mode": "simulated"}


async def briefing(force: bool = False) -> dict:
    """Morning briefing for the controller (Grok-written when a key is configured)."""
    global _BRIEFING
    if _BRIEFING and not force:
        return _BRIEFING
    facts = _briefing_facts()
    result = _simulated_briefing(facts)
    if force and grok.grok_configured():
        try:
            import json

            text = await grok.complete_text(
                bots.system_prompt("chief_of_staff") + "\n\nWrite the controller's morning briefing from the JSON facts only. "
                "Reply as JSON: {\"headline\": str (max 14 words), \"bullets\": [3-5 short strings, most urgent first]}. "
                "Use only the facts given.",
                json.dumps(facts, default=str), max_output_tokens=500)
            start, end = text.find("{"), text.rfind("}")
            data = json.loads(text[start:end + 1])
            bullets = [str(b) for b in data.get("bullets") or [] if str(b).strip()][:6]
            if data.get("headline") and bullets:
                result = {"generated_at": now_iso(), "headline": str(data["headline"]), "bullets": bullets, "mode": "grok_api"}
        except Exception as exc:
            print(f"[briefing] Grok briefing failed, using computed briefing: {exc!r}")
    _BRIEFING = result
    return result


def reset_briefing() -> None:
    global _BRIEFING
    _BRIEFING = None


async def command_center() -> dict:
    wfs = store.all("workflows")
    decisions = pending_decisions()
    today = demo_today_iso()
    touched ={a.get("workflow_id") for a in store.all("approvals") if a.get("audience") == "employee"}
    metrics = learning.metrics()
    blocked = [w for w in wfs if w.get("status") in ("blocked", "failed", "paused")]
    active = [w for w in wfs if w.get("status") in ("running", "queued", "awaiting_client", "awaiting_employee")]
    for group in (blocked, active):
        group.sort(key=lambda w: w.get("updated_at") or "", reverse=True)
    return {
        "briefing": await briefing(),
        "stats": {
            "pending_decisions": len(decisions), "active_workflows": sum(1 for w in wfs if w.get("status") in engine.ACTIVE),
            "blocked": len(blocked), "waiting_on_clients": sum(1 for w in wfs if w.get("status") == "awaiting_client"),
            "auto_completed_today": sum(1 for w in wfs if w.get("status") == "completed" and str(w.get("updated_at") or "")[:10] == today
                                        and w["id"] not in touched),
            "clients": len(store.all("clients")), "hours_saved_30d": metrics["hours_saved_30d"], "auto_rate": metrics["auto_rate"],
        },
        "decisions": decisions, "blocked": [workflow_out(w) for w in blocked], "active": [workflow_out(w) for w in active[:8]],
        "portfolio": [portfolio_row(c) for c in store.all("clients")],
        "recent_activity": _events(lambda e: True, 30),
    }


def client_360(client_id: str) -> dict:
    client = store.get("clients", client_id)
    recent = lambda rows, key, n: sorted(rows, key=lambda r: str(r.get(key) or ""), reverse=True)[:n]  # noqa: E731
    return {
        "client": client_out(client), "overview": accounting.overview(client_id),
        "connections": [connection_out(c) for c in store.find("connections", client_id=client_id)],
        "vendors": [vendor_out(v) for v in sorted(store.find("vendors", client_id=client_id), key=lambda v: v["name"])],
        "bills": [accounting.bill_out(b) for b in recent(store.find("bills", client_id=client_id), "invoice_date", 80)],
        "invoices": [accounting.invoice_out(i) for i in recent(store.find("invoices", client_id=client_id), "issue_date", 80)],
        "documents": [doc_out(d) for d in recent(store.find("documents", client_id=client_id), "uploaded_at", 60)],
        "workflows": [workflow_out(w) for w in recent(store.find("workflows", client_id=client_id), "updated_at", 40)],
        "approvals": [approval_out(a) for a in recent(store.find("approvals", client_id=client_id), "requested_at", 40)],
        "rules": [rule_out(r) for r in store.all("rules") if r.get("client_id") == client_id or r.get("scope") == "firm"],
        "memory": [memory_out(m) for m in recent(store.find("memory", client_id=client_id), "created_at", 50)],
        "messages": [comms.message_out(m) for m in comms.thread(client_id)],
        "unread_messages": comms.unread_count(client_id, "firm"),
        "activity": _events(lambda e: e.get("client_id") == client_id, 80),
        "bank_txns": [txn_out(t) for t in recent(store.find("bank_txns", client_id=client_id), "date", 120)],
        "close_periods": [close_out(c) for c in recent(store.find("close_periods", client_id=client_id), "period", 12)],
        "business_changes": [business_change_out(b) for b in recent(store.find("business_changes", client_id=client_id), "created_at", 20)],
        "meetings": [comms.meeting_out(m) for m in sorted(store.find("meetings", client_id=client_id), key=lambda m: m.get("start") or "")],
    }


def workflow_detail(wf: dict) -> dict:
    ctx = wf.get("context") or {}
    doc = store.get("documents", ctx.get("document_id")) if ctx.get("document_id") else None
    bill = store.get("bills", ctx.get("bill_id")) if ctx.get("bill_id") else None
    vendor = store.get("vendors", bill.get("vendor_id")) if bill and bill.get("vendor_id") else None
    entries = sorted(store.find("journal_entries", workflow_id=wf["id"]), key=lambda e: e.get("created_at") or "", reverse=True)
    close = store.get("close_periods", ctx.get("close_id")) if ctx.get("close_id") else None
    rule = store.get("rules", ctx.get("rule_id")) if ctx.get("rule_id") else None
    approvals = sorted(store.find("approvals", workflow_id=wf["id"]), key=lambda a: a.get("requested_at") or "", reverse=True)
    hooks = sorted(store.find("webhook_log", workflow_id=wf["id"]), key=lambda h: (h.get("ts") or "", h["id"]), reverse=True)
    tasks = sorted(store.find("tasks", workflow_id=wf["id"]), key=lambda t: t["id"])
    return {
        "workflow": workflow_out(wf), "tasks": [task_out(t) for t in tasks],
        "events": _events(lambda e: e.get("workflow_id") == wf["id"], 200),
        "approvals": [approval_out(a) for a in approvals], "document": doc_out(doc),
        "bill": accounting.bill_out(bill) if bill else None, "vendor": vendor_out(vendor),
        "journal_entries": [accounting.entry_out(e) for e in entries], "close": close_out(close), "rule": rule_out(rule),
        "webhooks": [webhook_out(h) for h in hooks[:60]],
    }


def approval_detail(approval: dict) -> dict:
    out = approval_out(approval)
    wf = store.get("workflows", approval.get("workflow_id")) if approval.get("workflow_id") else None
    ctx = (wf or {}).get("context") or {}
    payload = (approval.get("action") or {}).get("payload") or {}
    doc = store.get("documents", out.get("document_id") or ctx.get("document_id"))
    bill = store.get("bills", out.get("bill_id") or ctx.get("bill_id"))
    entry = store.get("journal_entries", out.get("entry_id")) if out.get("entry_id") else None
    txn = store.get("bank_txns", out.get("txn_id")) if out.get("txn_id") else None
    rule = store.get("rules", out.get("rule_id")) if out.get("rule_id") else None
    vendor = store.get("vendors", payload.get("vendor_id") or (bill or {}).get("vendor_id"))
    close = store.get("close_periods", payload.get("close_id") or ctx.get("close_id"))
    entries = [store.get("journal_entries", i) for i in payload.get("entry_ids") or []]
    return {
        "approval": out, "workflow": workflow_out(wf) if wf else None, "document": doc_out(doc),
        "bill": accounting.bill_out(bill) if bill else None, "entry": accounting.entry_out(entry) if entry else None,
        "txn": txn_out(txn), "rule": rule_out(rule), "vendor": vendor_out(vendor), "close": close_out(close),
        "entries": [accounting.entry_out(e) for e in entries if e],
    }


def search(q: str) -> list[dict]:
    needle = q.strip().lower()
    if len(needle) < 2:
        return []
    out: list[dict] = []

    def hit(*values) -> bool:
        return any(needle in str(v or "").lower() for v in values)

    for c in store.all("clients"):
        if hit(c["name"], c.get("owner_name"), c.get("industry"), c["id"]):
            out.append({"type": "client", "id": c["id"], "title": c["name"], "subtitle": f"{c.get('industry')} - {c.get('owner_name')}",
                        "link": f"/employee/clients/{c['id']}"})
    for w in sorted(store.all("workflows"), key=lambda w: w.get("updated_at") or "", reverse=True):
        if hit(w["id"], w.get("title")):
            out.append({"type": "workflow", "id": w["id"], "title": w.get("title") or w["id"],
                        "subtitle": f"{w['id']} - {client_name(w['client_id'])} - {w.get('status')}", "link": f"/employee/workflows/{w['id']}"})
    for d in store.all("documents"):
        if hit(d["id"], d.get("filename"), (d.get("extracted") or {}).get("vendor_name")):
            link = f"/employee/workflows/{d['workflow_id']}" if d.get("workflow_id") else f"/employee/clients/{d['client_id']}"
            out.append({"type": "document", "id": d["id"], "title": d.get("filename") or d["id"],
                        "subtitle": f"{d['id']} - {client_name(d['client_id'])} - {d.get('status')}", "link": link})
    for b in store.all("bills"):
        if hit(b["id"], b.get("vendor_name"), b.get("invoice_number")):
            link = f"/employee/workflows/{b['workflow_id']}" if b.get("workflow_id") else f"/employee/clients/{b['client_id']}"
            out.append({"type": "bill", "id": b["id"], "title": f"{b.get('vendor_name')} {b.get('invoice_number')}",
                        "subtitle": f"{money(float(b.get('amount') or 0))} - {b.get('status')} - {client_name(b['client_id'])}", "link": link})
    for v in store.all("vendors"):
        if hit(v["name"]):
            out.append({"type": "vendor", "id": v["id"], "title": v["name"], "subtitle": f"Vendor of {client_name(v['client_id'])}",
                        "link": f"/employee/clients/{v['client_id']}"})
    for r in store.all("rules"):
        if hit(r["id"], r.get("title")):
            out.append({"type": "rule", "id": r["id"], "title": r.get("title") or r["id"],
                        "subtitle": f"{r['id']} - {r.get('status')} - v{r.get('version')}", "link": "/employee/knowledge"})
    return out[:24]


def _webhook_routine(h: dict) -> str | None:
    """Which routine a webhook log row belongs to: its own record, else the type of the workflow it carried."""
    if h.get("routine"):
        return str(h["routine"])
    wf = store.get("workflows", h.get("workflow_id")) if h.get("workflow_id") else None
    return (wf or {}).get("type")


def integration_status() -> dict:
    routines = []
    for key, label in ROUTINES.items():
        conf = settings.routine(key)
        last = last_native_delivery(key)
        routines.append({"key": key, "label": label, "webhook_url_set": bool(conf["url"]),
                         "webhook_host": settings.host_of(conf["url"]) if conf["url"] else None, "key_set": bool(conf["secret"]),
                         "last_status": int(last["status_code"]) if last and last.get("status_code") not in (None, "") else None,
                         "last_at": last.get("ts") if last else None,
                         # the outcome even when there was no HTTP status (a refused connection): ok, and why not
                         "last_ok": bool(last.get("ok")) if last else None, "last_detail": (last.get("detail") or None) if last else None})
    token = str(settings.bot_api_token)
    effective = settings.effective_driver()
    base = settings.external_base_url()
    return {
        "driver": str(settings.bot_driver or "auto").lower(), "effective_driver": effective, "effective_label": DRIVER_LABELS[effective],
        "xai": {"configured": settings.grok_configured(), "model": str(settings.xai_model), "base_url": str(settings.xai_base_url),
                "last_ok_at": grok.STATE.get("last_ok_at"), "last_error": grok.STATE.get("last_error")},
        "grokbot": {"routines": routines, "native_timeout_seconds": int(settings.native_timeout_seconds)},
        "public_base_url": settings.get("public_base_url") or None,
        "bot_token_preview": f"{token[:6]}...{token[-3:]}", "bot_token": token, "mcp_url": f"{base}/mcp",
        "tools_url": f"{base}/api/bot/tools", "local_base_url": settings.local_base_url(),
        "local_runner_url": f"{settings.local_base_url()}/api/routines/{{routine}}/webhook",
        "system_paused": bots.system_paused(), "workbook_path": str(WORKBOOK_PATH),
    }
