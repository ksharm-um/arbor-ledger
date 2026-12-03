# Arbor Ledger — architecture and bot templates

**The business.** Client Accounting Services (CAS) is the least regulated part of accounting: bookkeeping, payables,
receivables, payroll support and management reporting do not require a CPA licence, so almost none of the work itself
legally has to be done by a person. A person is needed at a few signature and accountability points, and wanted at a
few more for judgment and trust. Arbor Ledger is built around exactly that split: seven Grok bots do the work, an
experienced controller owns a portfolio of clients and decides the exceptions, and the client authorizes anything that
moves their money. The controller's attention is the firm's capacity limit, so the product is designed to spend as
little of it as possible — and to spend less each month, because every human decision becomes a tested rule.

It is not a CPA firm and does not offer assurance, audits or tax filing. The demo moves no real money.

## 1. Two interfaces, one control plane

```
 CLIENT PORTAL  (Next.js /client)                  EMPLOYEE PORTAL  (Next.js /employee)
 Home · To-do · Finances · Documents · Connect     Command Center · Clients · Workflows · AI Workforce
 see / ask / provide / approve                     Knowledge & Learning · Messages · Firm admin
        │  /api/client/*                                   │  /api/employee/*
        ▼                                                  ▼
 ┌──────────────────────── APPLICATION CONTROL PLANE (FastAPI) ────────────────────────┐
 │ identity & tenant scope · workflow / task / approval records · SSE live updates      │
 │ webhook dispatch ──► Grok Bot routine (native)  or  in-app routine runner (Grok API) │
 ├──────────────────────── GUARDRAILS + HUMAN APPROVAL GATEWAY ────────────────────────┤
 │ A automate · B employee review · C client authorize · D block / escalate             │
 ├──────────────────────── CONTROLLED BUSINESS FUNCTIONS ──────────────────────────────┤
 │ 29 tools (HTTP + MCP). Grok interprets and proposes; deterministic code executes.    │
 ├──────────────────────── SHARED DATA ────────────────────────────────────────────────┤
 │ Excel workbook (.xlsx, single writer) · document vault · audit trail                 │
 └──────────────────────────────────────────────────────────────────────────────────────┘
```

Each portal has its own front end and its own backend router; they never call each other. They share workflow state:
one workflow id powers both dashboards, the bot handoff feed and the audit trail. Updates are pushed over SSE, and a
client's stream only ever carries that client's events.

## 2. How Grok Bot runs a workflow

Every bot turn starts with a **webhook from the app**.

1. An app event (client uploads an invoice; employee starts a close; a human makes a decision) creates or updates the
   application-owned workflow record and fires the routine webhook:
   `POST <routine "POST to" URL>` with `Authorization: Bearer <routine key>` and
   `{event, routine, workflow_id, workflow_type, client_id, client_name, stage, bot, title, brief_url, tools_url, mcp_url, message, sent_at}`.
   A 200 means a run started, not that it finished.
2. Grok Bot reads the **brief** — `GET /api/bot/workflows/{id}/brief` →
   `{status: act|wait|done, stage, bot, goal, context, tools, next_stage, next_bot}`.
3. While the brief says `act`, Grok Bot acts as the bot the brief names and calls **tools** —
   `POST /api/bot/tools/{tool}` with `{workflow_id, bot, args}`, or the same tools over MCP at `/mcp` — and reads the
   brief again. The call that completes a stage moves the workflow on by itself and says so (`stage_complete`,
   `next_stage`, `next_bot`), so no handoff is needed between stages.
4. At a human gate the brief says `wait` and the run ends. When the person decides in a portal, the app fires the
   webhook again and the bots resume.

The routines belong to the Bot Arbor Chief of Staff, and every run executes on the user's Mac: it reaches the API at
`http://127.0.0.1:8000` with the token in `~/.arbor/env`, and does each stage as the role the brief names, following
that role's template. The six specialist Bots hold the role templates but run on their own computers, so they are
never handed a stage. A public tunnel is optional, for a Bot that must call from another machine. Separation of duties
does not depend on separate Bots: the gateway checks every call against the tools of the bot id it carries.

Three drivers implement this loop behind the same webhook, brief and tools:

| Driver | Who answers the webhook |
|---|---|
| **native** | A Grok Bot routine. Tool calls arrive over HTTP/MCP with the bot token. A lease is extended on every call. If Grok Bot makes no call before the lease runs out, a watchdog hands the step to the in-app runner. Once Grok Bot has made a call it owns the run: if it stops (an escalation, a refused step), the workflow waits for an employee, so a bot's stop is never overridden. |
| **api** | The in-app routine runner (`POST /api/routines/{routine}/webhook`). Each acting bot is a Grok agent — system prompt = its template from `bots/`, tools = the stage's scoped tools as Grok API custom functions (Responses API; Chat Completions fallback). |
| **sim** | The same runner with a deterministic stand-in for the model, so the demo works with no key. Also the per-step fallback if a Grok step fails. |

The workflow record shows which driver ran it; the portals never claim Grok did something the simulation did.

## 3. The two workflows

**Bill to Pay** — triggered by the client app (document upload).

| Step | Actor | What happens |
|---|---|---|
| Upload | client | File stored in the vault; webhook fired |
| Extract | Document Intelligence | Fields with source snippets and confidence; vendor match, duplicate check, embedded-instruction scan |
| Classify | Accounting | Balanced entry proposed under an approved rule or the vendor's history — never a new policy |
| Review | Controller → employee | Policy decides the class: A posts automatically; B opens a decision package (approve / correct / return / reject) |
| Authorize | Cash Operations → client | Payment prepared, bound to payee, amount, bank account, date; the client authorizes |
| Execute | backend | Verifies the authorization hash, posts Dr 2000 / Cr 1000, records a simulated settlement |
| Sync | Client Relations | Client told in plain English; both dashboards and the audit trail update |
| Learn | Learning → employee | The human decision becomes a scoped rule, tested against history, approved, published, reused |

Branches: bank details that are new or differ from the vendor file raise a class D block (a person verifies by phone
before anything continues); instructions hidden in a document are flagged, ignored and force review; a duplicate
invoice is stopped before it is booked.

**Month-end Close** — triggered by the employee app (Start close).

| Step | Actor | What happens |
|---|---|---|
| Kick-off | Chief of Staff | Plans the close: the stages, their owners and the human gates |
| Reconcile | Accounting | Bank feed vs ledger; rule-covered items posted (A); unknown items sent to the client, never guessed |
| Client input | client | Explains the unknown transaction in their To-do |
| Adjust | Accounting | Categorizes the explained item; proposes scheduled adjustments (depreciation, prepaid, accrued payroll) |
| Review | Controller | Deterministic close checks, variance analysis with causes, commentary; requests sign-off |
| Sign-off | employee | Reviews the package; approve or return |
| Publish | Controller, Client Relations | The Controller publishes: entries post, the period locks, the statement package is stored. Client Relations then sends the plain-English summary |
| Learn | Learning → employee | The client's explanation becomes a rule for next month |

After the last step of either workflow the Chief of Staff closes it out with a short summary (the internal `wrapup`
stage).

## 4. Bot templates

Seven templates in [`bots/`](../bots) — the same text is pasted into Grok Bot and loaded as the Grok API system
prompt, so what is submitted is what runs. Each has: mission, when it runs, inputs, a tool-by-tool procedure, rules it
never breaks, the handoff it produces, and what needs a human.

| # | Bot | Scoped tools |
|---|---|---|
| 01 | Chief of Staff — orchestrator | get_client_context, plan_workflow, complete_workflow, handoff, escalate, submit_result |
| 02 | Client Relations | get_client_context, compute_report, request_explanation, send_client_update, draft_message, book_meeting, handoff, escalate, submit_result |
| 03 | Document Intelligence | get_client_context, read_document, lookup_source, submit_extraction, handoff, escalate |
| 04 | Accounting | get_client_context, lookup_source, propose_journal_entry, reconcile_bank, categorize_transaction, request_explanation, propose_adjusting_entry, handoff, escalate, submit_result |
| 05 | Cash Operations | get_client_context, prepare_payment, request_client_authorization, execute_payment, handoff, escalate |
| 06 | Controller | get_client_context, lookup_source, reconcile_bank, review_proposal, run_close_checks, compute_report, request_close_signoff, publish_close_package, handoff, escalate |
| 07 | Learning & Optimization | get_client_context, propose_rule, evaluate_rule, request_learning_approval, publish_rule, handoff, escalate, submit_result |

These rows are the backend registry and each template's front matter. Every bot holds `escalate`: any bot can stop the
line at any stage, and only a person can clear it. `book_meeting` is used only by the client portal's assistant.

`bots/routine-ap-invoice.md` and `bots/routine-month-end-close.md` are the two webhook routine prompts;
`bots/README.md` is the setup guide.

Separation of duties is structural: the bot that prepares a payment cannot approve it, the Controller bot verifies but
cannot approve, and Accounting applies policy but does not make it. The gateway rejects any call to a tool outside the
calling bot's row, and an employee can reassign a step only to a bot that holds every tool the step needs.

## 5. Guardrails

Every tool call — from any driver — enters one gateway that checks, in order: tenant scope (a client id that is not
the workflow's is a class D violation), emergency pause, whose turn it is, which tools the stage allows, arguments,
then the handler's own policy checks.

| Class | Meaning | Examples in the build |
|---|---|---|
| **A** Automate | Validated routine work under approved rules | Rule-matched bill within the auto limit; rule-matched bank transaction |
| **B** Employee review | Unusual entries, policy choices, sign-off, learning deployment | Capitalization, new vendor, no rule, low confidence, embedded instructions, close sign-off, rule approval |
| **C** Client authorize | Money and commitments | Every payment; identifying an unknown transaction |
| **D** Block / escalate | Stop until a person acts | New or changed bank details, cross-client access, duplicate invoices, emergency pause, any bot's escalation |

The class is decided by deterministic policy from data; a bot can argue for a stricter class but never a looser one.
Approvals are bound to a hash of the exact action — change the payee, amount, account or entry set and the approval is
void. Document text is treated as data. Secrets live outside the workbook. Everything is logged with who did it and
who approved it; policies and thresholds are editable in Knowledge & Learning, except the ones that protect client
money, which cannot be switched off.

## 6. Continuous learning

Scoped, evaluated improvements — not model retraining.

1. **Capture** a human edit, approval or client explanation.
2. **Propose** one narrow, client-scoped rule (Learning bot).
3. **Evaluate** against regression cases (approved history must stay coded as it was) and held-out cases (the decision
   itself, amount boundaries, other vendors). Rules can only re-categorize; they cannot reach payments.
4. **Approve** — an employee signs off separately.
5. **Publish** a versioned rule the bots retrieve; it can be rolled back.
6. **Measure** acceptance, automation rate, review time.

## 7. Data

One Excel workbook is the source of truth, loaded at boot and written by a single writer thread. Sheets
cover identity, ledger and bank feed, payables and receivables, documents and close records, workflows, tasks, events,
approvals, communications, and knowledge (rules, feedback, policies). A derived `general_ledger` sheet has one row per
journal line. Every entry links to its source document or bank transaction, and every journal balances — the backend
refuses anything else. Bots never write to the workbook; they call tools.

## 8. What is real and what is simulated

Real: the ledger, reports, reconciliation, guardrails, approvals, learning loop, webhook dispatch, the bot HTTP and MCP
endpoints, Grok API function calling. Simulated: payments, bank and payroll connections, the bank feed, and — when no
key is configured — the model itself. The native Grok Bot path needs the Grok Bot app on the same Mac as the API and
the two routines; a public URL only for a Bot on another machine.

The native path was run live against real Grok Bot routines on Dec 2, 2026, with Arbor Chief of Staff doing every stage
on the Mac. The Espresso machine invoice ran from upload through the employee's correction, the client's
authorization, the simulated payment and a learned rule (11 of 11 tests passed) to completion, with no rejected tool
call, and the Month-end Close ran end to end. Every webhook was accepted within about a second; Grok Bot made its first
call 14 to 20 seconds later, and each stage took 5 to 20 seconds. The invoice with new bank details was blocked for an
employee, and the instruction hidden in it was flagged and ignored.
