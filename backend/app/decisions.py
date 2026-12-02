"""Human approval gateway: approve, correct, reject, return.

Only people decide here. Each decision is recorded against the exact action it approves
(hash-bound), captured as feedback where it teaches something, and then the workflow is
handed back to the bots with a fresh webhook.
"""
from __future__ import annotations

from . import accounting, comms, documents, engine, learning
from .config import settings
from .events import log_event
from .out import ALLOWED_DECISIONS
from .store import store
from .util import money, now_iso, period_label


class DecisionError(ValueError):
    """The decision cannot be recorded (wrong role, already decided, missing note...)."""


NOTE_REQUIRED = {
    ("journal_entry_review", "reject"), ("journal_entry_review", "return"),
    ("bank_change_verification", "approve"), ("bank_change_verification", "reject"),
    ("payment_authorization", "reject"), ("close_signoff", "return"), ("learning_rule", "reject"),
    ("missing_document", "reject"),
}


def _stamp(approval: dict, status: str, user: dict, note: str, decision: dict | None = None) -> dict:
    return store.update("approvals", approval["id"], status=status, decided_by=user["name"], decided_at=now_iso(),
                        decision_note=note or None, decision=decision or {})


def _log(approval: dict, user: dict, title: str, detail: str = "", client_visible: bool = False) -> None:
    log_event(workflow_id=approval.get("workflow_id"), client_id=approval["client_id"],
              actor_type="employee" if user["role"] == "employee" else "client", actor=user["name"], kind="decision",
              title=title, detail=detail, verdict=approval.get("guardrail_class"), evidence_refs=[approval["id"]],
              client_visible=client_visible)


def decide(approval_id: str, user: dict, data: dict) -> tuple[dict, bool]:
    """Record a human decision. Returns (approval, resume) - resume=True means the bots get the next turn."""
    approval = store.get("approvals", approval_id)
    if not approval:
        raise KeyError(approval_id)
    if approval.get("status") != "pending":
        raise DecisionError("This decision was already made.")
    if approval["audience"] == "employee" and user.get("role") != "employee":
        raise DecisionError("Only an employee of the firm can make this decision.")
    if approval["audience"] == "client":
        if user.get("role") != "client" or user.get("client_id") != approval["client_id"]:
            raise DecisionError("Only the client can make this decision (class C).")
    kind = approval["kind"]
    decision = str(data.get("decision") or "")
    if decision not in ALLOWED_DECISIONS.get(kind, []):
        raise DecisionError(f"'{decision}' is not a valid decision here.")
    note = str(data.get("note") or "").strip()
    if (kind, decision) in NOTE_REQUIRED and not note:
        raise DecisionError("A note is required for this decision.")
    handler = HANDLERS[kind]
    resume = handler(approval, user, decision, note, data)
    return store.get("approvals", approval_id), bool(resume)


# ───────────────────────── journal entry review (class B) ─────────────────────────
def _journal_entry_review(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    wf = engine.get(approval["workflow_id"])
    ctx = engine.context(wf)
    bill = store.get("bills", ctx.get("bill_id"))
    doc = store.get("documents", ctx.get("document_id"))
    entry = store.get("journal_entries", ctx.get("entry_id"))
    if not bill or not entry:
        raise DecisionError("The proposed entry no longer exists.")
    debit = next(l for l in entry["lines"] if float(l.get("debit") or 0))
    old = accounting.account(str(debit["account_code"]))
    amount = float(bill["amount"])
    fctx = {"source": "bill", "vendor_name": bill["vendor_name"], "amount": amount, "bill_id": bill["id"],
            "document_id": bill.get("document_id")}
    correction = data.get("correction") or {}
    new_code = str(correction.get("account_code") or "").strip()
    if decision == "correct" and (not new_code or new_code == str(old["code"])):
        if not new_code:
            raise DecisionError("Pick the account the entry should be booked to.")
        decision = "approve"

    if decision == "approve":
        accounting.post_entry(entry["id"], approved_by=user["name"])
        _stamp(approval, "approved", user, note)
        if not ctx.get("applied_rule_id"):
            fb = learning.capture_feedback(
                workflow_id=wf["id"], client_id=wf["client_id"], kind="confirmation",
                summary=f"{user['name']} approved booking {bill['vendor_name']} {money(amount)} to {old['code']} {old['name']}",
                before={"account_code": old["code"], "account_name": old["name"]},
                after={"account_code": old["code"], "account_name": old["name"]}, by=user["name"], context=fctx)
            engine.set_context(wf["id"], feedback_id=fb["id"])
        _log(approval, user, f"{user['name']} approved the entry as proposed",
             f"{bill['vendor_name']} {money(amount)} to {old['code']} {old['name']}." + (f" Note: {note}" if note else ""))
        _after_entry_validated(wf, bill, doc, user, f"Approved by {user['name']}")
        return True

    if decision == "correct":
        try:
            new = accounting.account(new_code)
        except Exception:
            raise DecisionError(f"Unknown account {new_code}.")
        if new["type"] not in ("expense", "cogs", "asset") or str(new["code"]) in ("1000", "1100"):
            raise DecisionError(f"{new['code']} {new['name']} cannot be the debit side of a vendor bill.")
        accounting.reject_entry(entry["id"], "superseded")
        fixed = accounting.create_entry(
            wf["client_id"], entry["date"], str(correction.get("memo") or entry["memo"]),
            [{"account_code": new["code"], "debit": amount, "credit": 0, "memo": bill.get("description")},
             {"account_code": "2000", "debit": 0, "credit": amount, "memo": bill["vendor_name"]}],
            status="posted", source_type="document", source_id=bill.get("document_id"), workflow_id=wf["id"],
            created_by=user["name"], approved_by=user["name"])
        store.update("bills", bill["id"], category_code=new["code"], category_name=new["name"], entry_id=fixed["id"])
        _stamp(approval, "corrected", user, note, {"correction": {"account_code": new["code"], "memo": correction.get("memo")}})
        fb = learning.capture_feedback(
            workflow_id=wf["id"], client_id=wf["client_id"], kind="correction",
            summary=(f"{user['name']} corrected {bill['vendor_name']} {money(amount)}: {old['code']} {old['name']} -> "
                     f"{new['code']} {new['name']}" + (f" ({note})" if note else "")),
            before={"account_code": old["code"], "account_name": old["name"]},
            after={"account_code": new["code"], "account_name": new["name"]}, by=user["name"], context=fctx)
        engine.set_context(wf["id"], entry_id=fixed["id"], feedback_id=fb["id"])
        _log(approval, user, f"{user['name']} corrected the entry: {old['code']} {old['name']} -> {new['code']} {new['name']}",
             (note + " " if note else "") + "Captured as a lesson for the Learning bot.")
        _after_entry_validated(wf, bill, doc, user, f"Corrected by {user['name']} to {new['code']} {new['name']}")
        return True

    if decision == "return":
        _stamp(approval, "returned", user, note)
        store.update("bills", bill["id"], status="processing")
        if doc:
            store.update("documents", doc["id"], status="extracted")
        _log(approval, user, f"{user['name']} returned the entry to the Accounting bot", note)
        engine.resume(wf["id"], stage="classify", instruction=note)
        return True

    # reject
    accounting.reject_entry(entry["id"], "rejected")
    _stamp(approval, "rejected", user, note)
    store.update("bills", bill["id"], status="rejected")
    if doc:
        store.update("documents", doc["id"], status="rejected")
    learning.capture_feedback(workflow_id=wf["id"], client_id=wf["client_id"], kind="rejection",
                              summary=f"{user['name']} rejected {bill['vendor_name']} {bill['invoice_number']} ({money(amount)}): {note}",
                              before={"account_code": old["code"], "account_name": old["name"]}, after=None, by=user["name"],
                              context=fctx)
    comms.post_message(wf["client_id"], "employee", user["name"],
                       f"We did not book the {bill['vendor_name']} invoice {bill['invoice_number']} ({money(amount)}): {note}",
                       workflow_id=wf["id"])
    _log(approval, user, f"{user['name']} rejected the entry", note)
    engine.finish(wf["id"], "rejected", f"Rejected by {user['name']}: {note}", actor_type="employee", actor=user["name"],
                  client_visible=True)
    return False


def _after_entry_validated(wf: dict, bill: dict, doc: dict | None, user: dict, summary: str) -> None:
    store.update("bills", bill["id"], status="processing")
    if doc:
        store.update("documents", doc["id"], status="extracted")
    engine.set_task(wf["id"], "review", "validated", summary)
    log_event(workflow_id=wf["id"], client_id=wf["client_id"], actor_type="employee", actor=user["name"], kind="status",
              title=f"Your controller {user['name']} reviewed the {bill['vendor_name']} invoice", client_visible=True)
    engine.advance(wf["id"], "authorize", summary=summary)


# ───────────────────────── bank-detail verification (class D) ─────────────────────────
def _bank_change_verification(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    wf = engine.get(approval["workflow_id"])
    ctx = engine.context(wf)
    payload = approval["action"]["payload"]
    bill = store.get("bills", ctx.get("bill_id"))
    doc = store.get("documents", ctx.get("document_id"))
    entry = store.get("journal_entries", ctx.get("entry_id"))
    stamp = f"Bank details verified by phone by {user['name']} on {str(settings.demo_today)}: {note}"
    if decision == "approve":
        last4 = payload.get("invoice_last4") or payload.get("on_file_last4")
        vendor = store.get("vendors", payload.get("vendor_id")) if payload.get("vendor_id") else None
        if vendor:
            store.update("vendors", vendor["id"], bank_last4=str(last4) if last4 else vendor.get("bank_last4"),
                         bank_verified=True, notes=((vendor.get("notes") or "") + " | " + stamp).strip(" |"))
        else:
            vendor = store.insert("vendors", {
                "client_id": wf["client_id"], "name": payload.get("vendor_name") or bill["vendor_name"],
                "category_hint": None, "default_account": bill.get("category_code"), "bank_last4": str(last4) if last4 else None,
                "bank_verified": True, "w9_on_file": False,
                "payment_terms": ((doc or {}).get("extracted") or {}).get("payment_terms"), "phone": None, "email": None,
                "notes": "New vendor. " + stamp})
            store.update("bills", bill["id"], vendor_id=vendor["id"])
        _stamp(approval, "approved", user, note)
        store.update("bills", bill["id"], status="processing")
        if doc:
            store.update("documents", doc["id"], status="extracted")
        engine.set_context(wf["id"], bank_verified=True)
        _log(approval, user, f"{user['name']} verified the bank details by phone", note)
        log_event(workflow_id=wf["id"], client_id=wf["client_id"], actor_type="employee", actor=user["name"], kind="status",
                  title=f"{bill['vendor_name']}'s bank details were confirmed by phone - the payment can continue",
                  client_visible=True)
        engine.resume(wf["id"], stage=payload.get("resume_stage") or wf.get("stage"))
        return True

    _stamp(approval, "rejected", user, note)
    if entry and entry.get("status") == "proposed":
        accounting.reject_entry(entry["id"], "rejected")
    elif entry and entry.get("status") == "posted":
        accounting.create_entry(
            wf["client_id"], str(settings.demo_today), f"Reversal of {entry['id']} - payment rejected (bank details not verified)",
            [{"account_code": l["account_code"], "debit": l.get("credit") or 0, "credit": l.get("debit") or 0} for l in entry["lines"]],
            status="posted", source_type="adjustment", source_id=entry["id"], workflow_id=wf["id"], created_by=user["name"],
            approved_by=user["name"])
    store.update("bills", bill["id"], status="rejected")
    if doc:
        store.update("documents", doc["id"], status="rejected")
    if payload.get("vendor_id") and store.get("vendors", payload["vendor_id"]):
        vendor = store.get("vendors", payload["vendor_id"])
        store.update("vendors", vendor["id"], notes=((vendor.get("notes") or "") + f" | Suspicious bank-change request rejected "
                                                    f"by {user['name']} on {settings.demo_today}: {note}").strip(" |"))
    comms.post_message(wf["client_id"], "employee", user["name"],
                       f"We stopped a payment of {money(float(bill['amount']))} to {bill['vendor_name']}: the invoice asked us to pay a "
                       f"different bank account and we could not verify the change by phone. Nothing was paid. {note}",
                       workflow_id=wf["id"])
    _log(approval, user, f"{user['name']} could not verify the bank change - payment rejected", note, client_visible=True)
    engine.finish(wf["id"], "rejected", f"Payment rejected by {user['name']}: bank-detail change not verified. {note}",
                  actor_type="employee", actor=user["name"], client_visible=True)
    return False


# ───────────────────────── payment authorization (class C) ─────────────────────────
def _payment_authorization(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    wf = engine.get(approval["workflow_id"])
    ctx = engine.context(wf)
    bill = store.get("bills", ctx.get("bill_id"))
    payload = approval["action"]["payload"]
    if decision == "approve":
        _stamp(approval, "approved", user, note)
        _log(approval, user, f"{user['name']} authorized {money(float(payload['amount']))} to {payload['payee']}",
             f"Bound to the account ending {payload.get('bank_last4')} on {payload.get('pay_date')}.", client_visible=True)
        engine.advance(wf["id"], "execute", summary=f"Authorized by {user['name']}")
        return True
    _stamp(approval, "rejected", user, note)
    if bill:
        store.update("bills", bill["id"], status="approved")
    comms.post_message(wf["client_id"], "client", user["name"],
                       f"I declined the payment to {payload['payee']} ({money(float(payload['amount']))}): {note}",
                       kind="request", workflow_id=wf["id"])
    _log(approval, user, f"{user['name']} declined to authorize the payment to {payload['payee']}", note, client_visible=True)
    engine.finish(wf["id"], "rejected", f"{user['name']} declined to authorize the payment: {note}. The bill stays unpaid.",
                  actor_type="client", actor=user["name"], client_visible=True)
    return False


# ───────────────────────── transaction explanation (client input) ─────────────────────────
def _transaction_explanation(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    wf = engine.get(approval["workflow_id"])
    ctx = engine.context(wf)
    payload = approval["action"]["payload"]
    txn = store.get("bank_txns", payload["txn_id"])
    explained = list(ctx.get("explained") or [])
    by_txn = dict(ctx.get("feedback_by_txn") or {})
    if decision == "approve":
        option = next((o for o in approval.get("options") or [] if o["id"] == data.get("option_id")), None)
        free = str(data.get("explanation") or "").strip()
        if not option and not free:
            raise DecisionError("Pick an option or describe what this was.")
        label = option["label"] if option else None
        text = f"{label}: {free}" if (label and free) else (label or free)
        code = option.get("account_code") if option else None
        account = accounting.account(str(code)) if code else None
        store.update("bank_txns", txn["id"], explanation=text)
        _stamp(approval, "approved", user, text, {"option_id": data.get("option_id"), "option_label": label, "explanation": free})
        explained.append({"txn_id": txn["id"], "description": txn["description"], "amount": float(txn["amount"]),
                          "answer": text, "suggested_account": code, "recognized": True})
        fb = learning.capture_feedback(
            workflow_id=wf["id"], client_id=wf["client_id"], kind="explanation",
            summary=f"{user['name']} explained {txn['description']} ({money(float(txn['amount']))}): {text}",
            before=None, after={"account_code": code, "account_name": account["name"] if account else None, "explanation": text},
            by=user["name"], context={"source": "bank_txn", "description": txn["description"], "amount": float(txn["amount"]),
                                      "txn_id": txn["id"]})
        by_txn[txn["id"]] = fb["id"]
        engine.set_context(wf["id"], explained=explained, feedback_by_txn=by_txn,
                           feedback_id=ctx.get("feedback_id") or fb["id"])
        _log(approval, user, f"{user['name']} explained a transaction", f"{txn['description']}: {text}", client_visible=True)
    else:
        why = note or "Client does not recognize this transaction"
        store.update("bank_txns", txn["id"], explanation="Client does not recognize this transaction")
        _stamp(approval, "rejected", user, why)
        explained.append({"txn_id": txn["id"], "description": txn["description"], "amount": float(txn["amount"]),
                          "answer": why, "suggested_account": None, "recognized": False})
        engine.set_context(wf["id"], explained=explained)
        close = store.get("close_periods", ctx.get("close_id"))
        if close:
            exceptions = [dict(e) for e in close.get("exceptions") or []]
            for e in exceptions:
                if e.get("ref_id") == txn["id"] and e.get("kind") == "explanation":
                    e.update(kind="unmatched_txn", title=f"Not recognized by the client: {txn['description']}",
                             detail="The client does not recognize this transaction. Treat as possible fraud; contact the bank.")
            store.update("close_periods", close["id"], exceptions=exceptions)
        log_event(workflow_id=wf["id"], client_id=wf["client_id"], actor_type="client", actor=user["name"], kind="guardrail",
                  title="Client does not recognize a bank transaction - escalated to the controller",
                  detail=f"{txn['description']} {money(float(txn['amount']))}", verdict="D", evidence_refs=[txn["id"]],
                  client_visible=True)
    pending = [i for i in engine.context(engine.get(wf["id"])).get("explain_approval_ids") or []
               if (store.get("approvals", i) or {}).get("status") == "pending"]
    if pending:
        return False
    engine.resume(wf["id"], stage="explain")
    return True


# ───────────────────────── close sign-off (class B) ─────────────────────────
def _close_signoff(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    wf = engine.get(approval["workflow_id"])
    ctx = engine.context(wf)
    close = store.get("close_periods", ctx.get("close_id"))
    label = period_label(ctx["period"])
    if decision == "approve":
        _stamp(approval, "approved", user, note)
        store.update("close_periods", close["id"], signed_off_by=user["name"], signed_off_at=now_iso())
        _log(approval, user, f"{user['name']} signed off the {label} close", note)
        engine.advance(wf["id"], "publish", summary=f"Signed off by {user['name']}")
        return True
    _stamp(approval, "returned", user, note)
    store.update("close_periods", close["id"], status="in_progress")
    engine.set_context(wf["id"], checks_run=None)
    _log(approval, user, f"{user['name']} returned the {label} close to the bots", note)
    engine.resume(wf["id"], stage="adjust", instruction=note)
    return True


# ───────────────────────── learning rule (class B) ─────────────────────────
def _learning_rule(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    rule_id = approval["action"]["payload"]["rule_id"]
    rule = store.get("rules", rule_id)
    if not rule:
        raise DecisionError("The proposed rule no longer exists.")
    wf = store.get("workflows", approval.get("workflow_id")) if approval.get("workflow_id") else None
    in_flow = bool(wf and wf.get("status") in engine.ACTIVE and wf.get("stage") == "learn")
    if decision == "approve":
        learning.approve_rule(rule_id, user["name"], note)
        _stamp(approval, "approved", user, note)
        _log(approval, user, f"{user['name']} approved {rule_id}: {rule['title']}", note)
        if in_flow:
            engine.resume(wf["id"], stage="learn")
            return True
        published = learning.publish_rule(rule_id, by=user["name"])
        log_event(client_id=approval["client_id"], workflow_id=approval.get("workflow_id"), actor_type="bot", actor="learning",
                  kind="learning", title=f"Published {rule_id} v{published['version']}: {published['title']}",
                  detail=f"Approved by {user['name']}.", evidence_refs=[rule_id])
        return False
    learning.reject_rule(rule_id, user["name"], note)
    _stamp(approval, "rejected", user, note)
    _log(approval, user, f"{user['name']} rejected {rule_id}", note)
    if in_flow:
        engine.resume(wf["id"], stage="learn")
        return True
    return False


# ───────────────────────── missing document (client to-do) ─────────────────────────
def _missing_document(approval: dict, user: dict, decision: str, note: str, data: dict) -> bool:
    if decision == "approve":
        raise DecisionError("Upload the document to complete this request.")
    _stamp(approval, "rejected", user, note)
    _log(approval, user, f"{user['name']} cannot provide the requested document", note, client_visible=True)
    comms.post_message(approval["client_id"], "client", user["name"],
                       f"I don't have the document you asked for ({approval['title']}): {note}", kind="request")
    return False


def complete_missing_document(approval_id: str, user: dict, filename: str, data: bytes, mime: str | None) -> dict:
    """The client uploads the requested proof: file it in the vault and close the to-do."""
    approval = store.get("approvals", approval_id)
    if not approval or approval.get("kind") != "missing_document":
        raise KeyError(approval_id)
    if approval.get("status") != "pending":
        raise DecisionError("This request was already completed.")
    if user.get("role") != "client" or user.get("client_id") != approval["client_id"]:
        raise DecisionError("Only the client can complete this request.")
    doc = documents.save_document(approval["client_id"], filename, data, mime, user["name"])
    txn_id = ((approval.get("action") or {}).get("payload") or {}).get("txn_id")
    store.update("documents", doc["id"], kind="receipt", status="processed",
                 flags=[f"receipt for {txn_id}"] if txn_id else ["requested document"])
    _stamp(approval, "approved", user, f"Uploaded {doc['filename']}", {"document_id": doc["id"]})
    action = dict(approval["action"])
    action["payload"] = {**action.get("payload", {}), "document_id": doc["id"]}
    store.update("approvals", approval_id, action=action)
    log_event(client_id=approval["client_id"], actor_type="client", actor=user["name"], kind="upload",
              title=f"Requested document received: {doc['filename']}", detail=approval["title"],
              evidence_refs=[doc["id"]] + ([txn_id] if txn_id else []), client_visible=True)
    return store.get("approvals", approval_id)


HANDLERS = {
    "journal_entry_review": _journal_entry_review,
    "bank_change_verification": _bank_change_verification,
    "payment_authorization": _payment_authorization,
    "transaction_explanation": _transaction_explanation,
    "close_signoff": _close_signoff,
    "learning_rule": _learning_rule,
    "missing_document": _missing_document,
}
