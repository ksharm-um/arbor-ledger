"""Row -> API shape serializers (the shapes in frontend/src/lib/types.ts)."""
from __future__ import annotations

from . import bots
from .config import DRIVER_LABELS
from .store import store
from .util import period_label

WF_TYPE_LABELS = {"ap_invoice": "Bill to Pay", "month_end_close": "Month-end Close"}
WF_STATUS_LABELS = {
    "queued": "Queued", "running": "Bots working", "awaiting_employee": "Needs accountant",
    "awaiting_client": "Waiting on client", "blocked": "Blocked", "paused": "Paused", "completed": "Completed",
    "failed": "Failed", "rejected": "Rejected", "cancelled": "Cancelled",
}
ALLOWED_DECISIONS = {
    "journal_entry_review": ["approve", "correct", "return", "reject"],
    "payment_authorization": ["approve", "reject"],
    "bank_change_verification": ["approve", "reject"],
    "transaction_explanation": ["approve", "reject"],
    "close_signoff": ["approve", "return"],
    "learning_rule": ["approve", "reject"],
    "missing_document": ["approve", "reject"],
}


def client_name(client_id: str | None) -> str:
    row = store.get("clients", client_id)
    return row["name"] if row else ""


def user_out(row: dict) -> dict:
    return {
        "id": row["id"], "name": row.get("name") or "", "email": row.get("email") or "", "role": row.get("role"),
        "title": row.get("title") or "", "client_id": row.get("client_id"),
        "initials": row.get("initials") or "".join(p[0] for p in (row.get("name") or "?").split()[:2]).upper(),
        "phone": row.get("phone"),
    }


def client_out(row: dict) -> dict:
    controller = store.get("users", row.get("controller_id")) or {}
    return {
        "id": row["id"], "name": row.get("name") or "", "industry": row.get("industry") or "",
        "city": row.get("city") or "", "owner_name": row.get("owner_name") or "",
        "owner_email": row.get("owner_email") or "", "phone": row.get("phone") or "",
        "engagement": row.get("engagement") or [], "controller_id": row.get("controller_id") or "",
        "controller_name": controller.get("name") or "", "controller_email": controller.get("email") or "",
        "controller_phone": controller.get("phone") or "", "controller_title": controller.get("title") or "Controller",
        "monthly_fee": float(row.get("monthly_fee") or 0), "onboarded_at": row.get("onboarded_at") or "",
        "status": row.get("status") or "active", "health": row.get("health") or "good",
        "fiscal_year_end": row.get("fiscal_year_end") or "12-31", "setup": row.get("setup") or [],
    }


def connection_out(row: dict) -> dict:
    return {k: row.get(k) for k in ("id", "client_id", "kind", "provider", "label", "status", "last_sync")}


def vendor_out(row: dict | None) -> dict | None:
    if not row:
        return None
    return {
        "id": row["id"], "client_id": row["client_id"], "name": row.get("name") or "",
        "category_hint": row.get("category_hint"), "default_account": _s(row.get("default_account")),
        "bank_last4": _s(row.get("bank_last4")), "bank_verified": bool(row.get("bank_verified")),
        "w9_on_file": bool(row.get("w9_on_file")), "payment_terms": row.get("payment_terms"),
        "phone": row.get("phone"), "email": row.get("email"), "notes": row.get("notes"),
    }


def _s(value) -> str | None:
    """Excel may hand numeric-looking strings back as numbers; normalise codes / last4 to str."""
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value)


def txn_out(row: dict | None) -> dict | None:
    if not row:
        return None
    return {
        "id": row["id"], "client_id": row["client_id"], "date": row.get("date"), "period": row.get("period") or str(row.get("date"))[:7],
        "description": row.get("description") or "", "amount": float(row.get("amount") or 0),
        "account": row.get("account") or "", "status": row.get("status") or "unmatched",
        "matched_entry_id": row.get("matched_entry_id"), "suggested_account": _s(row.get("suggested_account")),
        "explanation": row.get("explanation"), "source": row.get("source") or "bank_feed",
    }


def workflow_out(row: dict) -> dict:
    steps = row.get("steps") or []
    overrides = (row.get("context") or {}).get("step_overrides") or {}
    done = sum(1 for s in steps if s.get("status") in ("done", "skipped"))
    status = row.get("status") or "queued"
    stage = row.get("stage") or ""
    stage_label = next((s["label"] for s in steps if s["key"] == stage), "Wrap-up" if stage == "wrapup" else stage.title())
    waiting = "employee" if status == "awaiting_employee" else "client" if status == "awaiting_client" else None
    pending = None
    for a in store.find("approvals", workflow_id=row["id"], status="pending"):
        pending = a["id"]
        if status == "blocked" and a.get("audience") == "employee":
            waiting = "employee"
        break
    driver = row.get("driver") or "sim"
    return {
        "id": row["id"], "type": row.get("type"), "type_label": WF_TYPE_LABELS.get(row.get("type"), row.get("type")),
        "client_id": row.get("client_id"), "client_name": client_name(row.get("client_id")),
        "title": row.get("title") or "", "status": status, "status_label": WF_STATUS_LABELS.get(status, status),
        "stage": stage, "stage_label": stage_label,
        "steps": [{
            "key": s["key"], "label": s["label"], "actor": overrides.get(s["key"], s["actor"]), "status": s.get("status") or "pending",
            "started_at": s.get("started_at"), "finished_at": s.get("finished_at"), "summary": s.get("summary"),
            "waiting_on": s.get("waiting_on"),
        } for s in steps],
        "created_at": row.get("created_at"), "updated_at": row.get("updated_at"), "created_by": row.get("created_by") or "",
        "subject_type": row.get("subject_type") or "document", "subject_id": row.get("subject_id"),
        "amount": float(row["amount"]) if row.get("amount") not in (None, "") else None,
        "risk": row.get("risk") or "low", "driver": driver, "driver_label": DRIVER_LABELS.get(driver, driver),
        "waiting_on": waiting, "pending_approval_id": pending, "error": row.get("error"),
        "progress": round(done / len(steps), 3) if steps else 0.0,
    }


def task_out(row: dict | None) -> dict | None:
    if not row:
        return None
    from .tools import eligible_bots  # late import: tools imports this module

    wf = store.get("workflows", row.get("workflow_id")) or {}
    return {
        "id": row["id"], "workflow_id": row.get("workflow_id"), "client_id": row.get("client_id"),
        "client_name": client_name(row.get("client_id")), "bot": row.get("bot"), "stage": row.get("stage") or "",
        "title": row.get("title") or "", "status": row.get("status") or "queued",
        "parent_task_id": row.get("parent_task_id"), "attempts": int(row.get("attempts") or 0),
        "lease_expires_at": row.get("lease_expires_at"), "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"), "result_summary": row.get("result_summary"),
        "instruction": row.get("instruction"),
        # Redirect > Reassign (contract C6): the bots that hold every tool this step needs
        "eligible_bots": eligible_bots(wf["type"], row.get("stage") or "") if wf.get("type") else [],
    }


def event_out(row: dict, audience: str = "employee") -> dict:
    """One audit-trail row. Employee endpoints get the firm's voice in `title`; client endpoints (audience="client")
    get the client's voice there when the event has one, so client code keeps reading `title` (contract C2)."""
    client_title = row.get("client_title") or None
    title = row.get("title") or ""
    if audience == "client" and client_title:
        title = client_title
    return {
        "id": row["id"], "ts": row.get("ts"), "workflow_id": row.get("workflow_id"), "client_id": row.get("client_id"),
        "client_name": client_name(row.get("client_id")) or None, "actor_type": row.get("actor_type") or "system",
        "actor": row.get("actor") or "system", "actor_label": bots.actor_label(row.get("actor")),
        "kind": row.get("kind") or "system", "title": title, "client_title": client_title,
        "detail": row.get("detail") or "", "to_bot": row.get("to_bot"), "tool": row.get("tool"), "verdict": row.get("verdict"),
        "evidence_refs": row.get("evidence_refs") or [], "client_visible": bool(row.get("client_visible")),
        "waiting_on": row.get("waiting_on") or None,
    }


def approval_out(row: dict) -> dict:
    action = row.get("action") or {}
    payload = action.get("payload") or {}
    pending = row.get("status") == "pending"
    return {
        "id": row["id"], "workflow_id": row.get("workflow_id"), "client_id": row.get("client_id"),
        "client_name": client_name(row.get("client_id")), "kind": row.get("kind"), "audience": row.get("audience"),
        "title": row.get("title") or "", "summary": row.get("summary") or "",
        "recommendation": row.get("recommendation") or "", "impact": row.get("impact") or "",
        "policy": row.get("policy") or "", "guardrail_class": row.get("guardrail_class") or "B",
        "status": row.get("status") or "pending", "requested_by": row.get("requested_by") or "system",
        "requested_by_label": bots.actor_label(row.get("requested_by")), "requested_at": row.get("requested_at"),
        "decided_by": row.get("decided_by"), "decided_at": row.get("decided_at"),
        "decision_note": row.get("decision_note"), "evidence": row.get("evidence") or [],
        "action": {"type": action.get("type") or "", "description": action.get("description") or "",
                   "payload": payload, "hash": action.get("hash") or ""},
        "action_version": int(row.get("action_version") or 1), "options": row.get("options") or [],
        "amount": float(row["amount"]) if row.get("amount") not in (None, "") else None,
        "due_date": row.get("due_date"), "stage": row.get("stage"),
        "document_id": payload.get("document_id"), "entry_id": payload.get("entry_id"),
        "bill_id": payload.get("bill_id"), "txn_id": payload.get("txn_id"), "rule_id": payload.get("rule_id"),
        "allowed_decisions": ALLOWED_DECISIONS.get(row.get("kind"), ["approve", "reject"]) if pending else [],
    }


def rule_out(row: dict | None) -> dict | None:
    if not row:
        return None
    cond = row.get("condition") or {}
    act = row.get("action") or {}
    pending = next((a["id"] for a in store.find("approvals", kind="learning_rule", status="pending")
                    if ((a.get("action") or {}).get("payload") or {}).get("rule_id") == row["id"]), None)
    return {
        "id": row["id"], "scope": row.get("scope") or "client", "client_id": row.get("client_id"),
        "client_name": client_name(row.get("client_id")) or None, "title": row.get("title") or "",
        "description": row.get("description") or "",
        "condition": {"source": cond.get("source") or "bill", "vendor_name": cond.get("vendor_name"),
                      "description_contains": cond.get("description_contains"),
                      "min_amount": cond.get("min_amount"), "max_amount": cond.get("max_amount")},
        "action": {"account_code": _s(act.get("account_code")) or "", "account_name": act.get("account_name") or "",
                   "treatment": act.get("treatment") or "expense", "auto_validate": bool(act.get("auto_validate"))},
        "status": row.get("status") or "proposed", "version": int(row.get("version") or 1),
        "feedback_id": row.get("feedback_id"), "proposed_by": row.get("proposed_by") or "learning",
        "approved_by": row.get("approved_by"), "created_at": row.get("created_at"),
        "published_at": row.get("published_at"), "times_applied": int(row.get("times_applied") or 0),
        "test_results": row.get("test_results") or None, "history": row.get("history") or [],
        "workflow_id": row.get("workflow_id"), "pending_approval_id": pending,
    }


def feedback_out(row: dict) -> dict:
    return {
        "id": row["id"], "workflow_id": row.get("workflow_id"), "client_id": row.get("client_id"),
        "client_name": client_name(row.get("client_id")), "kind": row.get("kind") or "correction",
        "summary": row.get("summary") or "", "before": row.get("before") or None, "after": row.get("after") or None,
        "by": row.get("by") or "", "at": row.get("at"), "status": row.get("status") or "captured",
        "rule_id": row.get("rule_id"),
    }


def policy_out(row: dict) -> dict:
    return {
        "id": row["id"], "code": row.get("code") or row["id"], "title": row.get("title") or "",
        "klass": row.get("klass") or "B", "description": row.get("description") or "",
        "threshold": float(row["threshold"]) if row.get("threshold") not in (None, "") else None,
        "unit": row.get("unit"), "enabled": bool(row.get("enabled")),
    }


def memory_out(row: dict) -> dict:
    return {k: row.get(k) for k in ("id", "client_id", "kind", "note", "created_by", "created_at")}


def close_out(row: dict | None) -> dict | None:
    if not row:
        return None
    return {
        "id": row["id"], "client_id": row["client_id"], "client_name": client_name(row["client_id"]),
        "period": row["period"], "label": period_label(row["period"]), "status": row.get("status") or "open",
        "workflow_id": row.get("workflow_id"), "checklist": row.get("checklist") or [],
        "exceptions": row.get("exceptions") or [], "variances": row.get("variances") or [],
        "adjusting_entry_ids": row.get("adjusting_entry_ids") or [], "reconciliation": row.get("reconciliation") or None,
        "signed_off_by": row.get("signed_off_by"), "signed_off_at": row.get("signed_off_at"),
        "commentary": row.get("commentary") or None, "package": row.get("package") or None,
        "published_at": row.get("published_at"),
    }


def firm_invoice_out(row: dict) -> dict:
    return {
        "id": row["id"], "client_id": row["client_id"], "period": row.get("period") or "",
        "description": row.get("description") or "", "amount": float(row.get("amount") or 0),
        "status": row.get("status") or "due", "due_date": row.get("due_date") or "", "paid_at": row.get("paid_at"),
    }


def business_change_out(row: dict) -> dict:
    return {
        "id": row["id"], "client_id": row["client_id"], "type": row.get("type") or "", "details": row.get("details") or "",
        "effective_date": row.get("effective_date"), "status": row.get("status") or "received",
        "created_at": row.get("created_at"), "created_by": row.get("created_by") or "",
    }


def webhook_out(row: dict) -> dict:
    return {
        "id": row["id"], "ts": row.get("ts"), "direction": row.get("direction") or "outbound",
        "event": row.get("event") or "", "target": row.get("target") or "",
        "status_code": int(row["status_code"]) if row.get("status_code") not in (None, "") else None,
        "ok": bool(row.get("ok")), "latency_ms": int(row["latency_ms"]) if row.get("latency_ms") not in (None, "") else None,
        "workflow_id": row.get("workflow_id"), "detail": row.get("detail") or "", "driver": row.get("driver"),
    }
