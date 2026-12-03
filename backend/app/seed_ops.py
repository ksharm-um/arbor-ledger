"""Operational history for the demo dataset + load / reset of the workbook.

`seed.build` creates the accounting records. This module adds what the firm's operations
would have left behind for bills that are already paid - completed Bill-to-Pay workflows,
tasks, decision packages, the audit trail - plus one open client to-do, so both portals look
lived-in on first load. Everything is fictional.
"""
from __future__ import annotations

import logging
import shutil
from datetime import datetime, timedelta

from . import engine, seed
from .config import VAULT_DIR, settings
from .store import store
from .util import money, nice_date, stable_hash

log = logging.getLogger("arbor.store")


def _plus(ts: str, seconds: int) -> str:
    try:
        return (datetime.fromisoformat(ts) + timedelta(seconds=seconds)).isoformat(timespec="seconds")
    except Exception:
        return ts


def _event(ts: str, wf: dict, actor_type: str, actor: str, kind: str, title: str, detail: str = "", *, to_bot=None,
           tool=None, verdict=None, refs=None, client_visible=False, client_title=None, waiting_on="bots") -> None:
    store.insert("events", {"ts": ts, "workflow_id": wf["id"], "client_id": wf["client_id"], "actor_type": actor_type,
                            "actor": actor, "kind": kind, "title": title, "detail": detail, "to_bot": to_bot, "tool": tool,
                            "verdict": verdict, "evidence_refs": refs or [], "client_visible": client_visible, "meta": {"seed": True},
                            "client_title": client_title if client_visible else None, "waiting_on": waiting_on})


def _approval(wf: dict, kind: str, audience: str, klass: str, title: str, summary: str, policy: str, requested_by: str,
              requested_at: str, decided_by: str, decided_at: str, status: str, payload: dict, amount: float,
              note: str | None = None) -> dict:
    return store.insert("approvals", {
        "workflow_id": wf["id"], "client_id": wf["client_id"], "kind": kind, "audience": audience, "title": title,
        "summary": summary, "recommendation": "", "impact": "", "policy": policy, "guardrail_class": klass, "status": status,
        "requested_by": requested_by, "requested_at": requested_at, "decided_by": decided_by, "decided_at": decided_at,
        "decision_note": note, "evidence": [], "action": {"type": "historical", "description": title, "payload": payload,
                                                          "hash": stable_hash(payload)},
        "action_version": 1, "options": [], "amount": amount, "due_date": None, "decision": {}, "stage": None})


def _historical_workflow(bill: dict, index: int) -> None:
    client = store.get("clients", bill["client_id"]) or {}
    owner = client.get("owner_name") or "Client"
    controller = (store.get("users", client.get("controller_id")) or {}).get("name") or "Controller"
    entry = store.get("journal_entries", bill.get("entry_id")) or {}
    rule_id = entry.get("rule_id")
    created = str(bill.get("created_at") or f"{bill['invoice_date']}T09:00:00-05:00")
    paid = str(bill.get("paid_at") or created)
    amount = float(bill["amount"])
    category = f"{bill.get('category_code')} {bill.get('category_name')}"
    steps = []
    summaries = {
        "upload": f"Invoice {bill['invoice_number']} uploaded by {owner}",
        "extract": f"{bill['vendor_name']} - {bill['invoice_number']} - {money(amount)}",
        "classify": f"Proposed {category}" + (f" under {rule_id}" if rule_id else " (no approved rule)"),
        "review": f"Auto-validated under {rule_id} (POL-A1)" if rule_id else f"Approved by {controller}",
        "authorize": f"Authorized by {owner}",
        "execute": f"Paid {money(amount)} - {bill.get('payment_ref')}",
        "sync": "Client notified; both dashboards and the audit trail are in sync",
        "learn": f"No rule proposed: {rule_id} already covers this" if rule_id else "No rule proposed: one-off decision",
    }
    for offset, (key, label, actor) in enumerate(engine.DEFS[engine.AP]["steps"]):
        at = paid if key in ("execute", "sync", "learn") else _plus(created, 40 * offset)
        steps.append({"key": key, "label": label, "actor": actor, "status": "done", "started_at": at,
                      "finished_at": _plus(at, 20), "summary": summaries[key], "waiting_on": None})
    wf = store.insert("workflows", {
        "type": engine.AP, "client_id": bill["client_id"], "title": f"{bill['vendor_name']} - {bill['invoice_number']} - {money(amount)}",
        "status": "completed", "stage": "wrapup", "steps": steps, "created_at": created, "updated_at": _plus(paid, 90),
        "created_by": owner, "subject_type": "document", "subject_id": bill.get("document_id"), "amount": amount,
        "risk": "low" if rule_id else "medium", "driver": "sim",
        "context": {"document_id": bill.get("document_id"), "bill_id": bill["id"], "entry_id": bill.get("entry_id"),
                    "applied_rule_id": rule_id, "payment_ref": bill.get("payment_ref"), "rev": 12, "approvals": {},
                    "summary": f"Paid {bill['vendor_name']} {money(amount)} ({bill.get('payment_ref')}). Historical record."},
        "lease_owner": None, "lease_expires_at": None, "error": None})
    store.update("bills", bill["id"], workflow_id=wf["id"])
    if bill.get("document_id") and store.get("documents", bill["document_id"]):
        store.update("documents", bill["document_id"], workflow_id=wf["id"])
    parent = None
    for stage, bot in engine.STAGE_BOT[engine.AP].items():
        task = store.insert("tasks", {
            "workflow_id": wf["id"], "client_id": wf["client_id"], "bot": bot, "stage": stage,
            "title": engine.TASK_TITLES[engine.AP][stage], "status": "completed", "parent_task_id": parent, "attempts": 0,
            "lease_expires_at": None, "created_at": created, "updated_at": _plus(paid, 60),
            "result_summary": summaries.get(stage, "Workflow completed"), "instruction": None})
        parent = task["id"]
    refs = [x for x in (bill.get("document_id"), bill["id"], bill.get("entry_id")) if x]
    _event(created, wf, "client", owner, "upload", f"{owner} uploaded the {bill['vendor_name']} invoice {bill['invoice_number']}",
           "Sent to Document Intelligence.", refs=refs, client_visible=True,
           client_title=f"You uploaded the {bill['vendor_name']} invoice {bill['invoice_number']}")
    _event(_plus(created, 35), wf, "bot", "document_intelligence", "tool_call",
           f"Extracted {bill['vendor_name']} invoice {bill['invoice_number']}: {money(amount)}", "Confidence 97%.",
           tool="submit_extraction", refs=refs)
    _event(_plus(created, 60), wf, "bot", "document_intelligence", "handoff", "Document Intelligence handed off to Accounting",
           summaries["extract"], to_bot="accounting", refs=refs)
    approvals: dict = {}
    if rule_id:
        _event(_plus(created, 110), wf, "bot", "controller", "guardrail", f"Validated automatically under {rule_id}",
               f"Known vendor; {money(amount)} is within the auto-validation limit.", tool="review_proposal", verdict="A", refs=refs)
    else:
        corrected = index % 6 == 5
        requested = _plus(created, 110)
        decided = _plus(requested, 45 + (index * 37) % 190)
        row = _approval(wf, "journal_entry_review", "employee", "B", f"Review entry: {bill['vendor_name']} {money(amount)} to {category}",
                        "No approved rule covers this vendor and amount.", "POL-B2 New vendor or no matching rule", "controller",
                        requested, controller, decided, "corrected" if corrected else "approved",
                        {"bill_id": bill["id"], "entry_id": bill.get("entry_id"), "document_id": bill.get("document_id")}, amount,
                        "Re-coded after checking the invoice." if corrected else None)
        approvals["journal_entry_review"] = row["id"]
        _event(requested, wf, "bot", "controller", "guardrail", "Flagged for employee review",
               "No approved rule covers this vendor and amount.", tool="review_proposal", verdict="B", refs=refs,
               waiting_on="employee")
        _event(decided, wf, "employee", controller, "decision",
               f"{controller} {'corrected the entry' if corrected else 'approved the entry as proposed'}",
               f"{bill['vendor_name']} {money(amount)} to {category}.", verdict="B", refs=[row["id"]])
    auth_requested = _plus(paid, -3600)
    row = _approval(wf, "payment_authorization", "client", "C", f"Authorize payment: {money(amount)} to {bill['vendor_name']}",
                    f"{bill['vendor_name']} invoice {bill['invoice_number']} is ready to pay.", "POL-C1 Payment & payroll authorization",
                    "cash_operations", auth_requested, owner, _plus(paid, -120), "approved",
                    {"bill_id": bill["id"], "document_id": bill.get("document_id"), "payee": bill["vendor_name"], "amount": amount}, amount)
    approvals["payment_authorization"] = row["id"]
    ctx = dict(wf["context"])
    ctx["approvals"] = approvals
    store.update("workflows", wf["id"], context=ctx)
    _event(_plus(paid, -120), wf, "client", owner, "decision", f"{owner} authorized {money(amount)} to {bill['vendor_name']}",
           verdict="C", refs=[row["id"]], client_visible=True,
           client_title=f"You authorized {money(amount)} to {bill['vendor_name']}")
    _event(paid, wf, "bot", "cash_operations", "payment", f"Paid {bill['vendor_name']} {money(amount)} ({bill.get('payment_ref')})",
           "Simulated settlement.", tool="execute_payment", refs=refs, client_visible=True)
    _event(_plus(paid, 90), wf, "bot", "chief_of_staff", "status", f"Workflow completed: {wf['title']}",
           f"Booked to {category}; paid {bill.get('payment_ref')}.", waiting_on=None)


def build(target=store) -> None:
    """Add operational history on top of the accounting seed (expects seed.build to have run)."""
    cutoff = "2026-10-12"
    for client in target.all("clients"):
        paid = [b for b in target.find("bills", client_id=client["id"])
                if b.get("status") == "paid" and not b.get("workflow_id") and str(b.get("invoice_date") or "") >= cutoff
                and b.get("entry_id")]
        paid.sort(key=lambda b: (str(b.get("paid_at") or ""), b["id"]))
        limit = 24 if client["id"] == "CL-001" else 3
        for index, bill in enumerate(paid[-limit:]):
            _historical_workflow(bill, index)

    # one open client to-do: a receipt the firm is missing
    client_id = "CL-001"
    if target.get("clients", client_id):
        candidates = [t for t in target.find("bank_txns", client_id=client_id)
                      if str(t.get("date") or "").startswith("2026-11") and -400 <= float(t.get("amount") or 0) <= -40
                      and t.get("status") == "matched" and "PAYROLL" not in str(t.get("description") or "").upper()]
        candidates.sort(key=lambda t: (str(t.get("date")), t["id"]), reverse=True)
        if candidates:
            txn = candidates[0]
            requested = f"{txn['date']}T16:20:00-05:00"
            target.insert("approvals", {
                "workflow_id": None, "client_id": client_id, "kind": "missing_document", "audience": "client",
                "title": f"Receipt needed: {money(abs(float(txn['amount'])))} on {nice_date(txn['date'])}",
                "summary": (f"We booked \"{txn['description']}\" ({money(abs(float(txn['amount'])))}) from the bank feed but have "
                            "no receipt or invoice for it. A photo or PDF is enough."),
                "recommendation": "Upload the receipt so the expense is supported if anyone ever asks.",
                "impact": "Without it the expense stays booked but is flagged as unsupported.",
                "policy": "POL-C3 Client input on unexplained items",  # information from the client, not an authorization
                "guardrail_class": "C", "status": "pending", "requested_by": "client_relations", "requested_at": requested,
                "decided_by": None, "decided_at": None, "decision_note": None,
                "evidence": [{"type": "bank_txn", "id": txn["id"], "label": txn["description"],
                              "detail": f"{nice_date(txn['date'])} - {money(float(txn['amount']))}"}],
                "action": {"type": "provide_document", "description": "Attach the receipt to this transaction",
                           "payload": {"txn_id": txn["id"]}, "hash": stable_hash({"txn_id": txn["id"]})},
                "action_version": 1, "options": [], "amount": abs(float(txn["amount"])), "due_date": None, "decision": None,
                "stage": None})
            owner = target.get("clients", client_id).get("owner_name") or "the client"
            receipt = f"{money(abs(float(txn['amount'])))} on {nice_date(txn['date'])}"
            target.insert("events", {"ts": requested, "workflow_id": None, "client_id": client_id, "actor_type": "bot",
                                     "actor": "client_relations", "kind": "approval",
                                     "title": f"Asked {owner} for a missing receipt: {receipt}",
                                     "client_title": "We asked you for a missing receipt", "detail": txn["description"],
                                     "to_bot": None, "tool": None, "verdict": "C", "evidence_refs": [txn["id"]],
                                     "client_visible": True, "meta": {"seed": True}, "waiting_on": "client"})


def _seed_everything() -> None:
    store.clear()
    seed.build(store)
    build(store)
    store.flush()


class WorkbookUnreadable(RuntimeError):
    """The workbook exists but cannot be read and there is no readable last good copy: refuse to start."""


def _keep_aside(path) -> str:
    """Copy an unreadable file to <name>.unreadable-<time>.xlsx so nothing is lost; returns the copy's name."""
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    kept = path.with_name(f"{path.stem}.unreadable-{stamp}{path.suffix}")
    shutil.copy2(path, kept)
    return kept.name


def _restore_last_good(target, reason: str) -> bool:
    """Load the last good copy, keep any unreadable workbook beside it, and put the copy back in place."""
    backup = target.backup_path
    if not backup.exists():
        return False
    try:
        target.load(backup)
    except Exception as exc:
        log.error("the last good copy %s cannot be read either (%r)", backup, exc)
        return False
    if not target.all("clients"):
        return False
    if target.path.exists():
        reason += f"; the unreadable file was kept as {_keep_aside(target.path)}"
    shutil.copyfile(backup, target.path)  # rewrite in place (no rename: see Store._write_workbook)
    log.error("restored %s from its last good copy %s (%s)", target.path.name, backup.name, reason)
    return True


def ensure_loaded(target=store) -> None:
    """Boot: load the workbook, else its last good copy. The demo dataset is created only when neither exists.

    An unreadable workbook is never overwritten: without a readable last good copy the app refuses to start.
    """
    if target.exists():
        try:
            target.load()
        except Exception as exc:
            log.error("could not read %s (%r)", target.path, exc)
            if not _restore_last_good(target, f"the workbook could not be read: {exc!r}"):
                raise WorkbookUnreadable(
                    f"Arbor Ledger cannot read its workbook {target.path} ({exc!r}) and has no readable last good copy "
                    f"({target.backup_path.name}). Nothing was overwritten. Restore the file from a backup, or move it out "
                    f"of {target.path.parent} and start again to rebuild the demo dataset.") from exc
    elif target.backup_path.exists() and not _restore_last_good(target, "the workbook was missing"):
        log.error("kept the unreadable last good copy as %s", _keep_aside(target.backup_path))
    if not target.all("clients"):
        if target is not store:
            raise WorkbookUnreadable(f"{target.path} holds no clients")
        print("[arbor] seeding the fictional demo dataset ...")
        _seed_everything()
        print(f"[arbor] seeded {len(store.all('journal_entries'))} journal entries for {len(store.all('clients'))} clients")
        return
    added = seed.add_missing_policies(target)
    if added:
        log.warning("added policies the workbook did not have yet: %s", ", ".join(added))


def reset_all() -> None:
    """Firm admin -> Reset demo data."""
    if VAULT_DIR.exists():
        shutil.rmtree(VAULT_DIR, ignore_errors=True)
    VAULT_DIR.mkdir(parents=True, exist_ok=True)
    settings.update(paused_bots=None, system_paused=None)
    _seed_everything()
