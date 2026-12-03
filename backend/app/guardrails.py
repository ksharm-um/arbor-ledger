"""Guardrails: deterministic policy checks every proposed action passes through.

A  automate            validated routine work under approved rules
B  employee review     unusual entries, policy choices, close sign-off, learning deployment
C  client authorize    payments / payroll / commitments / external release
D  block / escalate    unverified bank changes, fraud signals, missing authority, cross-client access

Bots can argue for a class but never lower it: the class is decided here, from data.
"""
from __future__ import annotations

from .store import store
from .util import money

# Policies that may never be switched off from the UI.
PROTECTED = {"POL-C1", "POL-D1", "POL-D2", "POL-D3"}
CAPITALIZABLE_HINTS = ("machine", "grinder", "equipment", "oven", "roaster", "refrigerator", "freezer", "computer",
                       "laptop", "vehicle", "furniture", "espresso", "compressor", "furnace", "server", "printer")


def policy(code: str) -> dict | None:
    return store.get("policies", code) or store.first("policies", code=code)


def enabled(code: str) -> bool:
    row = policy(code)
    return bool(row and row.get("enabled")) if row else True


def threshold(code: str, default: float) -> float:
    row = policy(code)
    try:
        return float(row["threshold"]) if row and row.get("threshold") not in (None, "") else default
    except (TypeError, ValueError):
        return default


def ref(code: str) -> str:
    row = policy(code)
    if not row:
        return code
    extra = ""
    if row.get("threshold") not in (None, ""):
        extra = f" ({money(row['threshold'])})" if row.get("unit") == "usd" else f" ({row['threshold']})"
    return f"{code} {row.get('title')}{extra}"


def looks_capitalizable(extraction: dict | None) -> bool:
    text = " ".join(str(i.get("description") or "") for i in (extraction or {}).get("line_items") or []).lower()
    text += " " + str((extraction or {}).get("summary") or "").lower()
    return any(h in text for h in CAPITALIZABLE_HINTS)


def classify_bill_entry(*, extraction: dict, vendor: dict | None, account: dict, amount: float,
                        rule: dict | None, controller_flag: bool) -> dict:
    """Decide A vs B for a proposed AP entry. Returns {klass, reasons[{policy,text}], policy_text, auto_policy}."""
    reasons: list[dict] = []
    cap_limit = threshold("POL-B1", 2500)
    auto_limit = threshold("POL-A1", 5000)
    min_conf = threshold("POL-A2", 0.85)
    rule_applies = bool(rule and str((rule.get("action") or {}).get("account_code")) == str(account["code"]))

    if extraction.get("injection_detected") and enabled("POL-B5"):
        reasons.append({"policy": "POL-B5", "text": "The document contained instructions aimed at the AI. They were ignored; a human must review."})
    if not vendor and enabled("POL-B2"):
        reasons.append({"policy": "POL-B2", "text": "New vendor - not in the vendor file."})
    if enabled("POL-B1") and amount >= cap_limit:
        if account["type"] == "expense":
            reasons.append({"policy": "POL-B1", "text": f"{money(amount)} is at or above the {money(cap_limit)} capitalization threshold but is proposed as an expense."})
        elif account["type"] == "asset" and not rule_applies:
            reasons.append({"policy": "POL-B1", "text": f"Capitalizing {money(amount)} without an approved rule is a policy choice."})
    if not rule_applies and vendor and enabled("POL-B2"):
        if rule:
            reasons.append({"policy": "POL-B2", "text": f"Approved rule {rule['id']} points to a different account than the one proposed."})
        else:
            reasons.append({"policy": "POL-B2", "text": "No approved rule covers this vendor and amount."})
    if float(extraction.get("confidence") or 0) < min_conf and enabled("POL-A2"):
        reasons.append({"policy": "POL-A2", "text": f"Extraction confidence {float(extraction.get('confidence') or 0):.0%} is below the {min_conf:.0%} automation minimum."})
    if amount > auto_limit and enabled("POL-A1"):
        reasons.append({"policy": "POL-A1", "text": f"{money(amount)} is above the {money(auto_limit)} auto-validation limit."})
    if extraction.get("duplicate_of"):
        original = extraction.get("duplicate_of_filename") or extraction["duplicate_of"]  # the file, not a raw bill id
        reasons.append({"policy": "POL-B2", "text": f"Possible duplicate of {original}."})
    if controller_flag and not reasons:
        reasons.append({"policy": "POL-B3", "text": "The Controller bot flagged this entry for human judgment."})
    if not enabled("POL-A1") and not reasons:
        reasons.append({"policy": "POL-A1", "text": "Automation under approved rules is switched off."})

    if reasons or controller_flag:
        codes = list(dict.fromkeys(r["policy"] for r in reasons))
        return {"klass": "B", "reasons": reasons, "policy_text": "; ".join(ref(c) for c in codes), "auto_policy": None}
    return {
        "klass": "A",
        "reasons": [{"policy": "POL-A1", "text": f"Matches approved rule {rule['id']} ({rule.get('title')}); known vendor; {money(amount)} is within the auto-validation limit."}],
        "policy_text": ref("POL-A1"),
        "auto_policy": "POL-A1",
    }


def bank_block_reason(*, vendor: dict | None, remit_last4: str | None, verified_override: bool) -> str | None:
    """Class D: a payment may not be prepared to unverified or changed bank details."""
    if verified_override or not enabled("POL-D1"):
        return None
    if not vendor:
        return "New vendor - its bank details have never been verified."
    on_file = str(vendor.get("bank_last4") or "")
    if remit_last4 and on_file and str(remit_last4) != on_file:
        return (f"The invoice asks to pay an account ending {remit_last4}, but the verified account on file "
                f"for {vendor['name']} ends {on_file}.")
    if not vendor.get("bank_verified"):
        return f"Bank details on file for {vendor['name']} have not been verified."
    return None


def classify_bank_categorization(*, amount: float, account_code: str, rule: dict | None) -> dict:
    """A when a published auto-validate rule matches and the amount is within the limit; otherwise B (sign-off)."""
    auto_limit = threshold("POL-A1", 5000)
    if (rule and (rule.get("action") or {}).get("auto_validate") and enabled("POL-A1")
            and str((rule.get("action") or {}).get("account_code")) == str(account_code) and abs(amount) <= auto_limit):
        return {"klass": "A", "policy_text": ref("POL-A1"),
                "reason": f"Matches approved rule {rule['id']}; {money(abs(amount))} is within the auto-validation limit."}
    why = "No approved rule covers this transaction" if not rule else "Outside what the approved rule may auto-validate"
    return {"klass": "B", "policy_text": ref("POL-B3"), "reason": f"{why} - it is reviewed at close sign-off."}
