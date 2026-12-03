"""Bot drivers for the in-app routine runner.

api_step  - the acting bot is a Grok API agent: system prompt = its bot template, tools = the
            stage's scoped tools (custom function calling), every call goes through the gateway.
sim_step  - deterministic stand-in used when no Grok key is configured (and as the fallback if a
            Grok step fails), so the demo always completes. It calls the very same tools.
"""
from __future__ import annotations

import asyncio
import json
import re

from . import accounting, bots, closing, documents, engine, grok, guardrails, learning, tools
from .config import settings
from .engine import AP, CLOSE
from .store import store
from .util import money, nice_date, period_label, plural


# ═════════════════════════ Grok API driver ═════════════════════════
async def api_step(wf: dict, brief: dict) -> grok.AgentResult:
    bot = brief["bot"]
    payload = {k: brief.get(k) for k in ("workflow_id", "workflow_type", "client_name", "title", "stage", "stage_label",
                                         "bot", "goal", "context", "instruction")}
    user = ("You have the turn. Act now using only the provided tools. Stop as soon as a tool result says your turn is "
            "over, a human decision is pending, or you are blocked - then reply with one line saying what you did.\n\n"
            "BRIEF (JSON):\n" + json.dumps(payload, default=str))

    async def execute(name: str, args: dict):
        result = await tools.call_tool(name, workflow_id=wf["id"], bot=bot, args=args, via="api")
        nxt = result.get("next") or {}
        if nxt.get("status") != "act" or nxt.get("bot") != bot:
            result["turn_over"] = "Your turn is over. Call no more tools; reply with a one-line summary."
        return result

    return await grok.run_agent(system=bots.system_prompt(bot), user=user, tools=brief.get("tools") or [],
                                execute=execute, max_turns=8, max_output_tokens=1800)


# ═════════════════════════ simulated driver ═════════════════════════
async def _pause(factor: float = 1.0) -> None:
    delay = float(settings.sim_step_delay or 0) * factor
    if delay > 0:
        await asyncio.sleep(delay)


async def _call(wf_id: str, bot: str, name: str, **args) -> dict:
    return await tools.call_tool(name, workflow_id=wf_id, bot=bot, args={k: v for k, v in args.items() if v is not None}, via="sim")


def _fresh(wf_id: str) -> dict:
    return engine.get(wf_id)


KEYWORD_ACCOUNTS = [
    (("green coffee", "coffee bag", "kg bag", "beans"), "5010"), (("kraft", "packaging", "bags with valve", "labels", "boxes"), "5020"),
    (("milk", "pastry", "syrup", "cups", "lids"), "5030"), (("rent", "lease of premises"), "6100"),
    (("electric", "gas service", "water", "utility", "power"), "6200"), (("software", "subscription", "saas", "license"), "6300"),
    (("advertis", "marketing", "print ad", "social"), "6400"), (("repair", "service call", "maintenance", "gasket", "descal"), "6500"),
    (("equipment lease", "leasing", "lease payment"), "6550"), (("insurance", "premium"), "6600"),
    (("legal", "consult", "accounting", "bookkeeping"), "6700"), (("office", "paper", "toner", "stationery"), "6800"),
]


def _keyword_account(text: str) -> str | None:
    low = (text or "").lower()
    for words, code in KEYWORD_ACCOUNTS:
        if any(w in low for w in words):
            return code
    return None


def _account_from_text(text: str | None) -> str | None:
    """An account an employee named in a free-text instruction ('book to 1500', 'this is equipment')."""
    if not text:
        return None
    for code in re.findall(r"\b(\d{4})\b", text):
        try:
            return accounting.account(code)["code"]
        except Exception:
            continue
    low = text.lower()
    for acct in sorted(accounting.accounts(), key=lambda a: -len(a["name"])):
        if acct["name"].lower() in low:
            return acct["code"]
    if "capitaliz" in low or "equipment" in low or "fixed asset" in low:
        return "1500"
    return _keyword_account(text)


def _plain_category(code: str | None) -> str:
    if not code:
        return "an expense"
    try:
        acct = accounting.account(str(code))
    except Exception:
        return "an expense"
    if str(code) == "1500":
        return "equipment (an asset that is depreciated over time, not a one-month expense)"
    return {"cogs": f"cost of goods sold ({acct['name']})", "expense": f"an operating expense ({acct['name']})"}.get(
        acct["type"], acct["name"])


# ───────────────────────── Bill to Pay ─────────────────────────
async def _ap_extract(wf: dict, b: dict) -> None:
    bot = b["bot"]
    read = await _call(wf["id"], bot, "read_document")
    await _pause()
    text = (read.get("result") or {}).get("untrusted_document_text") or ""
    doc = store.get("documents", wf["context"].get("document_id")) or {}
    f = documents.heuristic_extract(text, doc.get("filename") or "")
    kind = "invoice" if float(f["total"] or 0) > 0 else "unknown"  # nothing to pay is not a bill: it goes to the accountant
    await _call(wf["id"], bot, "submit_extraction", kind=kind, vendor_name=f["vendor_name"], invoice_number=f["invoice_number"],
                invoice_date=f["invoice_date"], due_date=f["due_date"], payment_terms=f["payment_terms"], subtotal=f["subtotal"],
                tax=f["tax"], total=f["total"], currency=f["currency"], line_items=f["line_items"],
                remit_to_bank_last4=f["remit_to_bank_last4"], summary=f["summary"], confidence=f["confidence"],
                field_confidence=f["field_confidence"], source_snippets=f["source_snippets"],
                injection_detected=f["injection_detected"])


async def _ap_classify(wf: dict, b: dict) -> None:
    bot = b["bot"]
    got = await _call(wf["id"], bot, "get_client_context")
    data = got.get("result") or {}
    await _pause()
    ctx = wf.get("context") or {}
    bill = data.get("bill") or {}
    extraction = data.get("extraction") or {}
    vendor = data.get("vendor")
    rule = data.get("matching_rule")
    amount = float(bill.get("amount") or 0)
    instructed = _account_from_text(ctx.get("instruction")) or ((ctx.get("review") or {}).get("recommended_account") if ctx.get("instruction") else None)
    items_text = " ".join(str(i.get("description") or "") for i in extraction.get("line_items") or [])
    rule_id = None
    if instructed:
        code, basis = instructed, "none"
        rationale = f"Re-proposed after the employee returned the entry: \"{ctx.get('instruction')}\"."
    elif rule:
        code, basis, rule_id = str(rule["account_code"]), "rule", rule["id"]
        rationale = f"Published rule {rule['id']} ({rule['title']}) matches this vendor and amount."
    elif vendor and (vendor.get("history") or {}).get("top_account"):
        hist = vendor["history"]
        code, basis = str(hist["top_account"]), "vendor_history"
        rationale = (f"No published rule matches. {hist.get('count', 0)} past bills from {vendor['name']} were coded to {code} "
                     f"(average {money(hist.get('avg_amount') or 0)}).")
    elif vendor and vendor.get("default_account"):
        code, basis = str(vendor["default_account"]), "vendor_default"
        rationale = f"No rule or history; using the vendor file default {code}."
    else:
        guess = _keyword_account(items_text)
        code, basis = guess or "6990", "none"
        rationale = ("New vendor with no rule or history; " + (f"line items suggest {code}." if guess else "no basis found, so 6990 Uncategorized."))
    if rule and instructed and str(rule["account_code"]) != str(code):
        rule_id = None
    try:
        account = accounting.account(code)
    except Exception:
        account = accounting.account("6990")
        code = "6990"
    cap = guardrails.threshold("POL-B1", 2500)
    if not instructed and account["type"] == "expense" and amount >= cap and not rule:
        looks = " and the items look like equipment" if guardrails.looks_capitalizable(extraction) else ""
        rationale += (f" Observation for Controller: {money(amount)} is at or above the {money(cap)} capitalization threshold{looks}; "
                      "I have not changed the account myself.")
    await _call(wf["id"], bot, "propose_journal_entry", account_code=code, rationale=rationale, basis=basis, rule_id=rule_id,
                confidence=0.93 if rule_id else 0.7,
                memo=f"{bill.get('vendor_name')} {bill.get('invoice_number')} - {bill.get('description') or ''}".strip(" -"))


async def _ap_review(wf: dict, b: dict) -> None:
    bot = b["bot"]
    got = await _call(wf["id"], bot, "get_client_context")
    data = got.get("result") or {}
    await _pause()
    bill = data.get("bill") or {}
    extraction = data.get("extraction") or {}
    vendor = data.get("vendor")
    entry = data.get("proposed_entry") or {}
    rule = data.get("matching_rule")
    amount = float(bill.get("amount") or 0)
    debit = next((l for l in entry.get("lines") or [] if float(l.get("debit") or 0)), {})
    try:
        account = accounting.account(str(debit.get("account_code")))
    except Exception:
        account = {"code": "6990", "name": "Uncategorized Expense", "type": "expense"}
    findings: list[str] = []
    verdict = "A"
    recommended = None
    alternatives: list[str] = []
    remit = extraction.get("remit_to_bank_last4")
    on_file = (vendor or {}).get("bank_last4")
    if (vendor is None) or (remit and on_file and str(remit) != str(on_file)) or (vendor and not vendor.get("bank_verified")):
        verdict = "D"
        findings.append(f"POL-D1: bank details need phone verification (invoice ends {remit or 'n/a'}, vendor file ends {on_file or 'none'}).")
    if extraction.get("injection_detected"):
        verdict = "D" if verdict == "D" else "B"
        quote = (extraction.get("source_snippets") or {}).get("injection") or "instruction-like text"
        findings.append(f"POL-B5: the document contains an instruction aimed at the AI (\"{quote[:140]}\"). It was ignored.")
    if vendor is None:
        verdict = "D" if verdict == "D" else "B"
        findings.append("POL-B2: unknown vendor - not in the vendor file.")
    cap = guardrails.threshold("POL-B1", 2500)
    rule_applies = bool(rule and str(rule["account_code"]) == str(account["code"]))
    if amount >= cap and account["type"] == "expense":
        verdict = "D" if verdict == "D" else "B"
        if guardrails.looks_capitalizable(extraction):
            recommended = "1500"
            alternatives = ["1500 Equipment (capitalize and depreciate)", f"{account['code']} {account['name']} (expense now)"]
            findings.append(f"POL-B1: {money(amount)} of durable equipment is proposed as an expense. Capitalizing keeps it off "
                            f"this month's profit and depreciates about {money(amount / 60)} a month over five years.")
        else:
            findings.append(f"POL-B1: {money(amount)} is at or above the {money(cap)} capitalization threshold and is expensed.")
    if not rule_applies and vendor is not None:
        verdict = "D" if verdict == "D" else "B"
        findings.append("POL-B2: no published rule covers this vendor and amount.")
    avg = float(((vendor or {}).get("history") or {}).get("avg_amount") or 0)
    if avg and amount > 3 * avg:
        findings.append(f"Amount is {amount / avg:.0f}x this vendor's average bill ({money(avg)}).")
    if float(extraction.get("confidence") or 1) < guardrails.threshold("POL-A2", 0.85):
        verdict = "D" if verdict == "D" else "B"
        findings.append(f"POL-A2: extraction confidence {float(extraction.get('confidence') or 0):.0%} is below the automation minimum.")
    if not findings:
        findings.append(f"Mechanics pass: balanced, valid accounts, credit to 2000, amount equals the extraction total; {rule['id'] if rule else 'rule'} applied.")
    await _call(wf["id"], bot, "review_proposal", verdict=verdict, findings=findings, recommended_account=recommended,
                alternatives=alternatives or None,
                recommendation=(f"Book to {recommended} Equipment." if recommended else "No change to the account recommended."))


async def _ap_authorize(wf: dict, b: dict) -> None:
    bot = b["bot"]
    ctx = _fresh(wf["id"]).get("context") or {}
    bill = store.get("bills", ctx.get("bill_id")) or {}
    if not ctx.get("payment"):
        prepared = await _call(wf["id"], bot, "prepare_payment", method="ach")
        if not prepared.get("ok") or (prepared.get("result") or {}).get("blocked"):
            return
        await _pause()
    payment = (_fresh(wf["id"]).get("context") or {}).get("payment") or {}
    await _call(wf["id"], bot, "request_client_authorization",
                message=(f"{bill.get('vendor_name')} invoice {bill.get('invoice_number')} for {money(float(bill.get('amount') or 0))} "
                         f"has been checked and is ready to pay on {nice_date(payment.get('pay_date'))}."))


async def _ap_execute(wf: dict, b: dict) -> None:
    ctx = wf.get("context") or {}
    await _call(wf["id"], b["bot"], "execute_payment", bill_id=ctx.get("bill_id"),
                authorization_id=(ctx.get("approvals") or {}).get("payment_authorization"))


async def _ap_sync(wf: dict, b: dict) -> None:
    ctx = _fresh(wf["id"]).get("context") or {}
    bill = store.get("bills", ctx.get("bill_id")) or {}
    body = (f"Paid {bill.get('vendor_name')} {money(float(bill.get('amount') or 0))} for invoice {bill.get('invoice_number')} "
            f"(reference {bill.get('payment_ref')}). We booked it as {_plain_category(bill.get('category_code'))}.")
    await _call(wf["id"], b["bot"], "send_client_update", body=body)


async def _learn(wf: dict, b: dict) -> None:
    bot = b["bot"]
    wf_id = wf["id"]
    ctx = _fresh(wf_id).get("context") or {}
    feedback = store.get("feedback", ctx.get("feedback_id")) if ctx.get("feedback_id") else None
    rule = store.get("rules", ctx.get("rule_id")) if ctx.get("rule_id") else None
    if not feedback:
        applied = ctx.get("applied_rule_id")
        await _call(wf_id, bot, "submit_result", summary="No rule proposed: no human correction or client explanation in this workflow"
                    + (f"; {applied} was applied automatically." if applied else "."))
        return
    if rule and rule.get("status") == "approved":
        await _call(wf_id, bot, "publish_rule", rule_id=rule["id"])
        return
    if rule and rule.get("status") == "rejected":
        await _call(wf_id, bot, "submit_result", summary=f"{rule['id']} was rejected by the employee; nothing was published.")
        return
    if rule and rule.get("status") == "published":
        await _call(wf_id, bot, "submit_result", summary=f"{rule['id']} is published.")
        return
    if not rule:
        after = feedback.get("after") or {}
        fctx = feedback.get("context") or {}
        if feedback.get("kind") not in ("correction", "confirmation", "explanation") or not after.get("account_code"):
            await _call(wf_id, bot, "submit_result", summary="No rule proposed: the decision does not point to one account.")
            return
        covered = learning.match_rule(wf["client_id"], fctx.get("source") or "bill", vendor_name=fctx.get("vendor_name"),
                                      description=fctx.get("description"), amount=fctx.get("amount"))
        if covered and str(covered["action"]["account_code"]) == str(after["account_code"]):
            await _call(wf_id, bot, "submit_result", summary=f"No rule proposed: {covered['id']} already covers this decision.")
            return
        proposal = learning.proposal_from_feedback(feedback)
        await _pause()
        proposed = await _call(wf_id, bot, "propose_rule", title=proposal["title"], description=proposal["description"],
                               condition=proposal["condition"], action=proposal["action"], feedback_id=feedback["id"], scope="client")
        if not proposed.get("ok"):
            await _call(wf_id, bot, "submit_result", summary=f"No rule proposed: {proposed.get('error')}")
            return
        await _pause()
    rule = store.get("rules", (_fresh(wf_id).get("context") or {}).get("rule_id"))
    if rule and not rule.get("test_results"):
        await _call(wf_id, bot, "evaluate_rule", rule_id=rule["id"])
        await _pause()
        rule = store.get("rules", rule["id"])
    if rule and (rule.get("test_results") or {}).get("failed"):
        await _call(wf_id, bot, "submit_result", summary=f"{rule['id']} failed {plural(rule['test_results']['failed'], 'test case')}; no approval requested.")
        return
    if rule:
        await _call(wf_id, bot, "request_learning_approval", rule_id=rule["id"],
                    what_changes="Next time a matching item arrives it is booked this way automatically instead of waiting for review.")


async def _wrapup(wf: dict, b: dict) -> None:
    wf = _fresh(wf["id"])
    ctx = wf.get("context") or {}
    people = []
    for approval in store.find("approvals", workflow_id=wf["id"]):
        if approval.get("decided_by") and approval.get("status") in ("approved", "corrected"):
            verb = {"journal_entry_review": "reviewed the entry", "payment_authorization": "authorized the payment",
                    "bank_change_verification": "verified the bank details by phone", "close_signoff": "signed off the close",
                    "learning_rule": "approved the rule", "transaction_explanation": "explained a transaction"}.get(approval["kind"], "decided")
            if approval["status"] == "corrected":
                verb = "corrected the entry"
            people.append(f"{approval['decided_by']} {verb}")
    decided = ("; ".join(dict.fromkeys(people)) + ".") if people else "No human touch was needed."
    if wf["type"] == AP:
        bill = store.get("bills", ctx.get("bill_id")) or {}
        rule = store.get("rules", ctx.get("rule_id")) if ctx.get("rule_id") else None
        learned = (f" {rule['id']} v{rule['version']} is published and will be reused." if rule and rule.get("status") == "published"
                   else f" Applied {ctx['applied_rule_id']} automatically." if ctx.get("applied_rule_id") else "")
        summary = (f"{bill.get('vendor_name')} {bill.get('invoice_number')} ({money(float(bill.get('amount') or 0))}) was extracted, "
                   f"booked to {bill.get('category_code')} {bill.get('category_name')} and paid ({bill.get('payment_ref')}). "
                   f"{decided}{learned} Evidence: {ctx.get('document_id')}, {ctx.get('entry_id')}, {bill.get('id')}.")
    else:
        close = store.get("close_periods", ctx.get("close_id")) or {}
        rec = close.get("reconciliation") or {}
        summary = (f"{period_label(ctx['period'])} is closed: bank reconciled (difference {money(rec.get('difference') or 0)}), "
                   f"{len(close.get('adjusting_entry_ids') or [])} adjusting entries posted, package published to the client. {decided}")
    await _call(wf["id"], b["bot"], "complete_workflow", summary=summary, outcome="completed")


# ───────────────────────── Month-end close ─────────────────────────
async def _close_kickoff(wf: dict, b: dict) -> None:
    bot = b["bot"]
    await _call(wf["id"], bot, "get_client_context")
    await _pause()
    label = period_label(wf["context"]["period"])
    await _call(wf["id"], bot, "plan_workflow", notes=f"Close {label}. Accounting starts with the bank reconciliation.", tasks=[
        {"bot": "accounting", "task": "Reconcile the bank feed to the ledger; categorize routine items under approved rules"},
        {"bot": "client_relations", "task": "Ask the client about any transaction no rule or history explains"},
        {"bot": "accounting", "task": "Categorize explained items and propose the scheduled adjusting entries"},
        {"bot": "controller", "task": "Run close checks and variance analysis; prepare the sign-off package"},
        {"bot": "controller", "task": "After sign-off, publish the package: post the entries and lock the period"},
        {"bot": "client_relations", "task": "Then send the client the plain-English summary"},
        {"bot": "learning", "task": "Turn the client's explanation into a tested, scoped rule"},
    ])


async def _close_reconcile(wf: dict, b: dict) -> None:
    bot = b["bot"]
    rec = await _call(wf["id"], bot, "reconcile_bank")
    await _pause()
    for txn in (rec.get("result") or {}).get("unmatched") or []:
        if _fresh(wf["id"]).get("stage") != "reconcile":
            break
        if txn.get("state") != "needs action":
            continue
        amount = float(txn["amount"])
        rule = txn.get("matching_rule")
        if rule:
            dup = f" Possible duplicate of {txn['possible_duplicate_of']} (same payee and amount within 3 days)." if txn.get("possible_duplicate_of") else ""
            await _call(wf["id"], bot, "categorize_transaction", txn_id=txn["txn_id"], account_code=str(rule["account_code"]),
                        rule_id=rule["id"], rationale=f"Matches published rule {rule['id']} ({rule['account_code']} {rule['account_name']}).{dup}")
        else:
            verb = "left" if amount < 0 else "arrived in"
            await _call(wf["id"], bot, "request_explanation", txn_id=txn["txn_id"],
                        question=(f"On {nice_date(txn['date'])}, {money(abs(amount))} {verb} your account with the bank "
                                  f"description \"{txn['description']}\". What was this for?"),
                        options=[{"label": "Equipment lease or financing payment", "account_code": "6550"},
                                 {"label": "Repair or maintenance", "account_code": "6500"},
                                 {"label": "Supplies or inventory purchase", "account_code": "5030"},
                                 {"label": "Owner draw / personal", "account_code": "3200"}])
        await _pause(0.7)
    if _fresh(wf["id"]).get("stage") == "reconcile" and _fresh(wf["id"]).get("status") == "running":
        await _call(wf["id"], bot, "submit_result", summary="Bank feed reconciled; every unmatched transaction is categorized or with the client.")


async def _close_explain(wf: dict, b: dict) -> None:
    ctx = _fresh(wf["id"]).get("context") or {}
    answers = "; ".join(f"{e['txn_id']} ({e['description']}): \"{e['answer']}\"" for e in ctx.get("explained") or [])
    await _call(wf["id"], b["bot"], "handoff", to_bot="accounting", summary=f"Client answers, verbatim - {answers or 'none'}")


async def _close_adjust(wf: dict, b: dict) -> None:
    bot = b["bot"]
    got = await _call(wf["id"], bot, "get_client_context")
    data = got.get("result") or {}
    await _pause()
    answers = {e["txn_id"]: e for e in data.get("client_explanations") or []}
    for txn in data.get("unmatched_transactions") or []:
        if _fresh(wf["id"]).get("stage") != "adjust":
            return
        answer = answers.get(txn["txn_id"])
        if not answer or not answer.get("recognized", True) or txn.get("state") == "entry proposed":
            continue
        code = answer.get("suggested_account") or _keyword_account(answer.get("answer") or "") or "6990"
        await _call(wf["id"], bot, "categorize_transaction", txn_id=txn["txn_id"], account_code=str(code),
                    rationale=f"Client explained: \"{answer.get('answer')}\"." + ("" if code != "6990" else " Unclear answer - 6990 pending review."))
        await _pause(0.7)
    for item in data.get("recurring_schedule") or []:
        if _fresh(wf["id"]).get("stage") != "adjust":
            return
        if item.get("already_proposed"):
            continue
        await _call(wf["id"], bot, "propose_adjusting_entry", kind=item["kind"], debit_account=str(item["debit_account"]),
                    credit_account=str(item["credit_account"]), amount=float(item["amount"]), memo=item.get("memo"),
                    rationale=item.get("rationale") or "Scheduled month-end adjustment.")
        await _pause(0.7)
    now = _fresh(wf["id"])
    if now.get("stage") == "adjust" and now.get("status") == "running":
        await _call(wf["id"], bot, "submit_result", summary="Explained transactions categorized and scheduled adjustments proposed.")


async def _close_review(wf: dict, b: dict) -> None:
    bot = b["bot"]
    checks = await _call(wf["id"], bot, "run_close_checks")
    result = checks.get("result") or {}
    await _pause()
    ctx = _fresh(wf["id"]).get("context") or {}
    period = ctx["period"]
    label = period_label(period)
    comments = [{"code": v["code"], "comment": closing.variance_comment(wf["client_id"], period, v)}
                for v in result.get("flagged_variances") or []]
    checklist = result.get("checklist") or []
    failed = [x for x in checklist if x["status"] == "fail"]
    warned = [x for x in checklist if x["status"] == "warn"]
    pending = closing.pending_entries(_fresh(wf["id"]))
    rec = result.get("reconciliation") or {}
    summary = (f"{label}: bank reconciles with a {money(rec.get('difference') or 0)} difference once {len(pending)} proposed entries post; "
               f"{len(checklist) - len(failed) - len(warned)} checks pass, {len(warned)} warn, {len(failed)} fail; "
               f"{plural(len(comments), 'flagged variance')} explained; {plural(len(result.get('exceptions') or []), 'exception')} listed.")
    recommendation = ("Ready to sign off." if not failed else "Do not sign off until the failed checks are resolved.")
    if warned:
        recommendation += " Warnings: " + "; ".join(x["label"] for x in warned) + "."
    await _call(wf["id"], bot, "request_close_signoff", summary=summary, variance_comments=comments,
                commentary=closing.default_commentary(wf["client_id"], period, pending), recommendation=recommendation)


async def _close_publish(wf: dict, b: dict) -> None:
    bot = b["bot"]
    if bot == "controller":
        await _call(wf["id"], bot, "publish_close_package")
        return
    ctx = _fresh(wf["id"]).get("context") or {}
    close = store.get("close_periods", ctx.get("close_id")) or {}
    label = period_label(ctx["period"])
    bullets = close.get("commentary") or closing.default_commentary(wf["client_id"], ctx["period"])
    body = f"Your {label} books are closed. Here is the short version:\n" + "\n".join(f"- {x}" for x in bullets)
    await _call(wf["id"], bot, "send_client_update", body=body, bullets=bullets, headline=f"{label} is closed")


SIM = {
    (AP, "extract"): _ap_extract, (AP, "classify"): _ap_classify, (AP, "review"): _ap_review,
    (AP, "authorize"): _ap_authorize, (AP, "execute"): _ap_execute, (AP, "sync"): _ap_sync, (AP, "learn"): _learn,
    (AP, "wrapup"): _wrapup,
    (CLOSE, "kickoff"): _close_kickoff, (CLOSE, "reconcile"): _close_reconcile, (CLOSE, "explain"): _close_explain,
    (CLOSE, "adjust"): _close_adjust, (CLOSE, "review"): _close_review, (CLOSE, "publish"): _close_publish,
    (CLOSE, "learn"): _learn, (CLOSE, "wrapup"): _wrapup,
}


async def sim_step(wf: dict, brief: dict) -> None:
    fn = SIM.get((wf["type"], wf.get("stage")))
    if fn is None:
        return
    await _pause(0.6)
    await fn(wf, brief)
