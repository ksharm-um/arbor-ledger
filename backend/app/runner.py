"""Webhook dispatch + the routine runner.

Every bot turn starts with a webhook from the app:
  native  -> POST the Grok Bot routine's "POST to" URL (Authorization: Bearer <routine key>).
             Grok Bot then drives the workflow by calling the bot API / MCP tools.
  api/sim -> POST the in-app routine endpoint (/api/routines/{routine}/webhook), which runs the
             same seven roles through the Grok API (function calling) or the simulated driver.
A watchdog hands a native run to the in-app runner only when Grok Bot never acted on it. Once Grok Bot has made a
tool call it owns the run: if it goes quiet the workflow waits for an employee instead, so a bot's deliberate stop
(an escalation, a refused step) is never overridden.
"""
from __future__ import annotations

import asyncio
import secrets
import time
from contextlib import asynccontextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from datetime import datetime, timedelta

import httpx

from . import bots, drivers, engine, grok, tools
from .config import ROUTINES, settings
from .engine import TERMINAL
from .events import log_event
from .out import WF_TYPE_LABELS, client_name
from .store import store
from .util import now_iso, plural

LOOP: asyncio.AbstractEventLoop | None = None
_locks: dict[str, asyncio.Lock] = {}
_rerun: set[str] = set()
MAX_TURNS = 40

# A function invocation must finish its webhook work before its response can be committed.
@dataclass
class Invocation:
    transport: httpx.ASGITransport
    pending: list = field(default_factory=list)
    native_deliveries: list[dict] = field(default_factory=list)


_invocation: ContextVar[Invocation | None] = ContextVar("arbor_invocation", default=None)


@asynccontextmanager
async def finish_in_request(app):
    invocation = Invocation(httpx.ASGITransport(app=app))
    token = _invocation.set(invocation)
    try:
        yield invocation
        while invocation.pending:
            await invocation.pending.pop(0)
    finally:
        _invocation.reset(token)
        for coro in invocation.pending:
            coro.close()


def _local_client(timeout: float) -> httpx.AsyncClient:
    invocation = _invocation.get()
    return httpx.AsyncClient(timeout=timeout, transport=invocation.transport if invocation else None)


def start_workflow(workflow_id: str) -> None:
    _spawn(run_workflow(workflow_id))


def bind(loop: asyncio.AbstractEventLoop) -> None:
    global LOOP
    LOOP = loop


def _spawn(coro) -> None:
    invocation = _invocation.get()
    if invocation is not None:
        invocation.pending.append(coro)
        return
    try:
        running = asyncio.get_running_loop()
    except RuntimeError:
        running = None
    if running is not None:
        running.create_task(coro)
    elif LOOP is not None:
        asyncio.run_coroutine_threadsafe(coro, LOOP)
    else:  # no loop (unit tests calling sync code) - run to completion
        asyncio.run(coro)


def _log_webhook(*, direction: str, event: str, target: str, status: int | None, ok: bool, started: float,
                 workflow_id: str | None, detail: str, driver: str, routine: str | None = None) -> None:
    store.insert("webhook_log", {
        "ts": now_iso(), "direction": direction, "event": event, "target": target, "status_code": status, "ok": ok,
        "latency_ms": int((time.perf_counter() - started) * 1000), "workflow_id": workflow_id, "detail": detail[:300],
        "driver": driver, "routine": routine,
    })


def payload_for(wf: dict, event: str) -> dict:
    base = settings.callback_base_url()
    bot = engine.acting_bot(wf)
    label = WF_TYPE_LABELS.get(wf["type"], wf["type"])
    local_profile = (
        "For this localhost workflow, run `source ~/.arbor/env localhost` before checking the URLs. "
        if base.startswith(("http://127.0.0.1:", "http://localhost:")) else ""
    )
    return {
        "event": event, "routine": wf["type"], "workflow_id": wf["id"], "workflow_type": wf["type"],
        "client_id": wf["client_id"], "client_name": client_name(wf["client_id"]), "stage": wf.get("stage"), "bot": bot,
        "title": wf.get("title"), "brief_url": f"{base}/api/bot/workflows/{wf['id']}/brief",
        "tools_url": f"{base}/api/bot/tools", "mcp_url": f"{base}/mcp",
        "message": (f"{local_profile}Arbor Ledger workflow {wf['id']} ({label}) for {client_name(wf['client_id'])} needs a bot turn at stage "
                    f"'{wf.get('stage')}' (bot: {bot}). GET brief_url with 'Authorization: Bearer <ARBOR_BOT_TOKEN>', act with the "
                    "listed tools (POST tools_url/<tool> with {workflow_id, bot, args}), and repeat until the brief says wait or done."),
        "sent_at": now_iso(),
    }


def dispatch(workflow_id: str, event: str = "workflow.resume") -> None:
    """Fire the webhook that gives the bots their next turn (non-blocking)."""
    _spawn(_deliver(workflow_id, event))


async def _deliver(workflow_id: str, event: str) -> None:
    wf = store.get("workflows", workflow_id)
    if not wf or wf.get("status") in TERMINAL:
        return
    bot = engine.acting_bot(wf)
    if wf.get("status") == "running" and bot and bots.is_paused(bot):
        mark_paused(wf, bot)  # no webhook while its bot is paused: lifting the pause sends one
        return
    routine = wf["type"]
    driver = settings.effective_driver(routine)
    payload = payload_for(wf, event)
    invocation = _invocation.get()
    if invocation is not None:
        # Mode changes take effect at the next webhook, including after a human decision.
        engine.set_context(workflow_id, demo_driver=driver, hosted_delivery=None)
        if driver == "native":
            delivery_id = secrets.token_hex(12)
            expires = datetime.now().astimezone() + timedelta(seconds=int(settings.native_timeout_seconds))
            engine.touch(workflow_id, driver="native", lease_owner="native", lease_expires_at=expires.isoformat())
            engine.set_context(workflow_id, hosted_delivery=delivery_id)
            payload.update(delivery_id=delivery_id, connection_profile="vercel")
            payload["message"] = (
                "This is the Vercel deployment. Select its configured Mac profile by running "
                "`source ~/.arbor/env vercel` before checking the brief and tools URLs. "
                "Both URLs must match the profile's HTTPS origin exactly. " + payload["message"])
            invocation.native_deliveries.append(payload)
            return
        if wf.get("lease_owner") == "native":
            engine.touch(workflow_id, lease_owner=None, lease_expires_at=None)
    if driver == "native":
        if await _post_native(wf, routine, payload):
            timeout = int(settings.native_timeout_seconds)
            expires = datetime.now().astimezone() + timedelta(seconds=timeout)
            engine.touch(workflow_id, driver="native", lease_owner="native",
                         lease_expires_at=expires.isoformat(timespec="seconds"))
            lease = secrets.token_hex(4)
            tools.NATIVE_ACTIVITY[workflow_id] = {"calls": 0, "lease": lease}  # a new lease: Grok Bot has not acted yet
            _spawn(_watch_native(workflow_id, timeout, lease))
            return
        log_event(workflow_id=workflow_id, client_id=wf["client_id"], kind="webhook",
                  title=f"Grok Bot routine webhook failed - {in_app_runner_name()} took over",
                  detail="See the webhook log for the status code.")
    await _post_local(wf, routine, payload)


def in_app_runner_name() -> str:
    """Who really runs a workflow the in-app runner picks up: the Grok API, or the simulation (no key / sim mode)."""
    return "the Grok API runner" if (grok.grok_configured() and str(settings.bot_driver).lower() != "sim") else "the simulation"


async def send_native(routine: str, payload: dict) -> dict:
    """Send once. Persist the returned receipt separately so a storage retry never resends a webhook."""
    conf = settings.routine(routine)
    started = time.perf_counter()
    status = None
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.post(conf["url"], json=payload,
                                    headers={"Authorization": f"Bearer {conf['secret']}"})
        status = res.status_code
        detail = "Grok Bot accepted the run." if status == 200 else f"Grok Bot returned HTTP {status}."
    except httpx.HTTPError as exc:
        detail = f"Grok Bot delivery failed ({type(exc).__name__})."
    return {"ts": now_iso(), "direction": "outbound", "event": payload["event"],
            "target": f"Grok Bot routine ({settings.host_of(conf['url'])})", "status_code": status,
            "ok": status == 200, "latency_ms": int((time.perf_counter() - started) * 1000),
            "workflow_id": payload["workflow_id"], "detail": detail, "driver": "native", "routine": routine}


async def _post_native(wf: dict, routine: str, payload: dict) -> bool:
    receipt = await send_native(routine, payload)
    store.insert("webhook_log", receipt)
    return receipt["ok"]


def record_hosted_delivery(payload: dict, receipt: dict) -> None:
    store.insert("webhook_log", receipt)
    wf = store.get("workflows", payload["workflow_id"])
    if (not receipt["ok"] and wf and wf["status"] == "running"
            and engine.context(wf).get("hosted_delivery") == payload["delivery_id"]):
        engine.block(wf["id"], f"{receipt['detail']} Retry from Workflows.")


def expire_hosted_leases() -> None:
    """A portal refresh can recover a stopped routine on any function instance."""
    now = datetime.now().astimezone()
    for wf in store.find("workflows", status="running"):
        if wf.get("lease_owner") != "native" or not engine.context(wf).get("hosted_delivery"):
            continue
        expires = wf.get("lease_expires_at")
        if expires and datetime.fromisoformat(expires) <= now:
            engine.block(wf["id"], "The Grok Bot routine stopped responding. Retry from Workflows.")


async def _post_local(wf: dict, routine: str, payload: dict) -> None:
    """Trigger the in-app routine endpoint over HTTP (same shape as the Grok Bot webhook)."""
    mode = "api" if (grok.grok_configured() and str(settings.bot_driver).lower() != "sim") else "sim"
    url = f"{settings.local_base_url()}/api/routines/{routine}/webhook"
    started = time.perf_counter()
    try:
        async with _local_client(timeout=6) as client:
            res = await client.post(url, json=payload, headers={"Authorization": f"Bearer {settings.local_routine_key}"})
        ok = res.status_code == 200
        _log_webhook(direction="outbound", event=payload["event"], target=f"In-app routine runner (/api/routines/{routine}/webhook)",
                     status=res.status_code, ok=ok, started=started, workflow_id=wf["id"], driver=mode, routine=routine,
                     detail="Run started" if ok else res.text[:200])
        if ok:
            return
    except Exception as exc:
        _log_webhook(direction="outbound", event=payload["event"], target=f"In-app routine runner (/api/routines/{routine}/webhook)",
                     status=None, ok=True, started=started, workflow_id=wf["id"], driver=mode, routine=routine,
                     detail=f"Loopback unavailable ({type(exc).__name__}); ran in-process")
    _spawn(run_workflow(wf["id"]))


async def _watch_native(workflow_id: str, timeout: int, lease: str | None = None) -> None:
    """When a native lease runs out: hand the workflow to the in-app runner only if Grok Bot never acted on it.

    If Grok Bot made any tool call in this lease (including an escalation or a refused call), it owns the run: the
    workflow is held for an employee, who can retry it (a new webhook) or cancel it. Nothing overrides a bot's stop.
    """
    while True:
        await asyncio.sleep(max(5, timeout))
        seen = tools.NATIVE_ACTIVITY.get(workflow_id) or {}
        if lease is not None and seen.get("lease") != lease:
            return  # a newer webhook started a new lease, with its own watchdog
        wf = store.get("workflows", workflow_id)
        if not wf or wf.get("status") != "running" or wf.get("lease_owner") != "native":
            return
        try:
            if wf.get("lease_expires_at") and datetime.now().astimezone() < datetime.fromisoformat(wf["lease_expires_at"]):
                continue
        except Exception:
            pass
        engine.touch(workflow_id, lease_owner=None, lease_expires_at=None)
        calls = int(seen.get("calls") or 0)
        if calls:
            step = next((s["label"] for s in wf.get("steps") or [] if s["key"] == wf.get("stage")), wf.get("stage"))
            reason = (f"Grok Bot stopped at {step} after {plural(calls, 'tool call')} without finishing the step "
                      f"(last call: {seen.get('last')}{'' if seen.get('last_ok') else ', refused'}). Retry to send it back "
                      "to Grok Bot, or cancel.")
            engine.block(workflow_id, reason)
            log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="system", actor="system", kind="webhook",
                      title=f"Grok Bot stopped at {step} - waiting for an employee", detail=reason)
            return
        log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="bot", actor="chief_of_staff", kind="webhook",
                  title=f"Grok Bot did not act within {timeout}s - {in_app_runner_name()} took over",
                  detail="Grok Bot made no tool call while it held the workflow, so the work was re-queued in the app.")
        await run_workflow(workflow_id)
        return


# ───────────────────────── the in-app routine runner ─────────────────────────
async def run_workflow(workflow_id: str) -> None:
    """Give bots turns until a human gate, a block, a pause, completion - or failure after retries."""
    lock = _locks.setdefault(workflow_id, asyncio.Lock())
    if lock.locked():
        _rerun.add(workflow_id)
        return
    async with lock:
        failures = 0
        for _ in range(MAX_TURNS):
            _rerun.discard(workflow_id)
            wf = store.get("workflows", workflow_id)
            if not wf or wf.get("status") != "running":
                break
            bot = engine.acting_bot(wf)
            if not bot:
                break
            if bots.is_paused(bot):
                mark_paused(wf, bot)
                break
            brief = tools.brief(workflow_id)
            if brief["status"] != "act":
                break
            before = (engine.rev(wf), wf.get("stage"), wf.get("status"))
            use_api = grok.grok_configured() and str(settings.bot_driver).lower() != "sim"
            mode = "api" if use_api else "sim"
            if wf.get("driver") != mode:
                engine.touch(workflow_id, driver=mode)
            engine.set_task(workflow_id, wf.get("stage"), "running")
            try:
                if use_api:
                    try:
                        await drivers.api_step(wf, brief)
                    except Exception as exc:  # GrokUnavailable or anything else: never stall the workflow
                        log_event(workflow_id=workflow_id, client_id=wf["client_id"], kind="system",
                                  title="Grok API step failed - deterministic fallback for this step",
                                  detail=f"{type(exc).__name__}: {exc}"[:300])
                    now = store.get("workflows", workflow_id)
                    if now and (engine.rev(now), now.get("stage"), now.get("status")) == before:
                        engine.touch(workflow_id, driver="sim")
                        await drivers.sim_step(now, tools.brief(workflow_id))
                else:
                    await drivers.sim_step(wf, brief)
            except Exception as exc:  # never let one bad step kill the runner
                import traceback

                traceback.print_exc()
                log_event(workflow_id=workflow_id, client_id=wf["client_id"], kind="system",
                          title="A bot step raised an error", detail=f"{type(exc).__name__}: {exc}"[:300])
            after_wf = store.get("workflows", workflow_id)
            if not after_wf:
                break
            after = (engine.rev(after_wf), after_wf.get("stage"), after_wf.get("status"))
            if after == before:
                failures += 1
                engine.set_task(workflow_id, wf.get("stage"), "running", attempt=True)
                if failures >= 2:
                    log_event(workflow_id=workflow_id, client_id=wf["client_id"], actor_type="bot", actor="chief_of_staff",
                              kind="guardrail", verdict="D", title="Step failed twice - escalated to a human",
                              detail=f"{bots.bot_name(bot)} could not complete stage '{wf.get('stage')}'.")
                    engine.finish(workflow_id, "failed",
                                  f"{bots.bot_name(bot)} could not complete stage '{wf.get('stage')}' after two attempts. Retry or cancel.")
                    break
            else:
                failures = 0
    if workflow_id in _rerun:
        _rerun.discard(workflow_id)
        _spawn(run_workflow(workflow_id))


def mark_paused(wf: dict, bot: str) -> None:
    """Stop a running workflow whose acting bot is paused: status 'paused', so lifting the pause hands it back."""
    ctx = engine.context(wf)
    ctx["paused_bot"] = bot
    engine.touch(wf["id"], status="paused", context=ctx, lease_owner=None, lease_expires_at=None)
    stage = wf.get("stage")
    if stage in engine.step_keys(wf):
        engine.set_step(wf["id"], stage, "blocked", waiting_on="employee", summary=f"{bots.bot_name(bot)} is paused")
    detail = ("Emergency pause is on." if bots.system_paused()
              else f"{bots.bot_name(bot)} is paused in AI Workforce. Resume it to continue.")
    log_event(workflow_id=wf["id"], client_id=wf["client_id"], kind="guardrail", verdict="D",
              title=f"Paused: {bots.bot_name(bot)} may not start new work", detail=detail)


def pause_running() -> int:
    """An employee just paused a bot (or every bot): stop each running workflow whose acting bot is now paused,
    whichever driver holds it. For Grok Bot this is what lets a resume re-fire its webhook (resume_paused)."""
    count = 0
    for wf in store.find("workflows", status="running"):
        bot = engine.acting_bot(wf)
        if bot and bots.is_paused(bot):
            mark_paused(wf, bot)
            count += 1
    return count


def resume_paused() -> int:
    """After an employee lifts a pause: put paused workflows back in flight (each gets a fresh webhook)."""
    count = 0
    for wf in store.find("workflows", status="paused"):
        bot = engine.acting_bot({**wf, "status": "running"})
        if bot and bots.is_paused(bot):
            continue
        engine.resume(wf["id"])
        engine.set_context(wf["id"], paused_bot=None)
        dispatch(wf["id"], "workflow.resumed")
        count += 1
    return count


async def test_webhook(routine: str) -> dict:
    """Firm admin -> 'Send test webhook': ping the configured Grok Bot routine, or the in-app runner."""
    if routine not in ROUTINES:
        return {"ok": False, "detail": f"Unknown routine '{routine}'.", "status_code": None, "latency_ms": None}
    conf = settings.routine(routine)
    started = time.perf_counter()
    payload = {"event": "ping", "routine": routine, "message": "Arbor Ledger connectivity test - reply OK, take no action.",
               "sent_at": now_iso(), "tools_url": f"{settings.callback_base_url()}/api/bot/tools",
               "mcp_url": f"{settings.callback_base_url()}/mcp"}
    if conf["url"]:
        target, headers, driver = conf["url"], {"Authorization": f"Bearer {conf['secret']}"}, "native"
        label = f"Grok Bot routine ({settings.host_of(conf['url']) or conf['url']})"  # the same target as a real delivery
    else:
        target = f"{settings.local_base_url()}/api/routines/{routine}/webhook"
        headers, driver = {"Authorization": f"Bearer {settings.local_routine_key}"}, "local"
        label = "In-app routine runner (no Grok Bot routine URL saved yet)"
    try:
        async with (_local_client(20) if not conf["url"] else httpx.AsyncClient(timeout=20)) as client:
            res = await client.post(target, json=payload, headers=headers)
        ok = res.status_code == 200
        detail = (f"{label}: 200 - a run was accepted." if ok else f"{label}: HTTP {res.status_code} - no run started.")
        status = res.status_code
    except Exception as exc:
        ok, status, detail = False, None, f"{label}: {type(exc).__name__}"
    _log_webhook(direction="outbound", event="ping", target=label, status=status, ok=ok, started=started, workflow_id=None,
                 detail=detail, driver=driver, routine=routine)
    return {"ok": ok, "detail": detail, "status_code": status, "latency_ms": int((time.perf_counter() - started) * 1000)}
