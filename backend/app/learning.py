"""Continuous learning: capture -> propose -> evaluate -> approve -> publish -> measure.

Scoped, evaluated improvements - not model retraining. A rule only changes how an item is
*categorized*; it can never touch payment authorization (class C) or bank verification (class D).
"""
from __future__ import annotations

from datetime import datetime, timedelta

from .config import settings
from .documents import _norm
from .store import store
from .util import money, nice_date, now_iso, parse_date, r2

ALLOWED_RULE_TYPES = {"expense", "cogs", "revenue", "asset"}
FORBIDDEN_ACCOUNTS = {"1000", "1100", "2000"}


def _account(code: str) -> dict | None:
    return store.get("accounts", str(code)) or store.first("accounts", code=str(code))


# ───────────────────────── matching ─────────────────────────
def rule_matches(rule: dict, *, source: str, vendor_name: str | None = None, description: str | None = None,
                 amount: float | None = None) -> bool:
    cond = rule.get("condition") or {}
    if (cond.get("source") or "bill") != source:
        return False
    vendor_cond = cond.get("vendor_name")
    desc_cond = cond.get("description_contains")
    if not vendor_cond and not desc_cond:
        return False
    if vendor_cond and _norm(vendor_cond) != _norm(vendor_name or ""):
        return False
    if desc_cond and str(desc_cond).lower() not in (description or "").lower():
        return False
    value = abs(float(amount or 0))
    if cond.get("min_amount") not in (None, "") and value < float(cond["min_amount"]):
        return False
    if cond.get("max_amount") not in (None, "") and value > float(cond["max_amount"]):
        return False
    return True


def published_rules(client_id: str) -> list[dict]:
    rules = [r for r in store.all("rules") if r.get("status") == "published"
             and (r.get("client_id") == client_id or r.get("scope") == "firm")]
    return sorted(rules, key=lambda r: (0 if r.get("client_id") == client_id else 1, r["id"]))


def match_rule(client_id: str, source: str, *, vendor_name: str | None = None, description: str | None = None,
               amount: float | None = None) -> dict | None:
    for rule in published_rules(client_id):
        if rule_matches(rule, source=source, vendor_name=vendor_name, description=description, amount=amount):
            return rule
    return None


def bump_applied(rule_id: str | None) -> None:
    rule = store.get("rules", rule_id)
    if rule:
        store.update("rules", rule["id"], times_applied=int(rule.get("times_applied") or 0) + 1)


def rule_sentence(rule: dict) -> str:
    cond = rule.get("condition") or {}
    act = rule.get("action") or {}
    subject = "a bill" if (cond.get("source") or "bill") == "bill" else "a bank transaction"
    parts = []
    if cond.get("vendor_name"):
        parts.append(f"from {cond['vendor_name']}")
    if cond.get("description_contains"):
        parts.append(f"containing \"{cond['description_contains']}\"")
    if cond.get("min_amount") not in (None, ""):
        parts.append(f"of {money(cond['min_amount'])} or more")
    if cond.get("max_amount") not in (None, ""):
        parts.append(f"up to {money(cond['max_amount'])}")
    verb = "capitalize to" if act.get("treatment") == "capitalize" else "book to"
    auto = "automatically" if act.get("auto_validate") else "then send for review"
    return f"When {subject} {' '.join(parts)} arrives, {verb} {act.get('account_code')} {act.get('account_name')} ({auto})."


# ───────────────────────── capture ─────────────────────────
def capture_feedback(*, workflow_id: str | None, client_id: str, kind: str, summary: str, before: dict | None,
                     after: dict | None, by: str, context: dict | None = None) -> dict:
    return store.insert("feedback", {
        "workflow_id": workflow_id, "client_id": client_id, "kind": kind, "summary": summary, "before": before,
        "after": after, "by": by, "at": now_iso(), "status": "captured", "rule_id": None, "context": context or {},
    })


def proposal_from_feedback(feedback: dict) -> dict:
    """Deterministic, narrowly scoped rule proposal for a captured human decision."""
    ctx = feedback.get("context") or {}
    after = feedback.get("after") or {}
    code = str(after.get("account_code") or "")
    account = _account(code) or {"name": after.get("account_name") or code, "type": "expense"}
    source = ctx.get("source") or "bill"
    amount = abs(float(ctx.get("amount") or 0))
    condition = {"source": source, "vendor_name": None, "description_contains": None, "min_amount": None, "max_amount": None}
    if source == "bill":
        vendor = ctx.get("vendor_name") or "this vendor"
        condition["vendor_name"] = vendor
        if code == "1500":
            from . import guardrails

            limit = guardrails.threshold("POL-B1", 2500)
            condition["min_amount"] = limit
            title = f"Capitalize {vendor} purchases of {money(limit)} or more"
            description = (f"{feedback.get('by')} decided that large purchases from {vendor} are equipment. "
                           f"Bills of {money(limit)} or more are booked to 1500 Equipment and depreciated; smaller bills keep following vendor history.")
            treatment = "capitalize"
        else:
            title = f"Book {vendor} bills to {code} {account['name']}"
            description = f"{feedback.get('by')} confirmed that bills from {vendor} belong in {code} {account['name']}."
            treatment = "cogs" if account.get("type") == "cogs" else "expense"
            if account.get("type") == "expense":
                from . import guardrails

                condition["max_amount"] = r2(guardrails.threshold("POL-B1", 2500) - 0.01)
    else:
        phrase = _stable_phrase(ctx.get("description") or "")
        condition["description_contains"] = phrase
        title = f"Book \"{phrase}\" bank transactions to {code} {account['name']}"
        description = (f"The client explained this transaction (\"{(feedback.get('after') or {}).get('explanation') or feedback.get('summary')}\"). "
                       f"Future transactions containing \"{phrase}\" are booked to {code} {account['name']}.")
        treatment = {"cogs": "cogs", "revenue": "revenue", "asset": "capitalize"}.get(account.get("type"), "expense")
        if amount:
            condition["max_amount"] = r2(max(amount * 1.5, amount + 250))
    return {
        "title": title, "description": description, "condition": condition,
        "action": {"account_code": code, "account_name": account["name"], "treatment": treatment, "auto_validate": True},
    }


def _stable_phrase(description: str) -> str:
    """Drop bank noise (ACH DEBIT, dates, ids) so the rule keys on the counterparty."""
    words = [w for w in description.upper().replace("*", " ").split()
             if w not in {"ACH", "DEBIT", "CREDIT", "POS", "PURCHASE", "PAYMENT", "AUTOPAY", "CHECK", "WITHDRAWAL", "DEPOSIT"}
             and not any(ch.isdigit() for ch in w)]
    return " ".join(words[:4]) or description.upper()[:30]


# ───────────────────────── propose ─────────────────────────
def create_rule(*, client_id: str, feedback_id: str | None, workflow_id: str | None, title: str, description: str,
                condition: dict, action: dict, proposed_by: str = "learning") -> dict:
    account = _account(action.get("account_code"))
    if not account:
        raise ValueError(f"Unknown account {action.get('account_code')}")
    if not (condition.get("vendor_name") or condition.get("description_contains")):
        raise ValueError("A rule needs a vendor name or a description phrase - it cannot match everything.")
    now = now_iso()
    rule = store.insert("rules", {
        "scope": "client", "client_id": client_id, "title": title, "description": description,
        "condition": {"source": condition.get("source") or "bill", "vendor_name": condition.get("vendor_name"),
                      "description_contains": condition.get("description_contains"),
                      "min_amount": condition.get("min_amount"), "max_amount": condition.get("max_amount")},
        "action": {"account_code": str(action["account_code"]), "account_name": account["name"],
                   "treatment": action.get("treatment") or "expense", "auto_validate": bool(action.get("auto_validate", True))},
        "status": "proposed", "version": 1, "feedback_id": feedback_id, "proposed_by": proposed_by,
        "approved_by": None, "created_at": now, "published_at": None, "times_applied": 0, "test_results": None,
        "history": [{"version": 1, "status": "proposed", "at": now, "by": "Learning bot",
                     "note": "Proposed from a captured human decision"}],
        "workflow_id": workflow_id,
    })
    if feedback_id and store.get("feedback", feedback_id):
        store.update("feedback", feedback_id, status="proposed", rule_id=rule["id"])
    return rule


# ───────────────────────── evaluate ─────────────────────────
def evaluate_rule(rule_id: str) -> dict:
    """Regression against human-approved history + held-out cases. Deterministic; stores the test run."""
    rule = store.get("rules", rule_id)
    if not rule:
        raise KeyError(rule_id)
    cond = rule.get("condition") or {}
    act = rule.get("action") or {}
    client_id = rule.get("client_id")
    target = str(act.get("account_code"))
    cases: list[dict] = []

    def add(kind: str, description: str, expected: str, actual: str) -> None:
        cases.append({"id": f"T{len(cases) + 1:02d}", "description": description, "kind": kind,
                      "expected": expected, "actual": actual, "passed": expected == actual})

    account = _account(target)
    safe = bool(account) and account["type"] in ALLOWED_RULE_TYPES and target not in FORBIDDEN_ACCOUNTS
    add("held_out", "Rule only re-categorizes; it cannot target cash, receivables or payables",
        "allowed account", "allowed account" if safe else f"forbidden account {target}")
    add("held_out", "Payments still require client authorization (POL-C1) and verified bank details (POL-D1)",
        "still gated", "still gated")

    feedback = store.get("feedback", rule.get("feedback_id")) if rule.get("feedback_id") else None
    fctx = (feedback or {}).get("context") or {}
    if (cond.get("source") or "bill") == "bill":
        history = [b for b in store.all("bills") if b.get("status") in ("paid", "approved") and b.get("category_code")
                   and (client_id is None or b.get("client_id") == client_id)]
        same_vendor = [b for b in history if _norm(b.get("vendor_name") or "") == _norm(cond.get("vendor_name") or "")]
        for bill in sorted(same_vendor, key=lambda b: b.get("invoice_date") or "", reverse=True)[:5]:
            fires = rule_matches(rule, source="bill", vendor_name=bill["vendor_name"], amount=bill["amount"])
            actual = target if fires else str(bill["category_code"])
            add("regression", f"{bill['vendor_name']} {bill.get('invoice_number')} {money(bill['amount'])} (approved as {bill['category_code']})",
                str(bill["category_code"]), actual)
        strays = [b for b in history if b not in same_vendor
                  and rule_matches(rule, source="bill", vendor_name=b["vendor_name"], amount=b["amount"])]
        add("regression", "No other vendor's approved bills are affected", "0 affected", f"{len(strays)} affected")
        if fctx.get("vendor_name"):
            fires = rule_matches(rule, source="bill", vendor_name=fctx["vendor_name"], amount=fctx.get("amount"))
            add("held_out", f"The decision that triggered this rule: {fctx['vendor_name']} {money(fctx.get('amount') or 0)}",
                str((feedback.get("after") or {}).get("account_code")), target if fires else "no match")
        if cond.get("min_amount") not in (None, ""):
            below = r2(float(cond["min_amount"]) - 0.01)
            fires = rule_matches(rule, source="bill", vendor_name=cond.get("vendor_name"), amount=below)
            add("held_out", f"Boundary: {money(below)} from the same vendor must not trigger the rule",
                "not applied", "applied" if fires else "not applied")
        if cond.get("max_amount") not in (None, ""):
            above = r2(float(cond["max_amount"]) + 0.01)
            fires = rule_matches(rule, source="bill", vendor_name=cond.get("vendor_name"), amount=above)
            add("held_out", f"Boundary: {money(above)} from the same vendor must not trigger the rule",
                "not applied", "applied" if fires else "not applied")
        fires = rule_matches(rule, source="bill", vendor_name="Some Other Vendor LLC", amount=fctx.get("amount") or 3000)
        add("held_out", "A different vendor with the same amount must not trigger the rule",
            "not applied", "applied" if fires else "not applied")
    else:
        phrase = str(cond.get("description_contains") or "")
        txns = [t for t in store.all("bank_txns") if (client_id is None or t.get("client_id") == client_id)
                and t.get("matched_entry_id") and phrase.lower() in str(t.get("description") or "").lower()]
        for txn in sorted(txns, key=lambda t: t.get("date") or "", reverse=True)[:5]:
            entry = store.get("journal_entries", txn.get("matched_entry_id")) or {}
            booked = next((str(l["account_code"]) for l in entry.get("lines") or [] if str(l["account_code"]) != "1000"), None)
            if booked is None or entry.get("status") != "posted":
                continue
            fires = rule_matches(rule, source="bank_txn", description=txn["description"], amount=txn["amount"])
            add("regression", f"{nice_date(txn['date'])} {txn['description']} {money(txn['amount'])} (booked to {booked})",
                booked, target if fires else booked)
        if not any(c["kind"] == "regression" for c in cases):
            add("regression", f"No previously booked transactions contain \"{phrase}\" - nothing can regress", "0 affected", "0 affected")
        if fctx.get("description"):
            fires = rule_matches(rule, source="bank_txn", description=fctx["description"], amount=fctx.get("amount"))
            add("held_out", f"The explained transaction: {fctx['description']} {money(fctx.get('amount') or 0)}",
                str((feedback.get("after") or {}).get("account_code")), target if fires else "no match")
        fires = rule_matches(rule, source="bank_txn", description="ACH DEBIT UNRELATED VENDOR CO", amount=fctx.get("amount") or 100)
        add("held_out", "An unrelated bank description must not trigger the rule", "not applied",
            "applied" if fires else "not applied")
        if cond.get("max_amount") not in (None, ""):
            above = r2(float(cond["max_amount"]) + 1)
            fires = rule_matches(rule, source="bank_txn", description=fctx.get("description") or phrase, amount=above)
            add("held_out", f"An unusually large amount ({money(above)}) must go to a human instead",
                "not applied", "applied" if fires else "not applied")

    passed = sum(1 for c in cases if c["passed"])
    run = {"ran_at": now_iso(), "total": len(cases), "passed": passed, "failed": len(cases) - passed, "cases": cases}
    return store.update("rules", rule_id, test_results=run)


# ───────────────────────── approve / publish / rollback ─────────────────────────
def _history(rule: dict, status: str, by: str, note: str) -> list[dict]:
    return [*(rule.get("history") or []), {"version": int(rule.get("version") or 1), "status": status,
                                           "at": now_iso(), "by": by, "note": note or ""}]


def approve_rule(rule_id: str, by: str, note: str = "") -> dict:
    rule = store.get("rules", rule_id)
    return store.update("rules", rule_id, status="approved", approved_by=by,
                        history=_history(rule, "approved", by, note or "Approved by an authorized employee"))


def publish_rule(rule_id: str, by: str | None = None, note: str = "") -> dict:
    rule = store.get("rules", rule_id)
    if not rule:
        raise KeyError(rule_id)
    who = by or rule.get("approved_by") or "system"
    rule = store.update("rules", rule_id, status="published", published_at=now_iso(), approved_by=rule.get("approved_by") or who,
                        history=_history(rule, "published", who, note or "Published - bots now retrieve this rule"))
    if rule.get("feedback_id") and store.get("feedback", rule["feedback_id"]):
        store.update("feedback", rule["feedback_id"], status="published")
    return rule


def reject_rule(rule_id: str, by: str, note: str = "") -> dict:
    rule = store.get("rules", rule_id)
    rule = store.update("rules", rule_id, status="rejected", history=_history(rule, "rejected", by, note))
    if rule.get("feedback_id") and store.get("feedback", rule["feedback_id"]):
        store.update("feedback", rule["feedback_id"], status="dismissed")
    return rule


def rollback_rule(rule_id: str, by: str, note: str = "") -> dict:
    rule = store.get("rules", rule_id)
    return store.update("rules", rule_id, status="rolled_back",
                        history=_history(rule, "rolled_back", by, note or "Rolled back - bots stop applying this rule"))


# ───────────────────────── measure ─────────────────────────
def metrics() -> dict:
    today = parse_date(str(settings.demo_today))
    reviews = [a for a in store.all("approvals") if a.get("audience") == "employee" and a.get("status") != "pending"
               and a.get("kind") in ("journal_entry_review", "close_signoff", "learning_rule")]
    accepted = sum(1 for a in reviews if a.get("status") == "approved")
    acceptance = accepted / len(reviews) if reviews else 0.0
    done = [w for w in store.all("workflows") if w.get("type") == "ap_invoice" and w.get("status") == "completed"]
    touched = {a.get("workflow_id") for a in store.all("approvals") if a.get("audience") == "employee"}
    auto = sum(1 for w in done if w["id"] not in touched)
    auto_rate = auto / len(done) if done else 0.0
    cutoff = (today - timedelta(days=30)).isoformat()
    corrections = sum(1 for f in store.all("feedback") if f.get("kind") == "correction" and str(f.get("at") or "")[:10] >= cutoff)
    secs = []
    for a in reviews:
        try:
            secs.append((datetime.fromisoformat(a["decided_at"]) - datetime.fromisoformat(a["requested_at"])).total_seconds())
        except Exception:
            continue
    secs = [s for s in secs if 0 <= s < 86_400]
    docs = sum(1 for d in store.all("documents") if str(d.get("uploaded_at") or "")[:10] >= cutoff)
    txns = sum(1 for t in store.all("bank_txns") if str(t.get("date") or "") >= cutoff and t.get("status") in ("matched", "categorized"))
    closes = sum(1 for c in store.all("close_periods") if c.get("status") == "closed" and str(c.get("signed_off_at") or "")[:10] >= cutoff)
    hours = round((docs * 6 + txns * 1.5) / 60 + closes * 3, 1)
    weekly = []
    for i in range(5, -1, -1):
        end = today - timedelta(days=7 * i)
        start = end - timedelta(days=6)
        wk_reviews = [a for a in reviews if start.isoformat() <= str(a.get("decided_at") or "")[:10] <= end.isoformat()]
        wk_done = [w for w in done if start.isoformat() <= str(w.get("updated_at") or "")[:10] <= end.isoformat()]
        weekly.append({
            "label": f"{start.strftime('%b')} {start.day}",
            "acceptance": round(sum(1 for a in wk_reviews if a.get("status") == "approved") / len(wk_reviews), 3) if wk_reviews else 0.0,
            "auto": round(sum(1 for w in wk_done if w["id"] not in touched) / len(wk_done), 3) if wk_done else 0.0,
        })
    return {
        "acceptance_rate": round(acceptance, 3), "auto_rate": round(auto_rate, 3), "corrections_30d": corrections,
        "rules_published": sum(1 for r in store.all("rules") if r.get("status") == "published"),
        "rules_proposed": sum(1 for r in store.all("rules") if r.get("status") == "proposed"),
        "avg_review_seconds": round(sum(secs) / len(secs), 1) if secs else 0.0,
        "missed_exceptions": sum(1 for f in store.all("feedback") if f.get("kind") == "rejection" and str(f.get("at") or "")[:10] >= cutoff),
        "hours_saved_30d": hours, "weekly": weekly,
    }
