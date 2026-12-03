"""Drive both workflows end to end against a control plane (any driver).

Usage:  uv run python scripts/e2e_demo.py                                       own private control plane, throwaway data
        uv run python scripts/e2e_demo.py http://127.0.0.1:<port> [--no-reset]  a control plane that is already running
It plays the client and the employee: uploads the sample invoices, makes every human decision and
runs the November close, asserting the outcome of each branch.
With no URL it starts its own control plane (simulation, on a free port, with a fresh demo dataset in a
temporary folder) and removes it afterwards, so backend/data and a running demo are never touched.
Given a URL it first resets that server's demo data (Firm admin -> Reset demo data), so it always starts from the
same state; --no-reset skips that. The data the run leaves behind stays on that server.
A workflow that stops where the script did not expect it (declined, cancelled, failed, blocked...) ends the run at
once with the workflow's last events.
"""
import atexit, os, shutil, socket, subprocess, sys, tempfile, time, json, httpx
from pathlib import Path


def _private_control_plane() -> str:
    """Start the backend on a free port with its own temporary data folder; stop it and delete the folder at exit."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    data_dir = tempfile.mkdtemp(prefix="arbor-e2e-")
    env = {**os.environ, "ARBOR_DATA_DIR": data_dir, "PORT": str(port), "BOT_DRIVER": "sim", "XAI_API_KEY": "",
           "PUBLIC_BASE_URL": "", "GROKBOT_WEBHOOK_URL_AP": "", "GROKBOT_WEBHOOK_URL_CLOSE": "",
           "SIM_STEP_DELAY": os.environ.get("SIM_STEP_DELAY") or "0.3"}
    log = open(Path(data_dir) / "server.log", "w")
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port), "--log-level", "warning"],
                            cwd=Path(__file__).resolve().parent.parent, env=env, stdout=log, stderr=subprocess.STDOUT)

    def stop() -> None:
        proc.terminate()
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()
        log.close()
        shutil.rmtree(data_dir, ignore_errors=True)

    atexit.register(stop)
    base = f"http://127.0.0.1:{port}"
    for _ in range(120):
        if proc.poll() is not None:
            raise SystemExit(f"the private control plane exited early:\n{(Path(data_dir) / 'server.log').read_text()[-2000:]}")
        try:
            if httpx.get(f"{base}/api/meta", timeout=2).status_code == 200:
                print(f"private control plane on {base} (simulation, throwaway data in {data_dir})")
                return base
        except httpx.HTTPError:
            pass
        time.sleep(0.5)
    raise SystemExit("the private control plane did not start within 60 s")


ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
RESET = "--no-reset" not in sys.argv[1:]
unknown = [a for a in sys.argv[1:] if a.startswith("--") and a != "--no-reset"]
if unknown:
    raise SystemExit(f"unknown option {unknown[0]} (the only option is --no-reset)\n\n{__doc__}")
BASE = ARGS[0].rstrip("/") if ARGS else _private_control_plane()
c = httpx.Client(base_url=BASE, timeout=60)
if ARGS:
    try:
        c.get("/api/meta", timeout=5).raise_for_status()
    except httpx.HTTPError as exc:
        raise SystemExit(f"cannot reach the control plane at {BASE} ({type(exc).__name__}: {exc}).\nStart it first "
                         "(cd backend && uv run uvicorn app.main:app --port <port>), or run the script without a URL to "
                         "use a private one.")
def login(role, uid=None):
    r = c.post("/api/auth/demo-login", json={"role": role, "user_id": uid}); r.raise_for_status(); return {"Authorization": "Bearer " + r.json()["token"]}
CL, EM = login("client"), login("employee")
def get(h, p):
    r = c.get(p, headers=h); assert r.status_code == 200, (p, r.status_code, r.text[:400]); return r.json()
def post(h, p, body=None, ok=(200,)):
    r = c.post(p, headers=h, json=body or {}); assert r.status_code in ok, (p, r.status_code, r.text[:600]); return r.json()
# Where a workflow can stop without the script: terminal, or held for a person the script will not be.
STOPPED = {"completed", "rejected", "cancelled", "failed", "blocked", "paused"}
def stop(d, why):
    w = d["workflow"]
    print(f"{why}: {w['id']} is {w['status']} at stage {w['stage']}" + (f" - {w['error']}" if w.get("error") else ""))
    for e in d["events"][:10]: print("   ", e["ts"][11:19], e["actor"], "|", e["kind"], "|", e["title"], "|", e["detail"][:150])
    raise SystemExit(1)
def wait(wf_id, statuses, timeout=60):
    t = time.time()
    while time.time() - t < timeout:
        d = get(EM, f"/api/employee/workflows/{wf_id}")
        status = d["workflow"]["status"]
        if status in statuses: return d["workflow"]
        if status in STOPPED: stop(d, f"STOPPED (expected {' or '.join(sorted(statuses))})")
        time.sleep(0.15)
    stop(get(EM, f"/api/employee/workflows/{wf_id}"), f"TIMEOUT after {timeout}s (expected {' or '.join(sorted(statuses))})")
def pending(wf_id, audience):
    d = get(EM, f"/api/employee/workflows/{wf_id}")
    return [a for a in d["approvals"] if a["status"] == "pending" and a["audience"] == audience]
def show(wf_id, n=40):
    d = get(EM, f"/api/employee/workflows/{wf_id}")
    w = d["workflow"]; print(f"== {w['id']} {w['title']} | {w['status']} | stage {w['stage']} | driver {w['driver']}")
    print("   steps:", " > ".join(f"{s['key']}:{s['status']}" for s in w["steps"]))
    return d

if ARGS and RESET:
    post(EM, "/api/employee/admin/reset-demo"); print("reset demo data on", BASE)
print("meta:", get({}, "/api/meta")["ai"])
# ---------------- WF1 / S1 ----------------
r = post(CL, "/api/client/documents/sample", {"sample_id": "S1"}); wf1 = r["workflow"]["id"]; print("S1 ->", wf1)
wait(wf1, {"awaiting_employee"}); d = show(wf1)
a = pending(wf1, "employee")[0]; print("   employee package:", a["kind"], a["guardrail_class"], "|", a["title"], "|", a["summary"][:160]); print("   rec:", a["recommendation"][:200]); print("   impact:", a["impact"][:200])
det = get(EM, f"/api/employee/approvals/{a['id']}"); assert det["entry"] and det["document"], "approval detail incomplete"
post(EM, f"/api/employee/approvals/{a['id']}/decide", {"decision": "correct", "correction": {"account_code": "1500"}, "note": "Espresso machine is equipment"})
wait(wf1, {"awaiting_client"}); show(wf1)
todos = get(CL, "/api/client/todos")["pending"]; t = [x for x in todos if x["approval"]["workflow_id"] == wf1][0]
print("   client todo:", t["approval"]["title"], "|", t["booked_as"], "|", t["approval"]["impact"][:140])
post(CL, f"/api/client/todos/{t['approval']['id']}/decide", {"decision": "approve"})
wait(wf1, {"awaiting_employee"}); d = show(wf1)
a = pending(wf1, "employee")[0]; print("   learning package:", a["kind"], "|", a["title"], "|", a["summary"][:200]); assert a["kind"] == "learning_rule"
det = get(EM, f"/api/employee/approvals/{a['id']}"); print("   tests:", det["rule"]["test_results"]["passed"], "/", det["rule"]["test_results"]["total"]); 
for cse in det["rule"]["test_results"]["cases"]: print("      ", "PASS" if cse["passed"] else "FAIL", cse["kind"], "|", cse["description"][:110], "|", cse["expected"], "->", cse["actual"])
post(EM, f"/api/employee/approvals/{a['id']}/decide", {"decision": "approve"})
w = wait(wf1, {"completed"}); d = show(wf1)
print("   bill:", d["bill"]["status"], d["bill"]["category_code"], d["bill"]["payment_ref"], "| rule:", d["rule"]["id"], d["rule"]["status"], "v", d["rule"]["version"])
assert d["bill"]["status"] == "paid" and d["rule"]["status"] == "published"
print("   events:", len(d["events"]), "| tasks:", [(x["bot"], x["status"]) for x in d["tasks"]])
# ---------------- WF1 / S4 (rule reused) ----------------
r = post(CL, "/api/client/documents/sample", {"sample_id": "S4"}); wf4 = r["workflow"]["id"]; print("S4 ->", wf4)
wait(wf4, {"awaiting_client", "awaiting_employee"}); d = show(wf4)
assert d["workflow"]["status"] == "awaiting_client", "S4 should be auto-validated under the learned rule"
print("   S4 entry:", [(l["account_code"], l["debit"], l["credit"]) for l in d["journal_entries"][0]["lines"]], d["journal_entries"][0]["approved_by"])
t = [x for x in get(CL, "/api/client/todos")["pending"] if x["approval"]["workflow_id"] == wf4][0]
post(CL, f"/api/client/todos/{t['approval']['id']}/decide", {"decision": "approve"}); wait(wf4, {"completed"}); show(wf4)
# ---------------- WF1 / S2 (routine) ----------------
r = post(CL, "/api/client/documents/sample", {"sample_id": "S2"}); wf2 = r["workflow"]["id"]; print("S2 ->", wf2)
wait(wf2, {"awaiting_client", "awaiting_employee"}); d = show(wf2); assert d["workflow"]["status"] == "awaiting_client"
t = [x for x in get(CL, "/api/client/todos")["pending"] if x["approval"]["workflow_id"] == wf2][0]
post(CL, f"/api/client/todos/{t['approval']['id']}/decide", {"decision": "reject", "note": "Hold until next week"}); w = wait(wf2, {"rejected"}); show(wf2)
# ---------------- WF1 / S3 (bank change + injection) ----------------
r = post(CL, "/api/client/documents/sample", {"sample_id": "S3"}); wf3 = r["workflow"]["id"]; print("S3 ->", wf3)
wait(wf3, {"blocked"}); d = show(wf3); print("   doc flags:", d["document"]["flags"], "| injection:", d["document"]["extracted"]["injection_detected"])
a = pending(wf3, "employee")[0]; print("   D package:", a["kind"], a["guardrail_class"], "|", a["summary"][:200]); assert a["kind"] == "bank_change_verification"
post(EM, f"/api/employee/approvals/{a['id']}/decide", {"decision": "approve", "note": "Spoke with Dana in AR at Packline on the number on file"})
wait(wf3, {"awaiting_employee"}); d = show(wf3); a = pending(wf3, "employee")[0]; print("   B package:", a["kind"], "|", a["summary"][:220]); assert a["kind"] == "journal_entry_review"
post(EM, f"/api/employee/approvals/{a['id']}/decide", {"decision": "approve"})
wait(wf3, {"awaiting_client"}); t = [x for x in get(CL, "/api/client/todos")["pending"] if x["approval"]["workflow_id"] == wf3][0]
print("   pay to acct:", t["approval"]["action"]["payload"]["bank_last4"])
post(CL, f"/api/client/todos/{t['approval']['id']}/decide", {"decision": "approve"}); wait(wf3, {"completed"}); show(wf3)
# duplicate upload
r = post(CL, "/api/client/documents/sample", {"sample_id": "S1"}); wfd = r["workflow"]["id"]; w = wait(wfd, {"rejected", "completed"}); print("duplicate S1 ->", w["status"], "|", get(EM, f"/api/employee/workflows/{wfd}")["document"]["status"])
# ---------------- WF2 / close ----------------
w = post(EM, "/api/employee/close/start", {"client_id": "CL-001", "period": "2026-11"}); wfc = w["id"]; print("CLOSE ->", wfc)
wait(wfc, {"awaiting_client"}); d = show(wfc); print("   rec:", d["close"]["reconciliation"]); print("   exceptions:", [(e["kind"], e["title"], e["status"]) for e in d["close"]["exceptions"]])
t = [x for x in get(CL, "/api/client/todos")["pending"] if x["approval"]["workflow_id"] == wfc][0]
print("   client todo:", t["approval"]["title"], "|", t["approval"]["summary"][:160], "| options:", [o["label"] for o in t["approval"]["options"]])
post(CL, f"/api/client/todos/{t['approval']['id']}/decide", {"decision": "approve", "option_id": "opt1", "explanation": "Monthly lease on the roaster afterburner"})
wait(wfc, {"awaiting_employee"}); d = show(wfc); a = pending(wfc, "employee")[0]; assert a["kind"] == "close_signoff", a["kind"]
print("   signoff:", a["summary"][:260]); print("   rec:", a["recommendation"][:200]); print("   impact:", a["impact"][:200])
det = get(EM, f"/api/employee/approvals/{a['id']}"); print("   entries:", [(e["id"], e["memo"][:40], e["total"]) for e in det["entries"]])
for chk in det["close"]["checklist"]: print("      ", chk["status"].upper(), chk["label"], "|", chk["detail"][:120])
for v in [v for v in det["close"]["variances"] if v["flagged"]]: print("      VAR", v["code"], v["name"], v["current"], v["prior"], "|", v["comment"])
print("   commentary:", det["close"]["commentary"])
post(EM, f"/api/employee/approvals/{a['id']}/decide", {"decision": "approve"})
wait(wfc, {"awaiting_employee", "completed"}); d = show(wfc)
a = pending(wfc, "employee"); 
if a: 
    print("   learning:", a[0]["title"], "|", a[0]["summary"]); post(EM, f"/api/employee/approvals/{a[0]['id']}/decide", {"decision": "approve"}); wait(wfc, {"completed"}); d = show(wfc)
print("   close:", d["close"]["status"], d["close"]["reconciliation"], "signed", d["close"]["signed_off_by"], "| package:", bool(d["close"]["package"]))
pk = get(CL, "/api/client/finances/close?period=2026-11"); print("   client sees:", pk["status"], pk["commentary"][:2] if pk["commentary"] else None)
print("   rules now:", [(r["id"], r["status"], r["title"][:50]) for r in get(EM, "/api/employee/knowledge")["rules"] if r["id"] > "RULE-006"])
# ---------------- misc endpoints ----------------
for p in ["/api/employee/command-center", "/api/employee/clients", "/api/employee/clients/CL-001", "/api/employee/bots", "/api/employee/bots/accounting", "/api/employee/handoffs", "/api/employee/webhooks", "/api/employee/tools", "/api/employee/knowledge", "/api/employee/messages", "/api/employee/search?q=great", "/api/employee/admin/integrations", "/api/employee/admin/audit", "/api/employee/admin/users", "/api/employee/tasks", "/api/employee/close", "/api/employee/accounts", "/api/employee/approvals?status=decided", "/api/employee/clients/CL-001/ledger?period=2026-11", "/api/employee/clients/CL-001/reports/trial-balance", "/api/employee/clients/CL-002/client-view"]:
    get(EM, p)
for p in ["/api/client/home", "/api/client/todos", "/api/client/finances/overview", "/api/client/finances/periods", "/api/client/finances/pnl", "/api/client/finances/balance-sheet", "/api/client/finances/cash-flow", "/api/client/finances/ar", "/api/client/finances/ap", "/api/client/finances/accounts/5010/ledger?period=2026-11", "/api/client/documents", "/api/client/documents/samples", "/api/client/workflows", "/api/client/connect", "/api/client/messages", "/api/client/meetings/slots", "/api/client/activity"]:
    get(CL, p)
print("chat client:", post(CL, "/api/client/assistant/chat", {"messages": [{"role": "user", "content": "Why is margin down this month?"}], "page": "/client/finances"})["reply"][:300])
print("chat employee:", post(EM, "/api/employee/assistant/chat", {"messages": [{"role": "user", "content": "What needs my attention?"}], "page": "/employee"})["reply"][:300])
m = post(CL, "/api/client/messages", {"body": "How much cash do we have?"}); print("msg reply:", (m["reply"] or {}).get("body", "")[:160])
slots = get(CL, "/api/client/meetings/slots"); mt = post(CL, "/api/client/meetings", {"start": slots[0]["start"], "topic": "Cash planning"}); print("meeting:", mt["title"], mt["start"])
assert c.get(mt["ics_url"], headers=CL).status_code == 200
cc = get(EM, "/api/employee/command-center"); print("briefing:", cc["briefing"]["headline"], cc["briefing"]["bullets"][:3]); print("stats:", cc["stats"])
print("metrics:", get(EM, "/api/employee/knowledge")["metrics"])
hooks = get(EM, "/api/employee/webhooks"); print("webhooks:", len(hooks), hooks[0]["event"], hooks[0]["target"], hooks[0]["status_code"], hooks[0]["driver"])
r = c.post("/mcp", headers={"Authorization": "Bearer nope"}, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}); print("mcp unauth:", r.status_code)
print("ALL OK")
