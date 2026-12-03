"""Chat assistant ("Grok available everywhere"): simulated mode for both portals, client scoping,
page-aware suggestions and the Grok API path with a stubbed agent loop."""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest

pytest.importorskip("app.accounting")
seed = pytest.importorskip("app.seed")

from app import accounting, assistant  # noqa: E402
from app.config import settings  # noqa: E402
from app.store import store  # noqa: E402
from app.util import money, now_iso, pct, r2  # noqa: E402

JORDAN, MAYA, MARCUS = "U-001", "U-002", "U-005"
KERRYTOWN, HURON, NORTHSIDE = "CL-001", "CL-002", "CL-003"
REAL_GROK_LOADER = assistant._grok
MUTABLE = ("messages", "meetings", "events", "approvals", "workflows", "tasks")
FALLBACK_HEADS = ("Here is where", "Here is the firm at a glance", "I couldn't pull")


# ───────────────────────── fixtures & helpers ─────────────────────────
@pytest.fixture(scope="module", autouse=True)
def seeded(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("assistant")
    mp = pytest.MonkeyPatch()
    mp.setattr(seed, "SAMPLES_DIR", tmp / "samples")   # sample and vault PDFs go to the temp folder too
    mp.setattr(seed, "VAULT_DIR", tmp / "vault")
    old_path = store.path
    store.path = tmp / "t.xlsx"
    store.clear()
    seed.build(store)
    yield
    store.path = old_path   # leave the deterministic seed in place for any module that runs after this one
    mp.undo()


@pytest.fixture(autouse=True)
def simulated(monkeypatch):
    """No API key, no network: every test runs the deterministic router unless it swaps the stub."""
    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: False))


@pytest.fixture(autouse=True)
def restore_rows():
    """Tests add messages / meetings / approvals / workflows; remove them again so tests stay independent."""
    before = {t: {r["id"] for r in store.all(t)} for t in MUTABLE}
    yield
    for table, ids in before.items():
        for row in store.all(table):
            if row["id"] not in ids:
                store.delete(table, row["id"])


def ask(user_id: str, text: str, *, history: list[dict] | None = None, page: str | None = None,
        client_id: str | None = None) -> dict:
    user = dict(store.get("users", user_id))
    messages = [*(history or []), {"role": "user", "content": text}]
    res = asyncio.run(assistant.chat(user["role"], user, messages, page=page, client_id=client_id))
    check_shape(res)
    return res


def check_shape(res: dict) -> None:
    assert set(res) == {"reply", "tool_calls", "mode", "suggestions"}
    assert res["mode"] in ("grok_api", "simulated")
    assert isinstance(res["reply"], str) and res["reply"].strip()
    assert len(res["reply"].split()) <= 135, f"reply too long ({len(res['reply'].split())} words):\n{res['reply']}"
    assert isinstance(res["tool_calls"], list)
    for call in res["tool_calls"]:
        assert set(call) == {"name", "summary"} and call["name"] in assistant.TOOLS and call["summary"]
    assert 1 <= len(res["suggestions"]) <= 4 and all(isinstance(s, str) and s for s in res["suggestions"])


def tools_used(res: dict) -> set[str]:
    return {c["name"] for c in res["tool_calls"]}


def turn(history: list[dict], user_text: str, res: dict) -> list[dict]:
    return [*history, {"role": "user", "content": user_text}, {"role": "assistant", "content": res["reply"]}]


def add_approval(**fields) -> dict:
    row = {"client_id": KERRYTOWN, "kind": "payment_authorization", "audience": "client", "status": "pending",
           "title": "Authorize payment to Mitten Coffee Importers", "summary": "Green coffee invoice MC-5582",
           "recommendation": "Authorize", "impact": "", "policy": "POL-C1 Payment & payroll authorization",
           "guardrail_class": "C", "requested_by": "cash_operations", "requested_at": now_iso(), "amount": 4024.00,
           "due_date": "2026-12-13", "evidence": [], "action": {}, "options": [], "action_version": 1}
    row.update(fields)
    return store.insert("approvals", row)


def add_workflow(**fields) -> dict:
    steps = [{"key": k, "label": label, "actor": actor, "status": status, "started_at": None, "finished_at": None,
              "summary": None, "waiting_on": None}
             for k, label, actor, status in [
                 ("upload", "Upload", "client", "done"), ("extract", "Extract", "document_intelligence", "done"),
                 ("classify", "Classify", "accounting", "done"), ("review", "Review", "controller", "waiting"),
                 ("authorize", "Authorize", "cash_operations", "pending"), ("execute", "Execute", "system", "pending"),
                 ("sync", "Sync", "client_relations", "pending"), ("learn", "Learn", "learning", "pending")]]
    row = {"type": "ap_invoice", "client_id": KERRYTOWN, "title": "Bill to Pay - Great Lakes espresso machine",
           "status": "awaiting_employee", "stage": "review", "steps": steps, "created_at": now_iso(),
           "updated_at": now_iso(), "created_by": "Maya Okafor", "subject_type": "document", "amount": 8450.00,
           "risk": "medium", "driver": "sim", "context": {}}
    row.update(fields)
    return store.insert("workflows", row)


# ───────────────────────── client portal (Client Relations bot) ─────────────────────────
def test_reply_shape_and_simulated_mode():
    res = ask(MAYA, "How's my cash looking?")
    assert res["mode"] == "simulated"
    assert res["tool_calls"], "simulated answers must be built from tool calls"


def test_cash_and_runway():
    ov = accounting.overview(KERRYTOWN)
    res = ask(MAYA, "How much cash runway do I have?")
    assert "get_cash_position" in tools_used(res)
    assert money(ov["cash"]) in res["reply"]
    assert "runway" in res["reply"].lower()
    assert money(ov["ap_due_7d"]) in res["reply"] and money(ov["ar_open"]) in res["reply"]


def test_revenue_and_profit_this_month():
    p = accounting.pnl(KERRYTOWN, "2026-11")
    res = ask(MAYA, "What were my revenue and profit this month?")
    assert "get_profit_and_loss" in tools_used(res)
    assert money(p["total_revenue"]) in res["reply"] and money(p["net_income"]) in res["reply"]
    assert "November" in res["reply"] and "preliminary" in res["reply"]


def test_last_month_and_named_month():
    october = accounting.pnl(KERRYTOWN, "2026-10")
    for question in ("How did we do last month?", "What was revenue in October?"):
        res = ask(MAYA, question)
        assert money(october["total_revenue"]) in res["reply"] and "October" in res["reply"]
        assert "preliminary" not in res["reply"]


def test_margin_change_names_the_cogs_driver():
    nov, octo = accounting.pnl(KERRYTOWN, "2026-11"), accounting.pnl(KERRYTOWN, "2026-10")
    assert octo["gross_margin"] > nov["gross_margin"]
    coffee = next(line for line in nov["cogs"] if line["code"] == "5010")
    coffee_oct = next(line for line in octo["cogs"] if line["code"] == "5010")
    res = ask(MAYA, "Why is margin down this month?")
    assert "explain_margin_change" in tools_used(res)
    reply = res["reply"]
    assert "Green Coffee" in reply and "5010" in reply                      # the account that moved
    assert money(coffee["amount"]) in reply and money(coffee_oct["amount"]) in reply
    assert "+" + money(r2(coffee["amount"] - coffee_oct["amount"])) in reply  # by how much
    assert pct(octo["gross_margin"]) in reply and pct(nov["gross_margin"]) in reply  # before / after
    assert "fell" in reply and "October" in reply and "November" in reply


def test_biggest_expenses_and_single_account():
    p = accounting.pnl(KERRYTOWN, "2026-11")
    res = ask(MAYA, "What are my biggest expenses?")
    top = max(p["cogs"] + p["expenses"], key=lambda line: line["amount"])
    assert top["name"] in res["reply"] and money(top["amount"]) in res["reply"]
    rent = next(line for line in p["expenses"] if line["code"] == "6100")
    res = ask(MAYA, "How much did I spend on rent?")
    assert "Rent" in res["reply"] and money(rent["amount"]) in res["reply"]


def test_why_did_profit_change():
    nov, octo = accounting.pnl(KERRYTOWN, "2026-11"), accounting.pnl(KERRYTOWN, "2026-10")
    res = ask(MAYA, "Why did my profit change?")
    assert "explain_profit_change" in tools_used(res)
    assert money(nov["net_income"]) in res["reply"] and money(octo["net_income"]) in res["reply"]


def test_todos_empty_then_listed():
    res = ask(MAYA, "What do I need to do?")
    assert "list_todos" in tools_used(res)
    assert "Nothing needs your sign-off" in res["reply"]
    assert "Connect billing system" in res["reply"]          # open setup step is still surfaced
    add_approval()
    add_approval(kind="transaction_explanation", title="Explain: ACH DEBIT LAKESHORE EQUIP LEASING",
                 amount=-1840.00, due_date=None, guardrail_class="B")
    add_approval(client_id=HURON, title="Authorize payment to Someone Else Entirely")
    res = ask(MAYA, "What do you need from me?")
    assert "2 things need you" in res["reply"]
    assert "Authorize payment to Mitten Coffee Importers" in res["reply"] and "$4,024.00" in res["reply"]
    assert "LAKESHORE" in res["reply"]
    assert "Someone Else" not in res["reply"]


def test_bills_due_what_do_i_owe():
    ap = accounting.ap_view(KERRYTOWN)
    for question in ("What do I owe?", "What bills are due soon?"):
        res = ask(MAYA, question)
        assert "list_bills" in tools_used(res)
        assert money(ap["total"]) in res["reply"] and money(ap["due_7d"]) in res["reply"]
        for vendor, amount in (("Mitten Coffee Importers", "$18,940.00"), ("Packline Supply Co.", "$1,260.00"),
                               ("Kerrytown Property Group", "$5,200.00")):
            assert vendor in res["reply"] and amount in res["reply"]
    assert "due tomorrow" in res["reply"]                    # rent is due 2026-12-01


def test_bills_for_one_vendor_and_overdue_wording():
    res = ask(MAYA, "Has Mitten been paid?")
    assert "list_bills" in tools_used(res)
    assert "Mitten Coffee Importers: 1 open bill, $18,940.00" in res["reply"]
    assert "Last paid" in res["reply"] and "Paid to date" in res["reply"]
    assert "Packline" not in res["reply"]
    res = ask(MAYA, "Any overdue bills?")
    assert "None are overdue" in res["reply"] and "$25,400.00" in res["reply"]


def test_who_owes_me_overdue_invoices():
    ar = accounting.ar_view(KERRYTOWN)
    for question in ("Who owes me money?", "Any overdue invoices?"):
        res = ask(MAYA, question)
        assert "list_receivables" in tools_used(res)
        assert money(ar["total"]) in res["reply"] and money(ar["overdue"]) in res["reply"]
        assert "$2,480.00" in res["reply"] and "34 days overdue" in res["reply"]
        assert "$1,120.00" in res["reply"] and "9 days overdue" in res["reply"]


def test_document_status():
    docs = store.find("documents", client_id=KERRYTOWN)
    res = ask(MAYA, "What's the status of my documents?")
    assert "get_document_status" in tools_used(res)
    assert f"{len(docs)} documents on file" in res["reply"] and "processed" in res["reply"]
    assert any(d["filename"] in res["reply"] for d in docs)


def test_is_the_month_closed():
    res = ask(MAYA, "Is the month closed?")
    assert "get_close_status" in tools_used(res)
    assert "November 2026 is still open" in res["reply"]
    assert "4 bank transactions unmatched" in res["reply"]
    assert money(r2(2315.40 - 612.88 - 1840.00 - 59.99)) in res["reply"]
    assert "October 2026" in res["reply"]                    # last closed month
    res = ask(MAYA, "Is October closed?")
    assert "October 2026 is closed" in res["reply"] and "Jordan Reyes" in res["reply"]


def test_talk_to_a_human_offers_the_controller_without_sending():
    before = len(store.all("messages"))
    res = ask(MAYA, "I want to talk to a human")
    assert "Jordan Reyes" in res["reply"]
    assert {"get_my_accountant", "list_meeting_slots"} <= tools_used(res)
    assert len(store.all("messages")) == before


def test_tell_jordan_posts_to_the_thread():
    res = ask(MAYA, "Tell Jordan that the Lakeshore charge is our new grinder lease")
    assert "message_accountant" in tools_used(res)
    assert "Sent to Jordan Reyes" in res["reply"]
    sent = store.find("messages", client_id=KERRYTOWN)[-1]
    assert sent["from_type"] == "client" and sent["from_name"] == "Maya Okafor"
    assert sent["body"] == "The Lakeshore charge is our new grinder lease"
    assert not sent["read_by_firm"]


def test_message_my_accountant_two_step():
    before = len(store.all("messages"))
    first = ask(MAYA, "Message my accountant")
    assert "What would you like me to tell Jordan" in first["reply"]
    assert len(store.all("messages")) == before
    history = turn([], "Message my accountant", first)
    res = ask(MAYA, "We are opening a second cafe in March", history=history)
    assert "Sent to Jordan Reyes" in res["reply"]
    assert store.find("messages", client_id=KERRYTOWN)[-1]["body"] == "We are opening a second cafe in March"
    # ...and declining sends nothing
    count = len(store.all("messages"))
    res = ask(MAYA, "never mind", history=history)
    assert "nothing was sent" in res["reply"] and len(store.all("messages")) == count


def test_book_a_meeting_offer_then_pick():
    before = len(store.find("meetings", client_id=KERRYTOWN))
    offer = ask(MAYA, "Book a call with my accountant")
    assert "Which time works" in offer["reply"] and "Jordan Reyes" in offer["reply"]
    assert "list_meeting_slots" in tools_used(offer)
    assert all(s.startswith("Book ") for s in offer["suggestions"])
    assert len(store.find("meetings", client_id=KERRYTOWN)) == before   # offering is not booking
    history = turn([], "Book a call with my accountant", offer)

    res = ask(MAYA, offer["suggestions"][0], history=history)           # click a suggested slot
    assert "book_meeting" in tools_used(res) and res["reply"].startswith("**Booked:")
    meetings = store.find("meetings", client_id=KERRYTOWN)
    assert len(meetings) == before + 1 and meetings[-1]["with_name"] == "Jordan Reyes"
    assert meetings[-1]["status"] == "booked"

    res = ask(MAYA, "2", history=history)                               # or answer with the option number
    assert res["reply"].startswith("**Booked:")
    assert len(store.find("meetings", client_id=KERRYTOWN)) == before + 2


def test_declining_the_offered_slots_books_nothing():
    before = len(store.find("meetings", client_id=KERRYTOWN))
    offer = ask(MAYA, "Book a call with my accountant")
    history = turn([], "Book a call with my accountant", offer)
    res = ask(MAYA, "no thanks", history=history)
    assert "nothing was booked" in res["reply"] and not res["tool_calls"]
    res = ask(MAYA, "How's my cash looking?", history=history)      # an unrelated question is answered normally
    assert "get_cash_position" in tools_used(res)
    assert len(store.find("meetings", client_id=KERRYTOWN)) == before
    res = ask(MAYA, "Wednesday morning", history=history)
    assert res["reply"].startswith("**Booked:") and "Wed, Dec 2 at 10:00 AM" in res["reply"]


def test_book_a_meeting_directly_with_day_time_and_topic():
    res = ask(MAYA, "Book a meeting tomorrow at 2pm about cash flow")
    assert res["reply"].startswith("**Booked:")
    meeting = store.find("meetings", client_id=KERRYTOWN)[-1]
    assert meeting["start"].startswith("2026-12-01T14:00")
    assert meeting["topic"] == "Cash flow" and "Dec 1 at 2:00 PM" in res["reply"]


def test_unavailable_time_reoffers_slots():
    before = len(store.find("meetings", client_id=KERRYTOWN))
    res = ask(MAYA, "Schedule a call on Saturday at 9pm")
    assert "don't have that exact time" in res["reply"] and "Which time works" in res["reply"]
    assert len(store.find("meetings", client_id=KERRYTOWN)) == before


def test_next_meeting_lookup():
    res = ask(MAYA, "When is my next meeting?")
    assert "get_meetings" in tools_used(res)
    assert "Monthly review call" in res["reply"] and "Dec 3" in res["reply"]


def test_greeting_and_help():
    ov = accounting.overview(KERRYTOWN)
    hello = ask(MAYA, "Hello!")
    assert "Hi Maya" in hello["reply"] and "Kerrytown Coffee Roasters" in hello["reply"]
    assert money(ov["cash"]) in hello["reply"]
    helped = ask(MAYA, "What can you do?")
    assert "Client Relations" in helped["reply"] and "Tell Jordan" in helped["reply"]
    empty = asyncio.run(assistant.chat("client", dict(store.get("users", MAYA)), []))
    check_shape(empty)
    assert "Hi Maya" in empty["reply"]


def test_sensitive_questions_go_to_the_controller():
    before = len(store.all("messages"))
    question = "Can I deduct the new espresso machine on my taxes?"
    res = ask(MAYA, question)
    assert "Jordan Reyes" in res["reply"] and "tax or legal advice" in res["reply"]
    assert "Reply **yes**" in res["reply"]
    assert len(store.all("messages")) == before              # nothing is sent without consent
    yes = ask(MAYA, "Yes please", history=turn([], question, res))
    assert "Sent to Jordan Reyes" in yes["reply"]
    assert question in store.find("messages", client_id=KERRYTOWN)[-1]["body"]


def test_other_client_pages():
    res = ask(MAYA, "Are my accounts connected?")
    assert "get_connections" in tools_used(res) and "InvoiceDock" in res["reply"] and "needs attention" in res["reply"]
    res = ask(MAYA, "What is your monthly fee?")
    assert "get_firm_billing" in tools_used(res) and "$1,450.00" in res["reply"] and "Dec 10" in res["reply"]
    res = ask(MAYA, "What happens after I upload an invoice?")
    assert "Nothing is paid until you authorize it" in res["reply"]
    res = ask(MAYA, "What have you done for me lately?")
    assert "get_recent_activity" in tools_used(res)
    res = ask(MAYA, "How has revenue trended?")
    assert "get_monthly_trend" in tools_used(res) and "6 months" in res["reply"]
    res = ask(MAYA, "How much was the last payroll?")
    assert "get_payroll" in tools_used(res) and "gross" in res["reply"]


def test_unknown_question_falls_back_to_a_numbers_first_snapshot():
    ov = accounting.overview(KERRYTOWN)
    res = ask(MAYA, "zxqv flurble wumpus")
    assert res["tool_calls"] and money(ov["cash"]) in res["reply"] and money(ov["revenue_mtd"]) in res["reply"]


def test_client_is_strictly_scoped_to_their_own_business():
    mine, theirs = accounting.overview(KERRYTOWN), accounting.overview(HURON)
    assert money(mine["cash"]) != money(theirs["cash"])
    marcus = ask(MARCUS, "How's my cash looking?")
    assert money(theirs["cash"]) in marcus["reply"] and money(mine["cash"]) not in marcus["reply"]
    # naming another client - or passing its id - never leaves the signed-in client's books
    maya = ask(MAYA, "What is Huron Valley HVAC's cash balance?", client_id=HURON)
    assert money(mine["cash"]) in maya["reply"] and money(theirs["cash"]) not in maya["reply"]
    ctx = assistant.Ctx(portal="client", user=dict(store.get("users", MAYA)), client_id=KERRYTOWN)
    out = assistant._run(ctx, "get_cash_position", {"client_id": HURON, "client": "Huron Valley HVAC"})
    assert out["cash"] == mine["cash"] and out["client"] == "Kerrytown Coffee Roasters"
    # employee-only tools are not reachable from the client portal
    denied = assistant._run(ctx, "get_portfolio_summary", {}, strict=False)
    assert "error" in denied
    names = {spec["name"] for spec in assistant._tool_specs("client")}
    assert "get_portfolio_summary" not in names and "draft_client_message" not in names
    assert all("client_id" not in spec["parameters"]["properties"] for spec in assistant._tool_specs("client"))
    # a client user can never be served as an employee
    res = asyncio.run(assistant.chat("employee", dict(store.get("users", MAYA)),
                                     [{"role": "user", "content": "Give me the portfolio overview"}]))
    assert "Huron Valley HVAC" not in res["reply"] and "Northside" not in res["reply"]


CLIENT_PAGES = ["/client", "/client/todo", "/client/finances", "/client/documents", "/client/connect", None, "home"]
EMPLOYEE_PAGES = ["/employee", "/employee/clients", "/employee/clients/CL-001", "/employee/workflows",
                  "/employee/workflows/WF-2001", "/employee/workforce", "/employee/knowledge", "/employee/messages",
                  "/employee/admin", None]


@pytest.mark.parametrize("page", CLIENT_PAGES)
def test_client_suggestions_are_short_and_answerable(page):
    prompts = assistant.suggestions("client", page)
    assert 3 <= len(prompts) <= 4 and len(set(prompts)) == len(prompts)
    for prompt in prompts:
        assert len(prompt) <= 48
        res = ask(MAYA, prompt, page=page)
        assert res["tool_calls"], prompt
        assert not res["reply"].startswith(FALLBACK_HEADS), f"{prompt!r} fell through to the fallback"


def test_finance_page_suggests_the_margin_question():
    assert "Why is margin down this month?" in assistant.suggestions("client", "/client/finances")
    assert assistant.suggestions("client", "/client/finances") != assistant.suggestions("client", "/client/todo")
    assert assistant.suggestions("employee", "/employee/clients/CL-001") != assistant.suggestions("employee", "/employee/clients")


def test_client_follow_up_suggestions_are_answerable():
    for prompts in assistant._CLIENT_NEXT.values():
        for prompt in prompts:
            res = ask(MAYA, prompt)
            assert res["tool_calls"] and not res["reply"].startswith(FALLBACK_HEADS), prompt


# ───────────────────────── employee portal (Chief of Staff) ─────────────────────────
def test_what_needs_me_lists_decisions_most_severe_first():
    res = ask(JORDAN, "What needs me right now?")
    assert "list_pending_decisions" in tools_used(res)
    assert "Nothing is waiting on you" in res["reply"]
    review = add_approval(audience="employee", kind="journal_entry_review", guardrail_class="B", amount=8450.00,
                          title="Review entry: Great Lakes espresso machine", workflow_id="WF-2901")
    block = add_approval(audience="employee", kind="bank_change_verification", guardrail_class="D", amount=1136.50,
                         title="Verify changed bank details: Packline Supply Co.")
    add_approval()                                           # one item waiting on the client
    res = ask(JORDAN, "What needs me right now?")
    reply = res["reply"]
    assert "2 decisions waiting on you" in reply and "1 class D" in reply and "1 class B" in reply
    assert review["id"] in reply and block["id"] in reply and "WF-2901" in reply
    assert reply.index(block["id"]) < reply.index(review["id"])       # D (block) outranks B (review)
    assert "$8,450.00" in reply and "$1,136.50" in reply
    assert "waiting on clients: 1" in reply


def test_waiting_on_clients():
    add_approval()
    res = ask(JORDAN, "Which workflows are waiting on clients?")
    assert "1 item waiting on clients" in res["reply"]
    assert "Authorize payment to Mitten Coffee Importers" in res["reply"] and "Kerrytown" in res["reply"]


def test_portfolio_overview():
    res = ask(JORDAN, "Give me the portfolio overview")
    assert "get_portfolio_summary" in tools_used(res)
    total = r2(sum(accounting.overview(c)["revenue_mtd"] for c in (KERRYTOWN, HURON, NORTHSIDE)))
    assert money(total) in res["reply"] and "3 clients" in res["reply"]
    for name in ("Kerrytown Coffee Roasters", "Huron Valley HVAC", "Northside Dental Studio"):
        assert name in res["reply"]
    res = ask(JORDAN, "Which clients have overdue receivables?")
    assert money(accounting.overview(HURON)["ar_overdue"]) in res["reply"]
    assert res["reply"].index("Huron Valley HVAC") < res["reply"].index("Northside Dental Studio")
    res = ask(JORDAN, "Where are we on month-end close?")
    assert "November close" in res["reply"] and "3 not started" in res["reply"]


def test_firm_wide_questions_stay_firm_wide_with_a_client_in_focus():
    res = ask(JORDAN, "Which clients have overdue receivables?", client_id=KERRYTOWN)
    assert "get_portfolio_summary" in tools_used(res) and "Huron Valley HVAC" in res["reply"]
    res = ask(JORDAN, "Why is margin down this month?")              # no client in focus: compare the portfolio
    assert "Biggest margin move: Kerrytown Coffee Roasters" in res["reply"] and "-5.0 pts" in res["reply"]
    assert "-0.0" not in res["reply"]
    res = ask(JORDAN, "What needs me right now?", client_id=KERRYTOWN)
    assert "list_pending_decisions" in tools_used(res)


def test_client_summary_by_name_and_by_client_id():
    huron = accounting.overview(HURON)
    res = ask(JORDAN, "How is Huron Valley doing?")
    assert "get_client_summary" in tools_used(res)
    assert "Huron Valley HVAC" in res["reply"] and "CL-002" in res["reply"] and "watch" in res["reply"]
    assert money(huron["cash"]) in res["reply"] and money(huron["ar_overdue"]) in res["reply"]
    north = accounting.overview(NORTHSIDE)
    res = ask(JORDAN, "Summarize this client", client_id=NORTHSIDE)
    assert "Northside Dental Studio" in res["reply"] and money(north["cash"]) in res["reply"]
    res = ask(JORDAN, "Summarize this client", page="/employee/clients/CL-001")   # client taken from the page
    assert "Kerrytown Coffee Roasters" in res["reply"] and "Green Coffee" in res["reply"]


def test_employee_can_ask_any_client_finance_question():
    nov = accounting.pnl(KERRYTOWN, "2026-11")
    res = ask(JORDAN, "Why is Kerrytown's margin down?")
    assert "explain_margin_change" in tools_used(res)
    assert "Kerrytown Coffee Roasters (CL-001)" in res["reply"] and "Green Coffee" in res["reply"]
    assert pct(nov["gross_margin"]) in res["reply"]
    assert "Reply **yes**" not in res["reply"]               # client-only call to action
    res = ask(JORDAN, "What's open on the close?", client_id=KERRYTOWN)
    assert "November 2026 is still open" in res["reply"] and "4 bank transactions unmatched" in res["reply"]
    res = ask(JORDAN, "What bills are due soon?", client_id=KERRYTOWN)
    assert "Open payables" in res["reply"] and "$18,940.00" in res["reply"]


def test_workflow_status_by_id():
    wf = add_workflow()
    approval = add_approval(audience="employee", kind="journal_entry_review", guardrail_class="B",
                            workflow_id=wf["id"], title="Review entry: espresso machine capitalization")
    res = ask(JORDAN, f"What's the status of {wf['id']}?")
    assert "get_workflow" in tools_used(res)
    reply = res["reply"]
    assert wf["id"] in reply and "Great Lakes espresso machine" in reply and "Kerrytown Coffee Roasters" in reply
    assert "waiting on the accountant" in reply and "step 4/8 Review" in reply and "$8,450.00" in reply
    assert "Upload, Extract, Classify" in reply and approval["id"] in reply
    res = ask(JORDAN, "What's the status of this workflow?", page=f"/employee/workflows/{wf['id']}")
    assert wf["id"] in res["reply"] and "step 4/8 Review" in res["reply"]
    res = ask(JORDAN, "Where is WF-9999?")
    assert "can't find WF-9999" in res["reply"] and wf["id"] in res["reply"]


def test_bot_status_and_queues():
    res = ask(JORDAN, "What are the bots working on?")
    assert "get_bot_status" in tools_used(res) and "All 7 bots are idle" in res["reply"]
    wf = add_workflow(status="running", stage="classify")
    for status, title in (("running", "Classify invoice GL-20931"), ("queued", "Classify invoice MC-5582")):
        store.insert("tasks", {"workflow_id": wf["id"], "client_id": KERRYTOWN, "bot": "accounting",
                               "stage": "classify", "title": title, "status": status, "attempts": 1,
                               "created_at": now_iso(), "updated_at": now_iso()})
    res = ask(JORDAN, "Which bot has the longest queue?")
    assert "1 of 7 bots working" in res["reply"] and "1 task queued" in res["reply"]
    assert "04 Accounting" in res["reply"] and "Classify invoice GL-20931" in res["reply"] and wf["id"] in res["reply"]


def test_blocked_work():
    res = ask(JORDAN, "What's blocked?")
    assert "list_blocked_work" in tools_used(res) and "Nothing is blocked" in res["reply"]
    wf = add_workflow(status="blocked", title="Bill to Pay - Packline bank change", amount=1136.50,
                      error="Remit account ending 9026 differs from the vendor file (4471)")
    approval = add_approval(audience="employee", kind="bank_change_verification", guardrail_class="D",
                            workflow_id=wf["id"], title="Verify changed bank details: Packline Supply Co.")
    res = ask(JORDAN, "What's blocked?")
    reply = res["reply"]
    assert "1 workflow needs unblocking" in reply and wf["id"] in reply and "$1,136.50" in reply
    assert "9026" in reply and approval["id"] in reply and "class D" in reply


def test_draft_a_client_message_is_never_sent():
    add_approval()
    before = len(store.all("messages"))
    res = ask(JORDAN, "Draft a reminder for Kerrytown about their open to-dos")
    assert "draft_client_message" in tools_used(res)
    reply = res["reply"]
    assert "Draft to Maya Okafor" in reply and "not sent" in reply and "Hi Maya" in reply
    assert "Authorize payment to Mitten Coffee Importers" in reply and "Jordan, Arbor Ledger" in reply
    assert len(store.all("messages")) == before
    res = ask(JORDAN, "Draft a status update for this client", client_id=HURON)
    assert "Draft to Marcus Bell" in res["reply"] and money(accounting.overview(HURON)["cash"]) in res["reply"]
    assert len(store.all("messages")) == before
    names = {spec["name"] for spec in assistant._tool_specs("employee")}
    assert "message_accountant" not in names and "book_meeting" not in names


def test_employee_knowledge_messages_system_search():
    res = ask(JORDAN, "What rules were learned recently?")
    assert "get_knowledge_status" in tools_used(res) and "6 rules published" in res["reply"] and "RULE-00" in res["reply"]
    res = ask(JORDAN, "Which policies gate payments?")
    assert "POL-C1" in res["reply"] and "POL-D1" in res["reply"] and "POL-A1" not in res["reply"]
    res = ask(JORDAN, "Any unread client messages?")
    assert "get_client_messages" in tools_used(res)
    res = ask(JORDAN, "Which AI driver is active?")
    assert "get_system_status" in tools_used(res) and "AI driver" in res["reply"]
    res = ask(JORDAN, "Find Packline")
    assert "search_directory" in tools_used(res) and "Packline Supply Co." in res["reply"] and "4471" in res["reply"]


def test_employee_greeting_help_and_fallback():
    hello = ask(JORDAN, "hi")
    assert "Hi Jordan" in hello["reply"] and "Chief of Staff" in hello["reply"] and "0 decisions" in hello["reply"]
    helped = ask(JORDAN, "help")
    assert "Chief of Staff" in helped["reply"] and "can't approve" in helped["reply"]
    res = ask(JORDAN, "zxqv flurble wumpus")
    assert res["tool_calls"] and "3 clients" in res["reply"]


@pytest.mark.parametrize("page", EMPLOYEE_PAGES)
def test_employee_suggestions_are_short_and_answerable(page):
    prompts = assistant.suggestions("employee", page)
    assert 3 <= len(prompts) <= 4 and len(set(prompts)) == len(prompts)
    wf = add_workflow(id="WF-2001")
    for prompt in prompts:
        assert len(prompt) <= 48
        res = ask(JORDAN, prompt, page=page)
        assert res["tool_calls"], prompt
        assert not res["reply"].startswith(FALLBACK_HEADS), f"{prompt!r} fell through to the fallback"
    assert wf["id"] == "WF-2001"


def test_employee_follow_up_suggestions_are_answerable():
    for prompts in assistant._EMPLOYEE_NEXT.values():
        for prompt in prompts:
            res = ask(JORDAN, prompt, client_id=KERRYTOWN)
            assert res["tool_calls"] and not res["reply"].startswith(FALLBACK_HEADS), prompt


# ───────────────────────── Grok API path (stubbed agent loop) ─────────────────────────
def test_grok_mode_runs_tools_through_the_same_scoped_registry(monkeypatch):
    seen: dict = {}

    async def run_agent(*, system, messages, tools, execute, max_turns):
        seen.update(system=system, messages=messages, tools=tools, max_turns=max_turns)
        out = await execute("get_cash_position", {"client_id": HURON})       # the model tries another client
        denied = await execute("get_portfolio_summary", {})                  # ...and an employee-only tool
        seen.update(out=out, denied=denied)
        return SimpleNamespace(text=f"Cash is {money(out['cash'])}.", tool_calls=[])

    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: True, run_agent=run_agent))
    res = ask(MAYA, "How's my cash looking?", page="/client/finances")
    mine = accounting.overview(KERRYTOWN)
    assert res["mode"] == "grok_api" and res["reply"] == f"Cash is {money(mine['cash'])}."
    assert res["tool_calls"][0]["name"] == "get_cash_position" and money(mine["cash"]) in res["tool_calls"][0]["summary"]
    assert "error" in seen["denied"]
    assert seen["max_turns"] == 6 and seen["messages"][-1] == {"role": "user", "content": "How's my cash looking?"}
    system = seen["system"]
    assert "Client Relations" in system and "Kerrytown Coffee Roasters" in system and "Jordan Reyes" in system
    assert "2026-11-30" in system and "tax or legal advice" in system and "/client/finances" in system
    for spec in seen["tools"]:
        assert spec["type"] == "function" and spec["name"] in assistant.TOOLS and spec["description"]
        assert spec["parameters"]["type"] == "object"
    assert res["suggestions"] and "How's my cash looking?" not in res["suggestions"]


def test_grok_employee_prompt_and_tools(monkeypatch):
    seen: dict = {}

    async def run_agent(*, system, messages, tools, execute, max_turns):
        seen.update(system=system, tools={t["name"]: t for t in tools})
        out = await execute("get_client_summary", {"client_id": "Huron Valley"})
        return SimpleNamespace(text=f"{out['name']} is on watch.", tool_calls=[])

    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: True, run_agent=run_agent))
    res = ask(JORDAN, "How is Huron?", client_id=KERRYTOWN)
    assert res["mode"] == "grok_api" and res["reply"] == "Huron Valley HVAC is on watch."
    assert "Chief of Staff" in seen["system"] and "Kerrytown Coffee Roasters (CL-001)" in seen["system"]
    assert "client_id" in seen["tools"]["get_client_summary"]["parameters"]["properties"]
    assert seen["tools"]["get_workflow"]["parameters"]["required"] == ["workflow_id"]
    assert "message_accountant" not in seen["tools"]


def test_grok_failure_falls_back_to_simulated(monkeypatch):
    async def run_agent(**_):
        raise RuntimeError("HTTP 503 from the model")

    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: True, run_agent=run_agent))
    res = ask(MAYA, "Why is margin down this month?")
    assert res["mode"] == "simulated" and "Green Coffee" in res["reply"]

    async def empty(**_):
        return SimpleNamespace(text="   ", tool_calls=[])

    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: True, run_agent=empty))
    assert ask(JORDAN, "What needs me right now?")["mode"] == "simulated"


def test_grok_failure_after_an_action_never_repeats_it(monkeypatch):
    async def run_agent(*, execute, **_):
        await execute("message_accountant", {"body": "Please call me about the lease"})
        raise RuntimeError("connection dropped after the tool call")

    monkeypatch.setattr(assistant, "_grok", lambda: SimpleNamespace(grok_configured=lambda: True, run_agent=run_agent))
    before = len(store.find("messages", client_id=KERRYTOWN))
    res = ask(MAYA, "Tell Jordan to call me about the lease")
    assert len(store.find("messages", client_id=KERRYTOWN)) == before + 1     # sent exactly once
    assert "Sent to Jordan Reyes" in res["reply"] and "Please call me about the lease" in res["reply"]


def test_real_grok_module_without_a_key_is_simulated(monkeypatch):
    grok = pytest.importorskip("app.grok")
    monkeypatch.setattr(assistant, "_grok", REAL_GROK_LOADER)
    monkeypatch.setattr(grok, "grok_configured", lambda: False)
    res = ask(JORDAN, "Give me the portfolio overview")
    assert res["mode"] == "simulated" and "3 clients" in res["reply"]


def test_demo_clock_is_the_brief_date():
    assert str(settings.demo_today) == "2026-11-30" and str(settings.demo_period) == "2026-11"
