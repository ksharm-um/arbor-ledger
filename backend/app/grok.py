"""Grok API client (xAI) with custom function calling.

Primary transport is the Responses API (POST {base}/responses): tools are
{"type":"function","name","description","parameters"}, calls come back as output items of
type "function_call" (name, arguments JSON string, call_id) and results are returned as
"function_call_output" items chained with previous_response_id.
If the endpoint is unavailable the client transparently falls back to Chat Completions.
"""
from __future__ import annotations

import asyncio
import base64
import json
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

import httpx

from .config import settings
from .util import now_iso


class GrokUnavailable(Exception):
    """Raised whenever Grok cannot be used (no key, HTTP error, malformed reply)."""


@dataclass
class AgentResult:
    text: str = ""
    tool_calls: list[dict] = field(default_factory=list)  # {"name","arguments","output"}
    turns: int = 0
    model: str = ""
    transport: str = "responses"


STATE: dict[str, Any] = {"last_ok_at": None, "last_error": None, "transport": None}

Execute = Callable[[str, dict], Awaitable[Any]]


def grok_configured() -> bool:
    return settings.grok_configured()


def _headers() -> dict:
    return {"Authorization": f"Bearer {settings.xai_api_key}", "Content-Type": "application/json"}


async def _post(path: str, payload: dict, timeout: float = 90.0) -> dict:
    if not grok_configured():
        raise GrokUnavailable("XAI_API_KEY is not configured")
    url = f"{str(settings.xai_base_url).rstrip('/')}{path}"
    last_error = "unknown error"
    for attempt in range(2):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                res = await client.post(url, headers=_headers(), json=payload)
        except Exception as exc:  # network / timeout
            last_error = f"{type(exc).__name__}: {exc}"
            await asyncio.sleep(1.0)
            continue
        if res.status_code == 200:
            STATE["last_ok_at"] = now_iso()
            STATE["last_error"] = None
            try:
                return res.json()
            except Exception as exc:
                raise GrokUnavailable(f"Grok returned non-JSON: {exc}") from exc
        last_error = f"HTTP {res.status_code}: {res.text[:300]}"
        if res.status_code in (429, 500, 502, 503, 504) and attempt == 0:
            await asyncio.sleep(1.5)
            continue
        err = GrokUnavailable(last_error)
        err.status_code = res.status_code  # type: ignore[attr-defined]
        STATE["last_error"] = last_error
        raise err
    STATE["last_error"] = last_error
    raise GrokUnavailable(last_error)


def _stringify(output: Any) -> str:
    if isinstance(output, str):
        return output
    try:
        return json.dumps(output, default=str)
    except Exception:
        return str(output)


def _parse_args(raw: Any) -> dict:
    if isinstance(raw, dict):
        return raw
    try:
        parsed = json.loads(raw or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


# ───────────────────────── Responses API ─────────────────────────
def _responses_text(data: dict) -> str:
    if isinstance(data.get("output_text"), str) and data["output_text"]:
        return data["output_text"]
    parts: list[str] = []
    for item in data.get("output") or []:
        if item.get("type") == "message":
            for part in item.get("content") or []:
                if part.get("type") in ("output_text", "text") and part.get("text"):
                    parts.append(part["text"])
    return "\n".join(parts).strip()


async def _agent_responses(system: str, messages: list[dict], tools: list[dict], execute: Execute | None,
                           max_turns: int, max_output_tokens: int | None) -> AgentResult:
    model = str(settings.xai_model)
    result = AgentResult(model=model, transport="responses")
    payload: dict[str, Any] = {"model": model, "input": [{"role": "system", "content": system}, *messages]}
    if tools:
        payload["tools"] = tools
    if max_output_tokens:
        payload["max_output_tokens"] = max_output_tokens
    history: list[Any] = list(payload["input"])
    for _ in range(max_turns):
        data = await _post("/responses", payload)
        result.turns += 1
        output = data.get("output") or []
        calls = [item for item in output if item.get("type") == "function_call"]
        text = _responses_text(data)
        if text:
            result.text = text
        if not calls or execute is None:
            return result
        outputs = []
        for call in calls:
            args = _parse_args(call.get("arguments"))
            try:
                out = await execute(call.get("name", ""), args)
            except Exception as exc:  # tool errors go back to the model, never crash the loop
                out = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
            result.tool_calls.append({"name": call.get("name"), "arguments": args, "output": out})
            outputs.append({"type": "function_call_output", "call_id": call.get("call_id"), "output": _stringify(out)})
        history = [*history, *output, *outputs]
        if data.get("id"):
            payload = {"model": model, "previous_response_id": data["id"], "input": outputs}
        else:  # stateless replay
            payload = {"model": model, "input": history}
        if tools:
            payload["tools"] = tools
        if max_output_tokens:
            payload["max_output_tokens"] = max_output_tokens
    return result


# ───────────────────────── Chat Completions fallback ─────────────────────────
def _chat_tools(tools: list[dict]) -> list[dict]:
    return [{"type": "function", "function": {"name": t["name"], "description": t.get("description", ""),
                                               "parameters": t.get("parameters") or {"type": "object", "properties": {}}}}
            for t in tools]


async def _agent_chat(system: str, messages: list[dict], tools: list[dict], execute: Execute | None,
                      max_turns: int, max_output_tokens: int | None) -> AgentResult:
    model = str(settings.xai_model)
    result = AgentResult(model=model, transport="chat")
    convo: list[dict] = [{"role": "system", "content": system}, *messages]
    for _ in range(max_turns):
        payload: dict[str, Any] = {"model": model, "messages": convo}
        if tools:
            payload["tools"] = _chat_tools(tools)
            payload["tool_choice"] = "auto"
        if max_output_tokens:
            payload["max_tokens"] = max_output_tokens
        data = await _post("/chat/completions", payload)
        result.turns += 1
        try:
            message = data["choices"][0]["message"]
        except Exception as exc:
            raise GrokUnavailable(f"Unexpected chat response: {str(data)[:200]}") from exc
        if message.get("content"):
            result.text = message["content"] if isinstance(message["content"], str) else _stringify(message["content"])
        calls = message.get("tool_calls") or []
        if not calls or execute is None:
            return result
        convo.append({"role": "assistant", "content": message.get("content") or "", "tool_calls": calls})
        for call in calls:
            fn = call.get("function") or {}
            args = _parse_args(fn.get("arguments"))
            try:
                out = await execute(fn.get("name", ""), args)
            except Exception as exc:
                out = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
            result.tool_calls.append({"name": fn.get("name"), "arguments": args, "output": out})
            convo.append({"role": "tool", "tool_call_id": call.get("id"), "content": _stringify(out)})
    return result


async def run_agent(*, system: str, messages: list[dict] | None = None, user: str | None = None,
                    tools: list[dict] | None = None, execute: Execute | None = None, max_turns: int = 8,
                    max_output_tokens: int | None = None) -> AgentResult:
    """Run a Grok agent loop with function calling until the model stops calling tools.

    messages: [{"role": "user"|"assistant", "content": str}, ...]  (or pass `user` for a single turn)
    tools:    [{"type":"function","name","description","parameters"}]
    execute:  async (name, args) -> JSON-able result sent back to the model
    Raises GrokUnavailable on any failure.
    """
    if not grok_configured():
        raise GrokUnavailable("XAI_API_KEY is not configured")
    msgs = list(messages or [])
    if user is not None:
        msgs.append({"role": "user", "content": user})
    msgs = [{"role": m["role"], "content": m["content"]} for m in msgs if m.get("content")]
    tools = tools or []
    try:
        if STATE.get("transport") != "chat":
            try:
                out = await _agent_responses(system, msgs, tools, execute, max_turns, max_output_tokens)
                STATE["transport"] = "responses"
                return out
            except GrokUnavailable as exc:
                # endpoint missing / rejected -> fall back to Chat Completions once and remember
                if getattr(exc, "status_code", None) not in (400, 404, 405, 422):
                    raise
        out = await _agent_chat(system, msgs, tools, execute, max_turns, max_output_tokens)
        STATE["transport"] = "chat"
        return out
    except GrokUnavailable:
        raise
    except Exception as exc:
        STATE["last_error"] = f"{type(exc).__name__}: {exc}"
        raise GrokUnavailable(STATE["last_error"]) from exc


async def complete_text(system: str, user: str, max_output_tokens: int | None = 700) -> str:
    """Single-shot text completion (no tools)."""
    result = await run_agent(system=system, user=user, max_turns=1, max_output_tokens=max_output_tokens)
    if not result.text:
        raise GrokUnavailable("Grok returned an empty reply")
    return result.text


async def transcribe_image(data: bytes, mime: str) -> str:
    """Use Grok vision to transcribe a photographed / scanned document into plain text."""
    b64 = base64.b64encode(data).decode()
    payload = {
        "model": str(settings.xai_model),
        "input": [{"role": "user", "content": [
            {"type": "input_text", "text": "Transcribe every piece of text in this document exactly, top to bottom, "
                                           "one line per line. Output only the transcription."},
            {"type": "input_image", "image_url": f"data:{mime};base64,{b64}"},
        ]}],
    }
    response = await _post("/responses", payload)
    return _responses_text(response)


async def self_test() -> dict:
    """Connectivity + function-calling check used by Firm admin -> Integrations."""
    started = time.perf_counter()
    seen: list[dict] = []

    async def execute(name: str, args: dict) -> dict:
        seen.append({"name": name, "args": args})
        return {"ok": True, "echo": args.get("message", "")}

    try:
        result = await run_agent(
            system="You are a connectivity test for an accounting firm's control plane. Be terse.",
            user="Call the ping tool with message 'pong', then reply with the single word OK.",
            tools=[{"type": "function", "name": "ping", "description": "Connectivity check.",
                    "parameters": {"type": "object", "properties": {"message": {"type": "string"}},
                                   "required": ["message"]}}],
            execute=execute, max_turns=3, max_output_tokens=200)
    except GrokUnavailable as exc:
        return {"ok": False, "detail": str(exc), "status_code": getattr(exc, "status_code", None),
                "latency_ms": int((time.perf_counter() - started) * 1000)}
    latency = int((time.perf_counter() - started) * 1000)
    fc = "function calling OK" if seen else "model replied but did not call the test tool"
    return {"ok": True, "detail": f"{result.model} answered via the {result.transport} API - {fc}.",
            "status_code": 200, "latency_ms": latency}
