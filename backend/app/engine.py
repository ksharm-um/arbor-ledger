"""Event dispatcher & task registry: application-owned workflow, task and approval records.

Grok Bot (native), the Grok API orchestrator and the simulated driver all advance work only
through these records, so the two portals, the handoff feed and the audit trail share one
workflow id and one state machine.

Task lifecycle: queued -> running -> awaiting employee / client -> validated -> executed -> completed
Failures: retry, block, escalate.
"""
from __future__ import annotations

from . import bots
from .config import settings
from .events import log_event
from .store import store
from .util import now_iso, period_label, stable_hash

AP = "ap_invoice"
CLOSE = "month_end_close"
TERMINAL = {"completed", "failed", "rejected", "cancelled"}
ACTIVE = {"queued", "running", "awaiting_employee", "awaiting_client", "blocked", "paused"}

DEFS: dict[str, dict] = {
    AP: {
        "label": "Bill to Pay",
        "steps": [
            ("upload", "Upload", "client"),
            ("extract", "Extract", "document_intelligence"),
            ("classify", "Classify", "accounting"),
            ("review", "Review", "controller"),
            ("authorize", "Authorize", "cash_operations"),
            ("execute", "Execute", "system"),
            ("sync", "Sync", "client_relations"),
            ("learn", "Learn", "learning"),
        ],
    },
    CLOSE: {
        "label": "Month-end Close",
        "steps": [
            ("kickoff", "Kick-off", "chief_of_staff"),
            ("reconcile", "Reconcile", "accounting"),
            ("explain", "Client input", "client_relations"),
            ("adjust", "Adjust", "accounting"),
            ("review", "Review", "controller"),
            ("signoff", "Sign-off", "employee"),
            ("publish", "Publish", "controller"),
            ("learn", "Learn", "learning"),
        ],
    },
}

# which bot takes the turn at each stage ("execute" is run by backend code but requested by Cash Operations).
# The close's publish stage belongs to the Controller (publish_close_package); once the period is locked,
# Client Relations sends the client summary in the same stage (see acting_bot).
STAGE_BOT: dict[str, dict[str, str]] = {
    AP: {"extract": "document_intelligence", "classify": "accounting", "review": "controller",
         "authorize": "cash_operations", "execute": "cash_operations", "sync": "client_relations",
         "learn": "learning", "wrapup": "chief_of_staff"},
    CLOSE: {"kickoff": "chief_of_staff", "reconcile": "accounting", "explain": "client_relations",
            "adjust": "accounting", "review": "controller", "publish": "controller", "learn": "learning",
            "wrapup": "chief_of_staff"},
}

# what the work of each stage is, for handoff lines ("Cash Operations moved on to paying the bill")
STAGE_WORK: dict[str, dict[str, str]] = {
    AP: {"extract": "reading the invoice", "classify": "booking the bill", "review": "reviewing the entry",
         "authorize": "preparing the payment", "execute": "paying the bill", "sync": "telling the client",
         "learn": "learning from the decision", "wrapup": "closing out the workflow"},
    CLOSE: {"kickoff": "planning the close", "reconcile": "reconciling the bank", "explain": "collecting the client's answers",
            "adjust": "proposing the adjusting entries", "review": "running the close checks", "signoff": "the sign-off",
            "publish": "publishing the package", "learn": "learning from the client's answers",
            "wrapup": "closing out the workflow"},
}

TASK_TITLES: dict[str, dict[str, str]] = {
    AP: {
        "extract": "Read the invoice, extract fields with source links, check for duplicates",
        "classify": "Propose a balanced entry under approved client policies",
        "review": "Verify the proposal and flag anything that needs human judgment",
        "authorize": "Prepare the payment and request the client's authorization",
        "execute": "Request execution of the authorized payment",
        "sync": "Tell the client what happened",
        "learn": "Turn the human decision into a tested, scoped rule",
        "wrapup": "Close out the workflow and summarize",
    },
    CLOSE: {
        "kickoff": "Plan the close and delegate",
        "reconcile": "Reconcile the bank feed to the ledger",
        "explain": "Collect the client's explanations for unknown transactions",
        "adjust": "Categorize explained items and propose adjusting entries",
        "review": "Run close checks and variance analysis; prepare the sign-off package",
        "publish": "Publish the signed-off package; Client Relations then sends the client the plain-English summary",
        "learn": "Turn the client's explanation into a tested, scoped rule",
        "wrapup": "Close out the workflow and summarize",
    },
}


# ───────────────────────── basic accessors ─────────────────────────
def get(workflow_id: str) -> dict:
    wf = store.get("workflows", workflow_id)
    if not wf:
        raise KeyError(f"workflow {workflow_id} not found")
    return wf


def context(wf: dict) -> dict:
    return dict(wf.get("context") or {})


def touch(workflow_id: str, **changes) -> dict:
    return store.update("workflows", workflow_id, updated_at=now_iso(), **changes)


def set_context(workflow_id: str, **values) -> dict:
    """Merge values into the workflow context and bump its revision (progress marker)."""
    ctx = context(get(workflow_id))
    for key, value in values.items():
        if value is None:
            ctx.pop(key, None)
        else:
            ctx[key] = value
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    return touch(workflow_id, context=ctx)


def rev(wf: dict) -> int:
    return int((wf.get("context") or {}).get("rev") or 0)


def step_keys(wf: dict) -> list[str]:
    return [s["key"] for s in wf.get("steps") or []]


def acting_bot(wf: dict) -> str | None:
    ctx = wf.get("context") or {}
    override = (ctx.get("step_overrides") or {}).get(wf.get("stage"))
    if override:
        return override
    if wf["type"] == CLOSE and wf.get("stage") == "publish":
        # the Controller publishes the signed-off package, then Client Relations tells the client
        close = store.get("close_periods", ctx.get("close_id"))
        return "client_relations" if close and close.get("status") == "closed" else "controller"
    return STAGE_BOT.get(wf["type"], {}).get(wf.get("stage"))


def previous_bot(wf: dict) -> str | None:
    """The bot that completed the previous stage (it may still add a handoff note)."""
    return (wf.get("context") or {}).get("last_bot")


def set_step(workflow_id: str, key: str, status: str, *, summary: str | None = None,
             waiting_on: str | None = None) -> dict:
    wf = get(workflow_id)
    steps = [dict(s) for s in wf.get("steps") or []]
    now = now_iso()
    for s in steps:
        if s["key"] != key:
            continue
        s["status"] = status
        if status in ("running", "waiting", "blocked") and not s.get("started_at"):
            s["started_at"] = now
        if status in ("done", "skipped", "failed", "rejected", "cancelled"):
            s["started_at"] = s.get("started_at") or now
            s["finished_at"] = now
        if status in ("running", "pending"):
            s["finished_at"] = None
        if summary is not None:
            s["summary"] = summary
        s["waiting_on"] = waiting_on if status in ("waiting", "blocked") else None
    return touch(workflow_id, steps=steps)


def task_for(workflow_id: str, stage: str) -> dict | None:
    return store.first("tasks", workflow_id=workflow_id, stage=stage)


def set_task(workflow_id: str, stage: str, status: str, result: str | None = None, attempt: bool = False) -> dict | None:
    task = task_for(workflow_id, stage)
    if not task:
        return None
    changes: dict = {"status": status, "updated_at": now_iso()}
    if result is not None:
        changes["result_summary"] = result
    if attempt:
        changes["attempts"] = int(task.get("attempts") or 0) + 1
    return store.update("tasks", task["id"], **changes)


def _evidence_refs(ctx: dict) -> list[str]:
    return [str(ctx[k]) for k in ("document_id", "bill_id", "entry_id", "close_id", "rule_id") if ctx.get(k)]


# ───────────────────────── transitions ─────────────────────────
def advance(workflow_id: str, to_stage: str, *, summary: str | None = None, note: str | None = None,
            skip: bool = False, log_handoff: bool = True) -> dict:
    """Finish the current step and start `to_stage`, logging a structured bot-to-bot handoff."""
    wf = get(workflow_id)
    from_stage = wf.get("stage")
    ctx = context(wf)
    note = note or ctx.pop("handoff_note", None)
    ctx.pop("instruction", None)
    keys = step_keys(wf)
    if from_stage in keys:
        set_step(workflow_id, from_stage, "skipped" if skip else "done", summary=summary)
    prev_task = set_task(workflow_id, from_stage, "completed", summary) if from_stage else None
    from_bot = acting_bot(wf)  # who was acting (step overrides and the close's two-part publish included)
    to_bot = acting_bot({**wf, "stage": to_stage, "context": ctx})
    if to_stage in keys:
        set_step(workflow_id, to_stage, "running")
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    ctx["last_bot"] = from_bot
    wf = touch(workflow_id, stage=to_stage, status="running", context=ctx, error=None)
    next_task = set_task(workflow_id, to_stage, "running")
    if to_bot and log_handoff:
        actor = from_bot or "system"
        log_event(
            workflow_id=workflow_id, client_id=wf["client_id"],
            actor_type="bot" if bots.is_bot(actor) else "system", actor=actor, kind="handoff",
            title=handoff_title(wf["type"], from_bot, to_bot, to_stage),
            detail=note or summary or "", to_bot=to_bot, evidence_refs=_evidence_refs(ctx),
            meta={"client_id": wf["client_id"], "task_id": (next_task or {}).get("id"),
                  "parent_task_id": (prev_task or {}).get("id"), "status": "running", "result": summary,
                  "policy_version": ctx.get("policy_version")},
        )
    return wf


def handoff_title(wf_type: str, from_bot: str | None, to_bot: str, to_stage: str) -> str:
    """'Accounting handed off to Controller'; one bot keeping the work: 'Cash Operations moved on to paying the bill';
    after a person's decision (no bot handing off): 'Controller started publishing the package'."""
    work = STAGE_WORK.get(wf_type, {}).get(to_stage) or to_stage
    if not bots.is_bot(from_bot):
        return f"{bots.bot_name(to_bot)} started {work}"
    if from_bot == to_bot:
        return f"{bots.bot_name(from_bot)} moved on to {work}"
    return f"{bots.bot_name(from_bot)} handed off to {bots.bot_name(to_bot)}"


def wait_for(workflow_id: str, who: str, *, summary: str | None = None) -> dict:
    """Park the workflow on a human decision (who = 'employee' | 'client')."""
    wf = get(workflow_id)
    stage = wf.get("stage")
    if stage in step_keys(wf):
        set_step(workflow_id, stage, "waiting", waiting_on=who, summary=summary)
    set_task(workflow_id, stage, f"awaiting_{who}")
    ctx = context(wf)
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    return touch(workflow_id, status=f"awaiting_{who}", context=ctx)


def block(workflow_id: str, reason: str) -> dict:
    wf = get(workflow_id)
    stage = wf.get("stage")
    if stage in step_keys(wf):
        set_step(workflow_id, stage, "blocked", waiting_on="employee", summary=reason)
    set_task(workflow_id, stage, "blocked", reason)
    ctx = context(wf)
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    return touch(workflow_id, status="blocked", error=reason, context=ctx)


def resume(workflow_id: str, *, stage: str | None = None, instruction: str | None = None) -> dict:
    """Put the workflow back into 'running' at its (or the given) stage so a bot takes the next turn."""
    wf = get(workflow_id)
    stage = stage or wf.get("stage")
    keys = step_keys(wf)
    if stage in keys:
        # steps after the resumed stage go back to pending (used when a human returns work to the bots); a step
        # before it that is still open (a forward jump) is finished, so the rail never shows two live steps
        idx = keys.index(stage)
        now = now_iso()
        steps = [dict(s) for s in get(workflow_id).get("steps") or []]
        for i, s in enumerate(steps):
            if i > idx and s["status"] not in ("pending",):
                s.update(status="pending", started_at=None, finished_at=None, summary=None, waiting_on=None)
            elif i < idx and s["status"] in ("running", "waiting", "blocked"):
                s.update(status="done", finished_at=now, waiting_on=None)
                task = task_for(workflow_id, s["key"])
                if task and task.get("status") not in ("completed", "validated", "executed"):
                    store.update("tasks", task["id"], status="completed", updated_at=now)
        touch(workflow_id, steps=steps)
        set_step(workflow_id, stage, "running")
    set_task(workflow_id, stage, "running")
    ctx = context(get(workflow_id))
    if instruction:
        ctx["instruction"] = instruction
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    return touch(workflow_id, stage=stage, status="running", error=None, context=ctx)


def to_wrapup(workflow_id: str, summary: str) -> dict:
    """All eight steps are done; the Chief of Staff closes out."""
    wf = get(workflow_id)
    if wf.get("stage") in step_keys(wf):
        set_step(workflow_id, wf["stage"], "done", summary=summary)
    set_task(workflow_id, wf.get("stage"), "completed", summary)
    ctx = context(get(workflow_id))
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    from_bot = acting_bot(wf) or "system"
    ctx["last_bot"] = from_bot
    wf = touch(workflow_id, stage="wrapup", status="running", context=ctx)
    set_task(workflow_id, "wrapup", "running")
    log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="bot" if bots.is_bot(from_bot) else "system",
              actor=from_bot, kind="handoff", title=handoff_title(wf["type"], from_bot, "chief_of_staff", "wrapup"),
              detail=summary, to_bot="chief_of_staff", evidence_refs=_evidence_refs(ctx))
    return wf


def complete(workflow_id: str, summary: str, actor: str = "chief_of_staff") -> dict:
    wf = get(workflow_id)
    for task in store.find("tasks", workflow_id=workflow_id):
        if task.get("status") not in ("completed", "failed"):
            store.update("tasks", task["id"], status="completed", updated_at=now_iso(),
                         result_summary=task.get("result_summary") or ("Workflow completed" if task["stage"] != "wrapup" else summary))
    ctx = context(wf)
    ctx["summary"] = summary
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    wf = touch(workflow_id, status="completed", context=ctx, error=None, lease_owner=None, lease_expires_at=None)
    log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="bot" if bots.is_bot(actor) else "system",
              actor=actor, kind="status", title=f"Workflow completed: {wf['title']}", detail=summary)
    return wf


def finish(workflow_id: str, status: str, summary: str, *, actor_type: str = "system", actor: str = "system",
           client_visible: bool = False, client_title: str | None = None) -> dict:
    """Terminal non-success end: failed | rejected | cancelled. The stopped step says which (only a real failure is
    'failed')."""
    wf = get(workflow_id)
    stage = wf.get("stage")
    if stage in step_keys(wf):
        set_step(workflow_id, stage, status if status in ("rejected", "cancelled") else "failed", summary=summary)
    for task in store.find("tasks", workflow_id=workflow_id):
        if task.get("status") not in ("completed", "validated", "executed"):
            store.update("tasks", task["id"], status="failed", updated_at=now_iso(), result_summary=summary)
    for approval in store.find("approvals", workflow_id=workflow_id, status="pending"):
        store.update("approvals", approval["id"], status="superseded", decided_at=now_iso(),
                     decision_note=f"Workflow {status}")
    ctx = context(get(workflow_id))
    ctx["summary"] = summary
    ctx["rev"] = int(ctx.get("rev") or 0) + 1
    wf = touch(workflow_id, status=status, error=summary if status == "failed" else None, context=ctx,
               lease_owner=None, lease_expires_at=None)
    log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type=actor_type, actor=actor, kind="status",
              title=f"Workflow {status}: {wf['title']}", detail=summary, client_visible=client_visible,
              client_title=client_title)
    return wf


# ───────────────────────── creation ─────────────────────────
def _new_steps(wf_type: str) -> list[dict]:
    return [{"key": key, "label": label, "actor": actor, "status": "pending", "started_at": None,
             "finished_at": None, "summary": None, "waiting_on": None} for key, label, actor in DEFS[wf_type]["steps"]]


def _create_tasks(wf: dict, first_stage: str) -> None:
    parent = None
    now = now_iso()
    for stage, bot in STAGE_BOT[wf["type"]].items():
        task = store.insert("tasks", {
            "workflow_id": wf["id"], "client_id": wf["client_id"], "bot": bot, "stage": stage,
            "title": TASK_TITLES[wf["type"]][stage], "status": "running" if stage == first_stage else "queued",
            "parent_task_id": parent, "attempts": 0, "lease_expires_at": None, "created_at": now, "updated_at": now,
            "result_summary": None, "instruction": None,
        })
        parent = task["id"]


def create_ap_workflow(client_id: str, doc: dict, created_by: str) -> dict:
    now = now_iso()
    steps = _new_steps(AP)
    steps[0].update(status="done", started_at=now, finished_at=now, summary=f"{doc['filename']} uploaded by {created_by}")
    steps[1].update(status="running", started_at=now)
    wf = store.insert("workflows", {
        "type": AP, "client_id": client_id, "title": f"Invoice: {doc['filename']}", "status": "running",
        "stage": "extract", "steps": steps, "created_at": now, "updated_at": now, "created_by": created_by,
        "subject_type": "document", "subject_id": doc["id"], "amount": None, "risk": "low",
        "driver": settings.effective_driver(AP), "context": {"document_id": doc["id"], "rev": 0, "approvals": {}},
        "lease_owner": None, "lease_expires_at": None, "error": None,
    })
    store.update("documents", doc["id"], workflow_id=wf["id"])
    _create_tasks(wf, "extract")
    log_event(workflow_id=wf["id"], client_id=client_id, actor_type="client", actor=created_by, kind="upload",
              title=f"{created_by} uploaded {doc['filename']}", client_title=f"You uploaded {doc['filename']}",
              detail="Sent to Document Intelligence.", evidence_refs=[doc["id"]], client_visible=True)
    log_event(workflow_id=wf["id"], client_id=client_id, kind="system",
              title=f"Workflow {wf['id']} created - tasks queued for the bot workforce",
              detail="Bill to Pay: extract, classify, review, authorize, execute, sync, learn.")
    return wf


def create_close_workflow(client_id: str, period: str, created_by: str) -> dict:
    existing = store.first("close_periods", client_id=client_id, period=period)
    if existing and existing.get("status") == "closed":
        raise ValueError(f"{period_label(period)} is already closed for this client.")
    if existing and existing.get("workflow_id"):
        running = store.get("workflows", existing["workflow_id"])
        if running and running.get("status") in ACTIVE:
            raise ValueError(f"The {period_label(period)} close is already in progress ({running['id']}).")
    now = now_iso()
    fresh = {"status": "in_progress", "checklist": [], "exceptions": [], "variances": [], "adjusting_entry_ids": [],
             "reconciliation": None, "signed_off_by": None, "signed_off_at": None, "commentary": None, "package": None,
             "published_at": None}
    if existing:
        close = store.update("close_periods", existing["id"], **fresh)
    else:
        close = store.insert("close_periods", {"client_id": client_id, "period": period, **fresh})
    client = store.get("clients", client_id) or {}
    steps = _new_steps(CLOSE)
    steps[0].update(status="running", started_at=now)
    wf = store.insert("workflows", {
        "type": CLOSE, "client_id": client_id, "title": f"{period_label(period)} close - {client.get('name', client_id)}",
        "status": "running", "stage": "kickoff", "steps": steps, "created_at": now, "updated_at": now,
        "created_by": created_by, "subject_type": "close", "subject_id": close["id"], "amount": None, "risk": "medium",
        "driver": settings.effective_driver(CLOSE),
        "context": {"period": period, "close_id": close["id"], "rev": 0, "approvals": {}, "pending_entry_ids": [],
                    "explain_approval_ids": [], "explained": [], "adjustments": []},
        "lease_owner": None, "lease_expires_at": None, "error": None,
    })
    store.update("close_periods", close["id"], workflow_id=wf["id"])
    _create_tasks(wf, "kickoff")
    log_event(workflow_id=wf["id"], client_id=client_id, actor_type="employee", actor=created_by, kind="status",
              title=f"{period_label(period)} close started", detail="Webhook fired to the Chief of Staff routine.",
              evidence_refs=[close["id"]])
    return wf


# ───────────────────────── decision packages ─────────────────────────
def create_approval(*, wf: dict | None, client_id: str, kind: str, audience: str, klass: str, title: str, summary: str,
                    recommendation: str, impact: str, policy: str, evidence: list[dict], action_type: str,
                    action_description: str, payload: dict, requested_by: str, amount: float | None = None,
                    due_date: str | None = None, options: list[dict] | None = None, log: bool = True,
                    client_title: str | None = None) -> dict:
    """Evidence, recommendation, impact, policy and the exact action (hash-bound) for a human to decide."""
    payload = dict(payload)
    action_hash = stable_hash({"type": action_type, "payload": payload})
    version = 1
    if wf:
        version += sum(1 for a in store.find("approvals", workflow_id=wf["id"], kind=kind))
    row = store.insert("approvals", {
        "workflow_id": wf["id"] if wf else None, "client_id": client_id, "kind": kind, "audience": audience,
        "title": title, "summary": summary, "recommendation": recommendation, "impact": impact, "policy": policy,
        "guardrail_class": klass, "status": "pending", "requested_by": requested_by, "requested_at": now_iso(),
        "decided_by": None, "decided_at": None, "decision_note": None,
        "evidence": [{"type": e.get("type", "note"), "id": e.get("id"), "label": e.get("label", ""),
                      "detail": e.get("detail")} for e in evidence],
        "action": {"type": action_type, "description": action_description, "payload": payload, "hash": action_hash},
        "action_version": version, "options": options or [], "amount": amount, "due_date": due_date, "decision": None,
        "stage": wf.get("stage") if wf else None,
    })
    if wf:
        ctx = context(get(wf["id"]))
        approvals = dict(ctx.get("approvals") or {})
        approvals[kind] = row["id"]
        ctx["approvals"] = approvals
        touch(wf["id"], context=ctx)
    if log:
        log_event(workflow_id=wf["id"] if wf else None, client_id=client_id,
                  actor_type="bot" if bots.is_bot(requested_by) else "system", actor=requested_by, kind="approval",
                  title=f"Decision requested: {title}", detail=summary, verdict=klass,
                  evidence_refs=[e["id"] for e in evidence if e.get("id")], client_visible=audience == "client",
                  client_title=client_title or (f"We need your decision: {title}" if audience == "client" else None),
                  waiting_on=audience if audience in ("employee", "client") else None)
    return row
