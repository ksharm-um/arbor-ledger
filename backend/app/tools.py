"""Controlled business functions: the tool registry + guardrail gateway.

Every bot action - from native Grok Bot (HTTP / MCP), from the Grok API orchestrator, or from
the simulated driver - enters through `call_tool`. The gateway enforces, in order:
tenant scope -> emergency pause -> whose turn it is -> which tools the stage allows ->
argument validation -> the handler's own policy checks. Handlers only *propose*; anything that
moves money or posts to the ledger requires a recorded human approval bound to the exact action.
"""
from __future__ import annotations

import inspect
import time
import traceback
from dataclasses import dataclass, field
from typing import Any, Callable

from . import bots, engine
from .config import settings
from .engine import AP, CLOSE, TERMINAL
from .events import AUTO, log_event
from .out import WF_STATUS_LABELS, client_name
from .store import store
from .util import now_iso


class ToolError(Exception):
    """A rejected tool call. The message goes back to the bot so it can correct itself."""


@dataclass
class Ctx:
    workflow_id: str
    bot: str
    via: str

    @property
    def wf(self) -> dict:
        return engine.get(self.workflow_id)

    @property
    def ctx(self) -> dict:
        return dict(self.wf.get("context") or {})

    @property
    def client_id(self) -> str:
        return self.wf["client_id"]

    @property
    def stage(self) -> str:
        return self.wf.get("stage") or ""

    @property
    def type(self) -> str:
        return self.wf["type"]


@dataclass
class Tool:
    name: str
    group: str
    description: str
    bots: list[str]
    guardrail: str
    handler: Callable[[Ctx, dict], Any]
    properties: dict = field(default_factory=dict)
    required: list[str] = field(default_factory=list)
    read_only: bool = False
    assistant_only: bool = False

    @property
    def parameters(self) -> dict:
        return {"type": "object", "properties": self.properties, "required": self.required, "additionalProperties": False}


REGISTRY: dict[str, Tool] = {}


def register(name: str, *, group: str, description: str, bots: list[str], guardrail: str, properties: dict | None = None,
             required: list[str] | None = None, read_only: bool = False, assistant_only: bool = False):
    def wrap(fn):
        REGISTRY[name] = Tool(name=name, group=group, description=description, bots=bots, guardrail=guardrail,
                              handler=fn, properties=properties or {}, required=required or [], read_only=read_only,
                              assistant_only=assistant_only)
        return fn
    return wrap


# Which tools each stage allows (in addition to read-only tools, which are always available). Every stage allows
# escalate: any bot can stop the line (contract C4).
STAGE_TOOLS: dict[str, dict[str, list[str]]] = {
    AP: {
        "extract": ["read_document", "lookup_source", "submit_extraction", "handoff", "escalate"],
        "classify": ["get_client_context", "lookup_source", "propose_journal_entry", "handoff", "escalate"],
        "review": ["get_client_context", "lookup_source", "review_proposal", "escalate", "handoff"],
        "authorize": ["get_client_context", "prepare_payment", "request_client_authorization", "handoff", "escalate"],
        "execute": ["get_client_context", "execute_payment", "handoff", "escalate"],
        "sync": ["get_client_context", "send_client_update", "handoff", "submit_result", "escalate"],
        "learn": ["get_client_context", "propose_rule", "evaluate_rule", "request_learning_approval", "publish_rule",
                  "submit_result", "escalate"],
        "wrapup": ["get_client_context", "submit_result", "complete_workflow", "escalate"],
    },
    CLOSE: {
        "kickoff": ["get_client_context", "plan_workflow", "handoff", "escalate"],
        "reconcile": ["get_client_context", "lookup_source", "reconcile_bank", "categorize_transaction",
                      "request_explanation", "handoff", "submit_result", "escalate"],
        "explain": ["get_client_context", "request_explanation", "draft_message", "handoff", "submit_result", "escalate"],
        "adjust": ["get_client_context", "lookup_source", "reconcile_bank", "categorize_transaction",
                   "propose_adjusting_entry", "handoff", "submit_result", "escalate"],
        "review": ["get_client_context", "lookup_source", "run_close_checks", "compute_report",
                   "request_close_signoff", "escalate", "handoff"],
        "publish": ["get_client_context", "compute_report", "publish_close_package", "send_client_update",
                    "draft_message", "handoff", "submit_result", "escalate"],
        "learn": ["get_client_context", "propose_rule", "evaluate_rule", "request_learning_approval", "publish_rule",
                  "submit_result", "escalate"],
        "wrapup": ["get_client_context", "submit_result", "complete_workflow", "escalate"],
    },
}

# Tools every stage can offer that do not do the stage's own work: reading context, passing a note, stopping the
# line, an optional draft or report. A bot can take a step over only if it holds the step's other tools (contract C6).
GENERIC_STAGE_TOOLS = {"get_client_context", "lookup_source", "handoff", "submit_result", "escalate", "draft_message",
                       "compute_report"}


def tools_for_bot(bot_id: str) -> list[str]:
    return [t.name for t in REGISTRY.values() if bot_id in t.bots]


def stage_required_tools(wf_type: str, stage: str) -> list[str]:
    """The tools that do a stage's work; a bot must hold all of them to be given the step (Redirect > Reassign)."""
    return [n for n in STAGE_TOOLS.get(wf_type, {}).get(stage, []) if n not in GENERIC_STAGE_TOOLS]


def missing_tools(wf_type: str, stage: str, bot: str) -> list[str]:
    """The stage's tools that `bot` does not hold (empty: the bot may take the step)."""
    return [n for n in stage_required_tools(wf_type, stage) if n in REGISTRY and bot not in REGISTRY[n].bots]


def eligible_bots(wf_type: str, stage: str) -> list[str]:
    """Bots that hold every tool a stage needs."""
    if not stage_required_tools(wf_type, stage):
        return []
    return [b for b in bots.BOT_IDS if not missing_tools(wf_type, stage, b)]


def function_spec(tool: Tool) -> dict:
    return {"type": "function", "name": tool.name, "description": tool.description, "parameters": tool.parameters}


def tool_specs() -> list[dict]:
    return [{"name": t.name, "group": t.group, "description": t.description, "guardrail": t.guardrail,
             "bots": t.bots, "parameters": t.parameters} for t in REGISTRY.values()]


def stage_tool_names(wf: dict, bot: str) -> list[str]:
    """The stage's tools this bot holds. A reassigned step gets no extra tools: each bot only ever uses its own row."""
    names = STAGE_TOOLS.get(wf["type"], {}).get(wf.get("stage") or "", [])
    return [n for n in names if n in REGISTRY and bot in REGISTRY[n].bots]


# ───────────────────────── gateway ─────────────────────────
# Grok Bot's activity on each workflow since the webhook that started its current lease (runner.py resets it). The
# native watchdog hands a run to the in-app runner only when Grok Bot made no tool call at all (contract C4).
NATIVE_ACTIVITY: dict[str, dict] = {}


def note_native_call(workflow_id: str | None, name: str, ok: bool) -> None:
    if not workflow_id:
        return
    seen = NATIVE_ACTIVITY.setdefault(workflow_id, {"calls": 0, "lease": None})
    seen["calls"] = int(seen.get("calls") or 0) + 1
    seen.update(last=name, last_ok=ok)


def _log_inbound(via: str, name: str, wf_id: str | None, ok: bool, detail: str, started: float, *,
                 status: int = 200) -> None:
    """One webhook-log row per tool call from Grok Bot. status is the HTTP status the caller really got: a refused call
    is answered 200 with ok false, so it is logged as 200, not ok, with the reason."""
    if via not in ("native", "mcp"):
        return
    note_native_call(wf_id, name, ok)
    store.insert("webhook_log", {
        "ts": now_iso(), "direction": "inbound", "event": f"tool.{name}",
        "target": "/mcp" if via == "mcp" else f"/api/bot/tools/{name}", "status_code": status, "ok": ok,
        "latency_ms": int((time.perf_counter() - started) * 1000), "workflow_id": wf_id,
        "detail": (detail if ok else f"Refused: {detail}")[:300], "driver": "native",
    })


def log_unknown_workflow(via: str, name: str, workflow_id: str, *, status: int = 200) -> str:
    """A tool call for a workflow that does not exist: on the webhook log like any other call (the REST route answers it
    404, MCP with an error result). Returns the error text."""
    error = f"Unknown workflow {workflow_id}"
    _log_inbound(via, name, None, False, error, time.perf_counter(), status=status)
    return error


def _paused_text(bot: str) -> str:
    """Why a paused bot may not act: the emergency pause (every bot), or an employee paused this one bot."""
    if bots.system_paused():
        return "Emergency pause is on: no bot may start new work until an employee resumes it."
    return f"{bots.bot_name(bot)} is paused by an employee in AI Workforce: it may not start new work until it is resumed."


def _reject(ctx_bot: str, name: str, wf: dict | None, error: str, via: str, started: float, *, verdict: str | None = None,
            log: bool = True) -> dict:
    if wf and log:
        log_event(workflow_id=wf["id"], client_id=wf["client_id"],
                  actor_type="bot" if bots.is_bot(ctx_bot) else "system", actor=ctx_bot or "system",
                  kind="guardrail" if verdict else "tool_call", title=f"{name} rejected", detail=error, tool=name,
                  verdict=verdict)
    _log_inbound(via, name, wf["id"] if wf else None, False, error, started)
    out: dict = {"ok": False, "error": error}
    if verdict:
        out["guardrail"] = {"klass": verdict, "reason": error}
    if wf:
        out["next"] = brief_lite(wf["id"])
    return out


async def call_tool(name: str, *, workflow_id: str, bot: str, args: dict | None = None, via: str = "sim") -> dict:
    """The single entry point for every bot action. Returns {ok, result|error, guardrail?, next}."""
    started = time.perf_counter()
    args = dict(args or {})
    tool = REGISTRY.get(name)
    try:
        wf = engine.get(workflow_id)
    except KeyError:
        return {"ok": False, "error": log_unknown_workflow(via, name, workflow_id)}
    if via in ("native", "mcp") and engine.context(wf).get("demo_driver") in ("sim", "api"):
        return {"ok": False, "error": "This turn is running in the app. Its Grok Bot routine can stop."}
    if tool is None:
        return _reject(bot, name, wf, f"Unknown tool '{name}'. Use only the tools listed in the brief.", via, started)
    if not bots.is_bot(bot):
        return _reject(bot, name, wf, f"Unknown bot '{bot}'.", via, started, log=False)
    if tool.assistant_only:
        return _reject(bot, name, wf, f"{name} is only available to the portal assistant, not inside workflows.", via, started)

    # tenant scope (class D)
    declared = args.pop("client_id", None)
    if declared and declared != wf["client_id"]:
        return _reject(bot, name, wf, f"Cross-client access blocked (POL-D2): this workflow belongs to {wf['client_id']}.",
                       via, started, verdict="D")

    acting = engine.acting_bot(wf)
    status = wf.get("status")
    stage_before = wf.get("stage")  # rows are live dicts: remember the stage before the handler moves it
    if name == "escalate":
        # Stop the line: any bot, at any stage, whoever's turn it is. Only a person can clear it.
        if status in ("awaiting_employee", "blocked", "paused", "failed"):
            reason = str(args.get("reason") or "").strip()
            if reason:
                log_event(workflow_id=wf["id"], client_id=wf["client_id"], actor_type="bot", actor=bot, kind="tool_call",
                          title=f"{bots.bot_name(bot)} raised a concern - the workflow is already with an employee",
                          detail=reason[:600], tool=name)
            _log_inbound(via, name, wf["id"], True, "already waiting on an employee", started)
            return {"ok": True, "result": {"escalated": False, "already_waiting": True,
                                           "info": "Already waiting on an employee - nothing more to do."},
                    "next": brief_lite(wf["id"])}
        if status in TERMINAL:
            return _reject(bot, name, wf, f"The workflow is {status}. Nothing more to do.", via, started, log=False)
    elif not tool.read_only:
        if bots.is_paused(bot):
            return _reject(bot, name, wf, _paused_text(bot), via, started, verdict="D")
        if name in ("handoff", "submit_result") and bot != acting and bot == engine.previous_bot(wf):
            # the previous stage already completed; accept the closing note without changing state
            note = str(args.get("summary") or "").strip()
            if note:
                _amend_last_handoff(wf, bot, note)
            _log_inbound(via, name, wf["id"], True, "stage already completed", started)
            owner = f" ({bots.bot_name(acting)})" if acting and status == "running" else ""
            return {"ok": True, "result": {"noted": True, "stage_complete": True, "next_stage": wf.get("stage"),
                                           "next_bot": acting if status == "running" else None,
                                           "info": f"Your stage is already complete; the workflow is at {wf.get('stage')}"
                                                   f"{owner}. No handoff is needed."},
                    "next": brief_lite(wf["id"])}
        if status in TERMINAL:
            return _reject(bot, name, wf, f"The workflow is {status}. Nothing more to do.", via, started, log=False)
        if status != "running":
            who = "the client" if status == "awaiting_client" else "an employee"
            return _reject(bot, name, wf, f"The workflow is '{WF_STATUS_LABELS.get(status, status)}' - waiting on {who}. Stop.",
                           via, started, log=False)
        if bot != acting:
            return _reject(bot, name, wf, f"It is {bots.bot_name(acting)}'s turn at stage '{wf.get('stage')}', not {bots.bot_name(bot)}'s.",
                           via, started)
        allowed = stage_tool_names(wf, bot)
        if name not in allowed:
            return _reject(bot, name, wf, f"{name} is not available to {bots.bot_name(bot)} at stage '{wf.get('stage')}'. "
                                          f"Available: {', '.join(allowed)}.", via, started)
    elif bot not in tool.bots:
        # read-only tools too: a bot only ever uses the tools in its own row, whoever's turn it is
        return _reject(bot, name, wf, f"{name} is outside {bots.bot_name(bot)}'s tool scope.", via, started)

    missing = [r for r in tool.required if args.get(r) in (None, "", [])]
    if missing:
        return _reject(bot, name, wf, f"Missing required argument(s): {', '.join(missing)}.", via, started)

    c = Ctx(workflow_id=workflow_id, bot=bot, via=via)
    try:
        result = tool.handler(c, args)
        if inspect.isawaitable(result):
            result = await result
        result = dict(result or {})
    except ToolError as exc:
        return _reject(bot, name, wf, str(exc), via, started)
    except Exception as exc:
        from .accounting import AccountingError

        if isinstance(exc, (AccountingError, ValueError, KeyError)):
            return _reject(bot, name, wf, f"{type(exc).__name__}: {exc}", via, started)
        traceback.print_exc()
        return _reject(bot, name, wf, f"Internal error in {name}: {type(exc).__name__}: {exc}", via, started)

    event = result.pop("_event", None)
    guardrail = result.pop("_guardrail", None)
    if event is not False:
        event = event or {}
        log_event(
            workflow_id=workflow_id, client_id=wf["client_id"], actor_type="bot", actor=bot,
            kind=event.get("kind", "tool_call"), title=event.get("title") or f"Called {name}",
            detail=event.get("detail", ""), to_bot=event.get("to_bot"), tool=name,
            verdict=event.get("verdict") or (guardrail or {}).get("klass"),
            evidence_refs=event.get("evidence_refs"), client_visible=bool(event.get("client_visible")),
            meta={"via": via}, client_title=event.get("client_title"),
            waiting_on=event["waiting_on"] if "waiting_on" in event else AUTO,
        )
    if via in ("native", "mcp"):
        _log_inbound(via, name, workflow_id, True, (event or {}).get("title", name) if event else name, started)
        _extend_lease(workflow_id)
    moved = _stage_move(workflow_id, stage_before, acting)
    if moved:
        result.update(moved)
    out: dict = {"ok": True, "result": result, "next": brief_lite(workflow_id)}
    if moved:
        out.update(moved)
    if guardrail:
        out["guardrail"] = guardrail
    return out


WAITING_WORDS = {"awaiting_client": "the client", "awaiting_employee": "an employee", "blocked": "an employee",
                 "paused": "an employee"}


def _stage_move(workflow_id: str, stage_before: str | None, acting_before: str | None) -> dict | None:
    """What a tool call did to the workflow's position, so a bot acting every role knows who acts next (contract C4):
    stage_complete, next_stage, next_bot and a one-line info. None when the call left the stage and turn as they were."""
    wf = engine.get(workflow_id)
    status, stage = wf.get("status"), wf.get("stage")
    if status in TERMINAL:
        return None
    nxt = engine.acting_bot(wf) if status == "running" else None
    if stage == stage_before:
        if nxt and acting_before and nxt != acting_before:  # the close's publish: Controller, then Client Relations
            return {"stage_complete": False, "next_stage": stage, "next_bot": nxt,
                    "info": f"Your part of {stage} is done; {bots.bot_name(nxt)} takes it from here. No handoff is needed."}
        return None
    order = [*engine.step_keys(wf), "wrapup"]
    if stage_before in order and stage in order and order.index(stage) < order.index(stage_before):
        return {"stage_complete": False, "next_stage": stage, "next_bot": nxt,
                "info": f"The workflow went back to {stage}" + (f" ({bots.bot_name(nxt)})." if nxt else ".")}
    if nxt:
        info = f"Stage {stage_before} is complete; the workflow moved to {stage} ({bots.bot_name(nxt)}). No handoff is needed."
    else:
        info = (f"Stage {stage_before} is complete; the workflow moved to {stage} and waits on "
                f"{WAITING_WORDS.get(status, 'an employee')}. Stop.")
    return {"stage_complete": True, "next_stage": stage, "next_bot": nxt, "info": info}


def _amend_last_handoff(wf: dict, bot: str, note: str) -> None:
    events = [e for e in store.find("events", workflow_id=wf["id"], kind="handoff") if e.get("actor") == bot]
    if events:
        last = events[-1]
        if not last.get("detail") or len(str(last.get("detail"))) < 8:
            store.update("events", last["id"], detail=note[:600])


def _extend_lease(workflow_id: str) -> None:
    from datetime import datetime, timedelta

    wf = store.get("workflows", workflow_id)
    if wf and wf.get("lease_owner") == "native":
        expires = datetime.now().astimezone() + timedelta(seconds=int(settings.native_timeout_seconds))
        store.update("workflows", workflow_id, lease_expires_at=expires.isoformat(timespec="seconds"))


# ───────────────────────── the brief ─────────────────────────
def brief_lite(workflow_id: str) -> dict:
    wf = engine.get(workflow_id)
    status = wf.get("status")
    if status in TERMINAL:
        return {"status": "done", "stage": wf.get("stage"), "bot": None, "workflow_status": status}
    if status != "running":
        waiting = "client" if status == "awaiting_client" else "employee"
        return {"status": "wait", "stage": wf.get("stage"), "bot": None, "waiting_on": waiting, "workflow_status": status}
    return {"status": "act", "stage": wf.get("stage"), "bot": engine.acting_bot(wf), "workflow_status": status}


def brief(workflow_id: str) -> dict:
    """What should happen next on a workflow: who acts, the goal, the context and the allowed tools."""
    from .briefs import goal_text, stage_context  # late import: briefs uses the registry

    wf = engine.get(workflow_id)
    lite = brief_lite(workflow_id)
    steps = {s["key"]: s["label"] for s in wf.get("steps") or []}
    base = {
        "workflow_id": wf["id"], "workflow_type": wf["type"], "client_id": wf["client_id"],
        "client_name": client_name(wf["client_id"]), "title": wf.get("title"),
        "stage": wf.get("stage"), "stage_label": steps.get(wf.get("stage"), "Wrap-up"),
        "workflow_status": wf.get("status"), "status": lite["status"], "bot": lite.get("bot"),
        "bot_name": bots.bot_name(lite.get("bot")) if lite.get("bot") else None,
        "waiting_on": lite.get("waiting_on"), "goal": "", "context": {}, "tools": [], "instruction": None,
        "next_stage": None, "next_bot": None,
    }
    if lite["status"] == "done":
        base["goal"] = f"The workflow is {wf.get('status')}. Nothing to do - stop."
        return base
    if lite["status"] == "wait":
        paused_bot = (wf.get("context") or {}).get("paused_bot") if wf.get("status") == "paused" else None
        if paused_bot:  # stopped because a bot (or every bot) was paused, not for a decision
            base["goal"] = f"{_paused_text(paused_bot)} Call nothing and stop. A new webhook arrives when it is resumed."
        else:
            base["goal"] = (f"A human decision is pending ({lite.get('waiting_on')}). Call nothing and stop. A new webhook "
                            "arrives when they decide.")
        return base
    bot = lite["bot"]
    if bots.is_paused(bot):
        base.update(status="wait", waiting_on="employee", goal=f"{_paused_text(bot)} Call nothing and stop.")
        return base
    names = list(dict.fromkeys([*stage_tool_names(wf, bot),
                                *[t.name for t in REGISTRY.values() if t.read_only and bot in t.bots]]))
    base["goal"] = goal_text(wf, bot)
    nxt_stage, nxt_bot = next_after(wf)
    base["next_stage"], base["next_bot"] = nxt_stage, nxt_bot
    if nxt_stage:
        who = f"{nxt_stage} ({bots.bot_name(nxt_bot)})" if nxt_bot else f"{nxt_stage}, where a person decides"
        base["goal"] += (f" When this stage's work is done the workflow moves on by itself to {who}: the tool's response "
                         "says stage_complete with next_stage and next_bot. Do not call handoff or submit_result after "
                         "that - read the brief again and act as the bot it names. If something is wrong and the work "
                         "must stop, call escalate with the reason.")
    base["context"] = stage_context(wf, bot)
    base["tools"] = [function_spec(REGISTRY[n]) for n in names]
    base["instruction"] = (wf.get("context") or {}).get("instruction")
    return base


def next_after(wf: dict) -> tuple[str | None, str | None]:
    """The stage after the current one and the bot that takes it (None for a person's step such as sign-off)."""
    stage = wf.get("stage")
    if wf["type"] == CLOSE and stage == "publish" and engine.acting_bot(wf) == "controller":
        return "publish", "client_relations"  # same stage: Client Relations sends the summary once it is published
    order = [*engine.step_keys(wf), "wrapup"]
    if stage not in order or stage == "wrapup":
        return None, None
    nxt = order[order.index(stage) + 1]
    return nxt, engine.acting_bot({**wf, "stage": nxt})


# Handlers register themselves on import.
from . import tool_handlers  # noqa: E402,F401
