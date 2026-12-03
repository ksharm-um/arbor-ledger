"""Employee portal backend (accountant / controller): supervise, resolve, approve, teach.

Starting a month-end close fires the webhook that starts workflow 2.
"""
from __future__ import annotations

import os
import re
from urllib.parse import urlparse

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import Response

from . import accounting, bots, comms, decisions, engine, grok, guardrails, learning, runner, tools, views
from .auth import employee_user
from .config import ROUTINES, settings
from .events import emit, log_event
from .out import (approval_out, client_out, close_out, event_out, feedback_out, memory_out, policy_out, rule_out,
                  task_out, user_out, webhook_out, workflow_out)
from .store import store
from .util import now_iso, period_label

router = APIRouter(prefix="/api/employee")


def _client(client_id: str) -> dict:
    row = store.get("clients", client_id)
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")
    return row


def _wf(workflow_id: str) -> dict:
    row = store.get("workflows", workflow_id)
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return row


# ───────────────────────── command center ─────────────────────────
@router.get("/command-center")
async def command_center(user: dict = Depends(employee_user)) -> dict:
    return await views.command_center()


@router.post("/command-center/briefing")
async def refresh_briefing(user: dict = Depends(employee_user)) -> dict:
    result = await views.briefing(force=True)
    emit(["activity"])
    return result


# ───────────────────────── clients ─────────────────────────
@router.get("/clients")
def clients(user: dict = Depends(employee_user)) -> list[dict]:
    return [views.portfolio_row(c) for c in store.all("clients")]


@router.get("/accounts")
def accounts(user: dict = Depends(employee_user)) -> list[dict]:
    return accounting.accounts()


@router.get("/clients/{client_id}")
def client(client_id: str, user: dict = Depends(employee_user)) -> dict:
    # reading Client 360 does not mark the thread read; opening the thread does (POST /messages/{client_id}/read)
    _client(client_id)
    return views.client_360(client_id)


@router.get("/clients/{client_id}/ledger")
def ledger(client_id: str, period: str | None = None, account: str | None = None, user: dict = Depends(employee_user)) -> list[dict]:
    _client(client_id)
    rows = store.find("journal_entries", client_id=client_id)
    if period:
        rows = [r for r in rows if str(r.get("period") or str(r.get("date"))[:7]) == period]
    if account:
        rows = [r for r in rows if any(str(l.get("account_code")) == str(account) for l in r.get("lines") or [])]
    rows.sort(key=lambda r: (str(r.get("date") or ""), r["id"]), reverse=True)
    return [accounting.entry_out(r) for r in rows[:400]]


@router.get("/clients/{client_id}/reports/pnl")
def pnl(client_id: str, period: str | None = None, user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    return accounting.pnl(client_id, period)


@router.get("/clients/{client_id}/reports/balance-sheet")
def balance_sheet(client_id: str, as_of: str | None = None, user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    return accounting.balance_sheet(client_id, as_of)


@router.get("/clients/{client_id}/reports/cash-flow")
def cash_flow(client_id: str, period: str | None = None, user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    return accounting.cash_flow(client_id, period)


@router.get("/clients/{client_id}/reports/trial-balance")
def trial_balance(client_id: str, as_of: str | None = None, user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    return accounting.trial_balance(client_id, as_of)


@router.get("/clients/{client_id}/client-view")
def client_view(client_id: str, user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    return views.client_home(client_id)


@router.post("/clients/{client_id}/memory")
def add_memory(client_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    _client(client_id)
    note = str(payload.get("note") or "").strip()
    if not note:
        raise HTTPException(status_code=422, detail="Write the note first")
    kind = payload.get("kind") if payload.get("kind") in ("preference", "policy", "context") else "preference"
    row = store.insert("memory", {"client_id": client_id, "kind": kind, "note": note[:1000], "created_by": user["name"],
                                  "created_at": now_iso()})
    log_event(client_id=client_id, actor_type="employee", actor=user["name"], kind="learning",
              title="Client memory added", detail=note[:240])
    return memory_out(row)


@router.delete("/clients/{client_id}/memory/{memory_id}")
def delete_memory(client_id: str, memory_id: str, user: dict = Depends(employee_user)) -> dict:
    row = store.get("memory", memory_id)
    if not row or row.get("client_id") != client_id:
        raise HTTPException(status_code=404, detail="Note not found")
    store.delete("memory", memory_id)
    return {"ok": True}


# ───────────────────────── workflows & decisions ─────────────────────────
@router.get("/workflows")
def workflows(status: str | None = None, client_id: str | None = None, type: str | None = None,
              user: dict = Depends(employee_user)) -> list[dict]:
    rows = store.all("workflows")
    if status:
        rows = [w for w in rows if w.get("status") == status]
    if client_id:
        rows = [w for w in rows if w.get("client_id") == client_id]
    if type:
        rows = [w for w in rows if w.get("type") == type]
    rows.sort(key=lambda w: w.get("updated_at") or "", reverse=True)
    return [workflow_out(w) for w in rows[:200]]


@router.get("/workflows/{workflow_id}")
def workflow(workflow_id: str, user: dict = Depends(employee_user)) -> dict:
    return views.workflow_detail(_wf(workflow_id))


@router.post("/workflows/{workflow_id}/retry")
def retry_workflow(workflow_id: str, user: dict = Depends(employee_user)) -> dict:
    wf = _wf(workflow_id)
    if wf.get("status") not in ("failed", "blocked", "paused"):
        raise HTTPException(status_code=409, detail="Only failed, blocked or paused workflows can be retried")
    if any(a["status"] == "pending" for a in store.find("approvals", workflow_id=workflow_id)):
        raise HTTPException(status_code=409, detail="This workflow is waiting on a decision - decide it instead of retrying")
    bot = engine.acting_bot({**wf, "status": "running"})
    if bot and bots.is_paused(bot):
        raise HTTPException(status_code=409, detail=f"{bots.bot_name(bot)} is paused - resume it first")
    for task in store.find("tasks", workflow_id=workflow_id):
        if task.get("status") == "failed":
            store.update("tasks", task["id"], status="queued", updated_at=now_iso())
    engine.resume(workflow_id)
    log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="employee", actor=user["name"], kind="status",
              title=f"{user['name']} retried the workflow", detail=f"Stage '{wf.get('stage')}' re-queued.")
    runner.dispatch(workflow_id, "workflow.retry")
    return workflow_out(engine.get(workflow_id))


@router.post("/workflows/{workflow_id}/cancel")
def cancel_workflow(workflow_id: str, user: dict = Depends(employee_user)) -> dict:
    wf = _wf(workflow_id)
    if wf.get("status") in engine.TERMINAL:
        raise HTTPException(status_code=409, detail=f"The workflow is already {wf['status']}")
    ctx = wf.get("context") or {}
    bill = store.get("bills", ctx.get("bill_id")) if ctx.get("bill_id") else None
    if bill and bill.get("status") == "paid":
        raise HTTPException(status_code=409, detail="The payment already executed - this workflow can no longer be cancelled")
    if bill:
        entry = store.get("journal_entries", bill.get("entry_id"))
        if entry and entry.get("status") == "proposed":
            accounting.reject_entry(entry["id"], "rejected")
        if not entry or entry.get("status") != "posted":
            store.update("bills", bill["id"], status="rejected")
        else:
            store.update("bills", bill["id"], status="approved")
    doc = store.get("documents", ctx.get("document_id")) if ctx.get("document_id") else None
    if doc and doc.get("status") not in ("processed", "paid", "duplicate"):
        store.update("documents", doc["id"], status="rejected")
    for entry_id in ctx.get("pending_entry_ids") or []:
        entry = store.get("journal_entries", entry_id)
        if entry and entry.get("status") == "proposed":
            accounting.reject_entry(entry_id, "rejected")
    if ctx.get("close_id") and store.get("close_periods", ctx["close_id"]):
        if store.get("close_periods", ctx["close_id"]).get("status") != "closed":
            store.update("close_periods", ctx["close_id"], status="open", workflow_id=None)
            for txn in store.find("bank_txns", client_id=wf["client_id"], status="needs_explanation"):
                store.update("bank_txns", txn["id"], status="unmatched")
    engine.finish(workflow_id, "cancelled", f"Cancelled by {user['name']}", actor_type="employee", actor=user["name"])
    return workflow_out(engine.get(workflow_id))


@router.get("/approvals")
def approvals(status: str = "pending", user: dict = Depends(employee_user)) -> list[dict]:
    rows = [a for a in store.all("approvals") if a.get("audience") == "employee"]
    if status == "pending":
        return views.pending_decisions()
    if status == "decided":
        rows = [a for a in rows if a.get("status") not in ("pending", "superseded")]
    rows.sort(key=lambda a: a.get("decided_at") or a.get("requested_at") or "", reverse=True)
    return [approval_out(a) for a in rows[:200]]


@router.get("/approvals/{approval_id}")
def approval(approval_id: str, user: dict = Depends(employee_user)) -> dict:
    row = store.get("approvals", approval_id)
    if not row:
        raise HTTPException(status_code=404, detail="Decision not found")
    return views.approval_detail(row)


@router.post("/approvals/{approval_id}/decide")
async def decide(approval_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    if not store.get("approvals", approval_id):
        raise HTTPException(status_code=404, detail="Decision not found")
    try:
        row, resume = decisions.decide(approval_id, user, payload)
    except decisions.DecisionError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    if resume and row.get("workflow_id"):
        runner.dispatch(row["workflow_id"], "approval.decided")
    views.reset_briefing()
    return approval_out(row)


@router.post("/close/start")
async def start_close(payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    client_id = str(payload.get("client_id") or "")
    period = str(payload.get("period") or settings.demo_period).strip()
    _client(client_id)
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period):
        raise HTTPException(status_code=422, detail="period must be YYYY-MM, for example 2026-11")
    latest = str(settings.demo_period)
    if period > latest:
        raise HTTPException(status_code=422, detail=f"{period_label(period)} has not ended yet. {period_label(latest)} is "
                                                    "the latest month that can be closed.")
    try:
        wf = engine.create_close_workflow(client_id, period, user["name"])
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    runner.dispatch(wf["id"], "close.requested")  # webhook -> Grok Bot routine (or the in-app Grok runner)
    views.reset_briefing()
    return workflow_out(engine.get(wf["id"]))


@router.get("/close")
def close_periods(client_id: str | None = None, user: dict = Depends(employee_user)) -> list[dict]:
    rows = store.find("close_periods", client_id=client_id) if client_id else store.all("close_periods")
    rows = sorted(rows, key=lambda c: (c.get("period") or "", c["id"]), reverse=True)
    return [close_out(c) for c in rows]


# ───────────────────────── AI workforce ─────────────────────────
@router.get("/bots")
def workforce(user: dict = Depends(employee_user)) -> dict:
    return {"bots": [bots.bot_out(b, task_out) for b in bots.BOT_IDS], "system_paused": bots.system_paused(), "ai": views.ai_mode()}


@router.get("/bots/{bot_id}")
def bot_detail(bot_id: str, user: dict = Depends(employee_user)) -> dict:
    if not bots.is_bot(bot_id):
        raise HTTPException(status_code=404, detail="Unknown bot")
    tasks = sorted(store.find("tasks", bot=bot_id), key=lambda t: t.get("updated_at") or "", reverse=True)
    active = {w["id"] for w in store.all("workflows") if w.get("status") in engine.ACTIVE}
    queue = [t for t in tasks if t.get("status") in ("queued", "running", "awaiting_employee", "awaiting_client", "blocked")
             and t.get("workflow_id") in active]
    recent = [t for t in tasks if t not in queue][:15]
    events = sorted([e for e in store.all("events") if e.get("actor") == bot_id or e.get("to_bot") == bot_id],
                    key=lambda e: (e.get("ts") or "", e["id"]), reverse=True)[:40]
    return {
        "bot": bots.bot_out(bot_id, task_out), "template": bots.template(bot_id),
        "tools": [t for t in tools.tool_specs() if bot_id in t["bots"]],
        "queue": [task_out(t) for t in queue], "recent": [task_out(t) for t in recent],
        "events": [event_out(e) for e in events],
    }


@router.post("/bots/{bot_id}/pause")
def pause_bot(bot_id: str, user: dict = Depends(employee_user)) -> dict:
    if not bots.is_bot(bot_id):
        raise HTTPException(status_code=404, detail="Unknown bot")
    bots.set_paused(bot_id, True)
    log_event(actor_type="employee", actor=user["name"], kind="guardrail", verdict="D",
              title=f"{user['name']} paused the {bots.bot_name(bot_id)} bot", detail="It may not start new work until resumed.")
    runner.pause_running()  # its running workflows (any driver) wait as 'paused', so a resume hands them back
    emit(["bots", "admin"])
    return bots.bot_out(bot_id, task_out)


@router.post("/bots/{bot_id}/resume")
def resume_bot(bot_id: str, user: dict = Depends(employee_user)) -> dict:
    if not bots.is_bot(bot_id):
        raise HTTPException(status_code=404, detail="Unknown bot")
    bots.set_paused(bot_id, False)
    log_event(actor_type="employee", actor=user["name"], kind="status", title=f"{user['name']} resumed the {bots.bot_name(bot_id)} bot")
    runner.resume_paused()
    emit(["bots", "admin"])
    return bots.bot_out(bot_id, task_out)


@router.post("/system/pause")
def pause_all(user: dict = Depends(employee_user)) -> dict:
    settings.update(system_paused=True)
    log_event(actor_type="employee", actor=user["name"], kind="guardrail", verdict="D",
              title=f"EMERGENCY PAUSE: {user['name']} paused all bots", detail="No bot may start new work until an employee resumes.")
    paused = runner.pause_running()  # running workflows (any driver) wait as 'paused', so a resume hands them back
    emit(["bots", "admin"])
    return {"system_paused": True, "paused_workflows": paused}


@router.post("/system/resume")
def resume_all(user: dict = Depends(employee_user)) -> dict:
    settings.update(system_paused=None)
    log_event(actor_type="employee", actor=user["name"], kind="status", title=f"{user['name']} resumed all bots")
    resumed = runner.resume_paused()
    emit(["bots", "admin"])
    return {"system_paused": False, "resumed_workflows": resumed}


@router.get("/tasks")
def tasks(status: str | None = None, user: dict = Depends(employee_user)) -> list[dict]:
    rows = store.find("tasks", status=status) if status else store.all("tasks")
    rows = sorted(rows, key=lambda t: (t.get("updated_at") or "", t["id"]), reverse=True)
    return [task_out(t) for t in rows[:250]]


@router.post("/tasks/{task_id}/redirect")
def redirect_task(task_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    task = store.get("tasks", task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    wf = _wf(task["workflow_id"])
    if wf.get("status") in engine.TERMINAL:
        raise HTTPException(status_code=409, detail=f"The workflow is already {wf['status']}")
    if task.get("stage") != wf.get("stage"):
        raise HTTPException(status_code=409, detail=f"Only the current step can be redirected - the workflow is at '{wf.get('stage')}'")
    if any(a["status"] == "pending" for a in store.find("approvals", workflow_id=wf["id"])):
        raise HTTPException(status_code=409, detail="This step is waiting on a human decision - decide it instead")
    instruction = str(payload.get("instruction") or "").strip()
    new_bot = str(payload.get("bot") or "").strip()
    if not instruction and not new_bot:
        raise HTTPException(status_code=422, detail="Give an instruction or pick a bot to reassign to")
    changes: dict = {"updated_at": now_iso()}
    if instruction:
        changes["instruction"] = instruction[:1000]
    if new_bot and new_bot != task.get("bot"):
        if not bots.is_bot(new_bot):
            raise HTTPException(status_code=422, detail="Unknown bot")
        # contract C6: a step goes only to a bot that holds every tool the step needs (no borrowed tools)
        missing = tools.missing_tools(wf["type"], wf["stage"], new_bot)
        if missing:
            raise HTTPException(status_code=422, detail=(
                f"{bots.bot_name(new_bot)} cannot take this step: it does not hold {', '.join(missing)}. "
                "Pick a bot that holds the step's tools."))
        ctx = engine.context(wf)
        overrides = dict(ctx.get("step_overrides") or {})
        overrides[wf["stage"]] = new_bot
        engine.set_context(wf["id"], step_overrides=overrides)
        changes["bot"] = new_bot
    store.update("tasks", task_id, **changes)
    engine.resume(wf["id"], instruction=instruction or None)
    log_event(workflow_id=wf["id"], client_id=wf["client_id"], actor_type="employee", actor=user["name"], kind="handoff",
              title=f"{user['name']} redirected '{task['title']}'", to_bot=changes.get("bot") or task.get("bot"),
              detail=(f"Reassigned to {bots.bot_name(new_bot)}. " if changes.get("bot") else "") + (instruction or ""))
    runner.dispatch(wf["id"], "task.redirected")
    return task_out(store.get("tasks", task_id))


@router.get("/handoffs")
def handoffs(limit: int = 60, user: dict = Depends(employee_user)) -> list[dict]:
    rows = sorted(store.all("events"), key=lambda e: (e.get("ts") or "", e["id"]), reverse=True)
    return [event_out(e) for e in rows[:max(1, min(limit, 300))]]


@router.get("/webhooks")
def webhooks(user: dict = Depends(employee_user)) -> list[dict]:
    rows = sorted(store.all("webhook_log"), key=lambda h: (h.get("ts") or "", h["id"]), reverse=True)
    return [webhook_out(h) for h in rows[:200]]


@router.get("/tools")
def tool_registry(user: dict = Depends(employee_user)) -> list[dict]:
    return tools.tool_specs()


# ───────────────────────── knowledge & learning ─────────────────────────
@router.get("/knowledge")
def knowledge(user: dict = Depends(employee_user)) -> dict:
    rules = sorted(store.all("rules"), key=lambda r: r["id"])
    feedback = sorted(store.all("feedback"), key=lambda f: f.get("at") or "", reverse=True)
    order = {"A": 0, "B": 1, "C": 2, "D": 3}
    policies = sorted(store.all("policies"), key=lambda p: (order.get(p.get("klass"), 9), p["id"]))
    return {"rules": [rule_out(r) for r in rules], "feedback": [feedback_out(f) for f in feedback],
            "policies": [policy_out(p) for p in policies], "skills": bots.skills(), "metrics": learning.metrics()}


def _rule(rule_id: str) -> dict:
    row = store.get("rules", rule_id)
    if not row:
        raise HTTPException(status_code=404, detail="Rule not found")
    return row


def _pending_rule_approval(rule_id: str) -> dict | None:
    for a in store.find("approvals", kind="learning_rule", status="pending"):
        if ((a.get("action") or {}).get("payload") or {}).get("rule_id") == rule_id:
            return a
    return None


@router.post("/knowledge/rules/{rule_id}/test")
def test_rule(rule_id: str, user: dict = Depends(employee_user)) -> dict:
    _rule(rule_id)
    rule = learning.evaluate_rule(rule_id)
    run = rule["test_results"]
    log_event(client_id=rule.get("client_id"), actor_type="employee", actor=user["name"], kind="learning",
              title=f"Re-ran tests for {rule_id}: {run['passed']}/{run['total']} passed", evidence_refs=[rule_id])
    return rule_out(rule)


async def _decide_rule(rule_id: str, user: dict, decision: str, note: str | None) -> dict:
    rule = _rule(rule_id)
    pending = _pending_rule_approval(rule_id)
    if pending:
        try:
            row, resume = decisions.decide(pending["id"], user, {"decision": decision, "note": note or ""})
        except decisions.DecisionError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
        if resume and row.get("workflow_id"):
            runner.dispatch(row["workflow_id"], "approval.decided")
        return rule_out(store.get("rules", rule_id))
    if rule.get("status") != "proposed":
        raise HTTPException(status_code=409, detail=f"Only proposed rules can be decided - this one is {rule.get('status')}")
    if decision == "approve":
        if not rule.get("test_results"):
            learning.evaluate_rule(rule_id)
        learning.approve_rule(rule_id, user["name"], note or "")
        rule = learning.publish_rule(rule_id, by=user["name"])
        log_event(client_id=rule.get("client_id"), actor_type="employee", actor=user["name"], kind="learning",
                  title=f"{user['name']} approved and published {rule_id}: {rule['title']}", evidence_refs=[rule_id])
    else:
        if not (note or "").strip():
            raise HTTPException(status_code=422, detail="A note is required to reject a rule")
        rule = learning.reject_rule(rule_id, user["name"], note or "")
        log_event(client_id=rule.get("client_id"), actor_type="employee", actor=user["name"], kind="learning",
                  title=f"{user['name']} rejected {rule_id}", detail=note or "", evidence_refs=[rule_id])
    return rule_out(rule)


@router.post("/knowledge/rules/{rule_id}/approve")
async def approve_rule(rule_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    return await _decide_rule(rule_id, user, "approve", payload.get("note"))


@router.post("/knowledge/rules/{rule_id}/reject")
async def reject_rule(rule_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    return await _decide_rule(rule_id, user, "reject", payload.get("note"))


@router.post("/knowledge/rules/{rule_id}/rollback")
def rollback_rule(rule_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    rule = _rule(rule_id)
    if rule.get("status") != "published":
        raise HTTPException(status_code=409, detail="Only published rules can be rolled back")
    note = str(payload.get("note") or "").strip()
    if not note:
        raise HTTPException(status_code=422, detail="Say why the rule is being rolled back")
    rule = learning.rollback_rule(rule_id, user["name"], note)
    log_event(client_id=rule.get("client_id"), actor_type="employee", actor=user["name"], kind="learning",
              title=f"{user['name']} rolled back {rule_id}", detail=note, evidence_refs=[rule_id])
    return rule_out(rule)


@router.post("/knowledge/feedback/{feedback_id}/propose")
def propose_from_feedback(feedback_id: str, user: dict = Depends(employee_user)) -> dict:
    fb = store.get("feedback", feedback_id)
    if not fb:
        raise HTTPException(status_code=404, detail="Feedback not found")
    if fb.get("status") != "captured":
        raise HTTPException(status_code=409, detail=f"This feedback is already {fb.get('status')}")
    if not (fb.get("after") or {}).get("account_code"):
        raise HTTPException(status_code=422, detail="This decision does not point to one account, so no rule can be derived from it")
    proposal = learning.proposal_from_feedback(fb)
    try:
        rule = learning.create_rule(client_id=fb["client_id"], feedback_id=fb["id"], workflow_id=None, **proposal)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    rule = learning.evaluate_rule(rule["id"])
    run = rule["test_results"]
    sentence = learning.rule_sentence(rule)
    engine.create_approval(
        wf=None, client_id=fb["client_id"], kind="learning_rule", audience="employee", klass="B",
        title=f"Approve rule: {rule['title']}", summary=sentence,
        recommendation=f"{run['passed']}/{run['total']} test cases passed.",
        impact="Matching items are booked this way automatically from now on. Payments still need the client's authorization. The rule can be rolled back.",
        policy=guardrails.ref("POL-B4"),
        evidence=[{"type": "note", "id": fb["id"], "label": "The decision it comes from", "detail": fb.get("summary")},
                  {"type": "rule", "id": rule["id"], "label": rule["title"], "detail": sentence}],
        action_type="publish_rule", action_description=f"Publish {rule['id']} v{rule['version']}: {sentence}",
        payload={"rule_id": rule["id"], "version": rule["version"], "condition": rule["condition"], "action": rule["action"]},
        requested_by="learning")
    log_event(client_id=fb["client_id"], actor_type="bot", actor="learning", kind="learning",
              title=f"Proposed {rule['id']}: {rule['title']}", detail=f"Requested by {user['name']} from captured feedback {fb['id']}.",
              evidence_refs=[rule["id"], fb["id"]])
    return rule_out(store.get("rules", rule["id"]))


@router.post("/knowledge/feedback/{feedback_id}/dismiss")
def dismiss_feedback(feedback_id: str, user: dict = Depends(employee_user)) -> dict:
    fb = store.get("feedback", feedback_id)
    if not fb:
        raise HTTPException(status_code=404, detail="Feedback not found")
    return feedback_out(store.update("feedback", feedback_id, status="dismissed"))


@router.patch("/knowledge/policies/{policy_id}")
def update_policy(policy_id: str, payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    row = store.get("policies", policy_id)
    if not row:
        raise HTTPException(status_code=404, detail="Policy not found")
    changes: dict = {}
    if "enabled" in payload:
        enabled = bool(payload["enabled"])
        if not enabled and (row.get("code") or row["id"]) in guardrails.PROTECTED:
            raise HTTPException(status_code=422, detail="This policy protects client money and cannot be switched off.")
        changes["enabled"] = enabled
    if payload.get("threshold") is not None:
        try:
            value = float(payload["threshold"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="The threshold must be a number")
        if value < 0 or (row.get("unit") == "confidence" and value > 1):
            raise HTTPException(status_code=422, detail="That threshold is out of range")
        if row.get("threshold") in (None, ""):
            raise HTTPException(status_code=422, detail="This policy has no threshold")
        changes["threshold"] = value
    if not changes:
        raise HTTPException(status_code=422, detail="Nothing to change")
    row = store.update("policies", policy_id, **changes)
    log_event(actor_type="employee", actor=user["name"], kind="guardrail", verdict=row.get("klass"),
              title=f"{user['name']} changed policy {row.get('code') or row['id']}",
              detail=", ".join(f"{k} = {v}" for k, v in changes.items()))
    return policy_out(row)


# ───────────────────────── messaging & search ─────────────────────────
@router.get("/messages")
def threads(user: dict = Depends(employee_user)) -> list[dict]:
    out = []
    for c in store.all("clients"):
        msgs = comms.thread(c["id"])
        out.append({"client": client_out(c), "messages": [comms.message_out(m) for m in msgs[-80:]],
                    "unread": comms.unread_count(c["id"], "firm")})
    out.sort(key=lambda t: (t["messages"][-1]["at"] if t["messages"] else ""), reverse=True)
    return out


@router.post("/messages/{client_id}/read")
def read_thread(client_id: str, user: dict = Depends(employee_user)) -> dict:
    """The employee opened this client's thread: its messages count as seen by the firm."""
    _client(client_id)
    comms.mark_read(client_id, "firm")
    emit(["messages"])
    return {"client_id": client_id, "unread": comms.unread_count(client_id, "firm")}


@router.post("/messages")
def send_message(payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    client_id = str(payload.get("client_id") or "")
    _client(client_id)
    body = str(payload.get("body") or "").strip()
    if not body:
        raise HTTPException(status_code=422, detail="Write a message first")
    comms.mark_read(client_id, "firm")
    row = comms.post_message(client_id, "employee", user["name"], body[:4000])
    log_event(client_id=client_id, actor_type="employee", actor=user["name"], kind="message",
              title=f"Message from {user['name']}", detail=body[:240], client_visible=True)
    return comms.message_out(row)


@router.get("/search")
def search(q: str = "", user: dict = Depends(employee_user)) -> list[dict]:
    return views.search(q)


# ───────────────────────── firm admin ─────────────────────────
@router.get("/admin/integrations")
def integrations(request: Request, user: dict = Depends(employee_user)) -> dict:
    result = views.integration_status()
    if getattr(request.state, "ledger_revision", None) is not None:
        result.update(bot_token="", bot_token_preview="", hosted_demo=True)
    return result


def _full_url(url: str, *schemes: str) -> bool:
    """One of the schemes and a host: 'https://' alone is not an address anything can be sent to."""
    try:
        parts = urlparse(url)
        return parts.scheme in schemes and bool(parts.hostname)
    except ValueError:
        return False


@router.post("/admin/integrations")
def update_integrations(payload: dict = Body(default={}), user: dict = Depends(employee_user), request: Request = None) -> dict:
    hosted = request is not None and getattr(request.state, "ledger_revision", None) is not None
    changes: dict = {}
    if "driver" in payload:
        if payload["driver"] not in ("auto", "native", "api", "sim"):
            raise HTTPException(status_code=422, detail="driver must be auto, native, api or sim")
        changes["bot_driver"] = payload["driver"]
    if "xai_api_key" in payload:
        changes["xai_api_key"] = str(payload["xai_api_key"] or "").strip()
    if payload.get("xai_model"):
        changes["xai_model"] = str(payload["xai_model"]).strip()
    if "public_base_url" in payload:
        url = str(payload["public_base_url"] or "").strip().rstrip("/")
        if url and not _full_url(url, "http", "https"):
            raise HTTPException(status_code=422, detail="Enter a full http:// or https:// URL")
        if hosted and url and url != os.environ.get("PUBLIC_BASE_URL", "").rstrip("/"):
            raise HTTPException(status_code=403, detail="Use this deployment's HTTPS address for Grok Bot callbacks.")
        changes["public_base_url"] = url
    if payload.get("native_timeout_seconds") is not None:
        try:
            seconds = int(payload["native_timeout_seconds"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="The timeout must be a whole number of seconds")
        if not 5 <= seconds <= 3600:
            raise HTTPException(status_code=422, detail="The timeout must be between 5 and 3600 seconds")
        changes["native_timeout_seconds"] = seconds
    routines = payload.get("routines")
    if routines is not None and (not isinstance(routines, list) or not all(isinstance(r, dict) for r in routines)):
        raise HTTPException(status_code=422, detail="routines must be a list of objects with key, webhook_url and webhook_key")
    for routine in routines or []:
        key = routine.get("key")
        if key not in ROUTINES:
            raise HTTPException(status_code=422, detail=f"Unknown routine '{key}'")
        if "webhook_url" in routine:
            url = str(routine["webhook_url"] or "").strip()
            if url and not _full_url(url, "https"):
                raise HTTPException(status_code=422, detail="Enter the routine's full POST to URL, starting with https://")
            if hosted and url:
                provisioned = os.environ.get(settings.ENV[f"grokbot_{key}_url"], "")
                if not provisioned or urlparse(provisioned).netloc.lower() != urlparse(url).netloc.lower():
                    raise HTTPException(status_code=422, detail="Use a webhook URL from the configured Grok Bot provider.")
            changes[f"grokbot_{key}_url"] = url
        if "webhook_key" in routine:
            changes[f"grokbot_{key}_key"] = str(routine["webhook_key"] or "").strip()
    if not changes:
        raise HTTPException(status_code=422, detail="Nothing to change")
    settings.update(keep_empty_secrets=hosted, **changes)
    safe = ", ".join(sorted(k for k in changes))
    log_event(actor_type="employee", actor=user["name"], kind="system", title=f"{user['name']} updated integration settings",
              detail=f"Changed: {safe}. Secrets are stored outside the workbook.")
    views.reset_briefing()
    emit(["admin", "bots"])
    return integrations(request, user) if hosted else views.integration_status()


@router.post("/admin/test-grok")
async def test_grok(user: dict = Depends(employee_user)) -> dict:
    result = await grok.self_test()
    log_event(actor_type="employee", actor=user["name"], kind="system",
              title=f"Grok API test: {'OK' if result['ok'] else 'failed'}", detail=str(result.get("detail"))[:300])
    emit(["admin"])
    return result


@router.post("/admin/test-webhook")
async def test_webhook(payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    result = await runner.test_webhook(str(payload.get("routine") or ""))
    emit(["admin"])
    return result


@router.post("/admin/reset-demo")
def reset_demo(user: dict = Depends(employee_user)) -> dict:
    from . import seed_ops

    seed_ops.reset_all()
    views.reset_briefing()
    log_event(actor_type="employee", actor=user["name"], kind="system", title=f"{user['name']} reset the demo data",
              detail="Fictional dataset restored.")
    emit(["workflows", "approvals", "documents", "finance", "bots", "messages", "knowledge", "activity", "admin", "meetings",
          "billing", "connections"])
    return {"ok": True}


@router.get("/admin/audit")
def audit(limit: int = 200, kind: str | None = None, client_id: str | None = None, user: dict = Depends(employee_user)) -> list[dict]:
    rows = store.all("events")
    if kind:
        rows = [e for e in rows if e.get("kind") == kind]
    if client_id:
        rows = [e for e in rows if e.get("client_id") == client_id]
    rows.sort(key=lambda e: (e.get("ts") or "", e["id"]), reverse=True)
    return [event_out(e) for e in rows[:max(1, min(limit, 1000))]]


@router.get("/admin/users")
def users(user: dict = Depends(employee_user)) -> list[dict]:
    return [user_out(u) for u in sorted(store.all("users"), key=lambda u: (u.get("role") != "employee", u["id"]))]


@router.get("/admin/workbook")
def workbook(user: dict = Depends(employee_user)) -> Response:
    # built in memory from the data as it stands: never streamed from the file the writer may be rewriting
    return Response(content=store.workbook_bytes(),
                    media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="arbor_ledger.xlsx"'})


# ───────────────────────── Grok ─────────────────────────
@router.post("/assistant/chat")
async def chat(payload: dict = Body(default={}), user: dict = Depends(employee_user)) -> dict:
    from . import assistant

    return await assistant.chat("employee", user, payload.get("messages") or [], page=payload.get("page"),
                                client_id=payload.get("client_id"))
