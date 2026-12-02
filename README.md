# Arbor Ledger — an AI-native accounting firm

Client Accounting Services (bookkeeping, bill pay, month-end close) for small businesses, run by **seven Grok bots**
with people at the signature and judgment points. Two apps share one workflow state:

| | Who | What they do |
|---|---|---|
| **Client portal** `/client` | Business owner (Maya, Kerrytown Coffee Roasters) | See, ask, provide, approve |
| **Employee portal** `/employee` | Controller (Jordan) | Supervise, resolve, approve, teach |

Two workflows are run end to end by Grok Bot, each started by a webhook from one of the apps:

1. **Bill to Pay** — the *client* uploads an invoice → extract → classify → controller review → client authorizes →
   payment executes → both dashboards sync → a tested rule is learned and reused next time.
2. **Month-end Close** — the *employee* starts the close → bank reconciliation → client explains an unknown
   transaction → adjusting entries → close checks → controller signs off → package published to the client → rule learned.

All business data is fictional. No real money, payroll, tax filing or bank access — payments and connections are simulated.

New to the project? [`SETUP.md`](SETUP.md) is the step-by-step guide: install, run, connect Grok, run the demo, fix common problems.

## Run it

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js 20+.

```bash
./dev.sh                      # backend on :8000, portals on :3000
```

or in two terminals:

```bash
cd backend && uv sync && uv run uvicorn app.main:app --port 8000
cd frontend && npm install && npm run dev
```

Open <http://localhost:3000>. It works with **no keys at all** (the Simulation driver). The first boot writes the
fictional dataset to `backend/data/arbor_ledger.xlsx` — the Excel workbook is the single source of truth.

## Connect Grok

Everything can be set at runtime in **Employee portal → Firm admin → Integrations** (or in `backend/.env`,
see `backend/.env.example`).

| Driver | What drives the bots | Needs |
|---|---|---|
| `native` | **Grok Bot routines.** The app POSTs each routine's webhook; Grok Bot runs the workflow by calling the app's tools over HTTP or MCP. | Routine "POST to" URL + key, a public URL for the backend |
| `api` | **Grok API.** The same seven roles as Grok agents with custom function calling (Responses API), orchestrated in-app. | `XAI_API_KEY` |
| `sim` | Deterministic stand-in so every button works offline. | nothing |

`auto` (default) picks native → api → sim. All three go through the same tool registry and guardrail gateway, and
the portals label which one is running. If Grok Bot does not act within the timeout, the in-app runner takes over
so work never stalls.

**Grok API:** paste the key in Integrations → *Test Grok API*.

**Grok Bot routines (native):**

1. Expose the backend: `cloudflared tunnel --url http://localhost:8000` and paste the https URL as *Public base URL*.
2. Create the bots and the two webhook routines from the templates in [`bots/`](bots/README.md)
   (the same text the Grok API driver uses as system prompts).
3. Give the bots the tools: attach the MCP server (`<public url>/mcp`) or the tools URL, with the bot token shown in Integrations.
4. Paste each routine's **POST to** URL and **key** into Integrations → *Send test webhook*.

## Demo script (about 3 minutes)

Open the client portal and the employee portal side by side.

**Workflow 1 — Bill to Pay**
1. Client → *Documents* → send sample **S1** (espresso machine, $8,450).
2. Employee → *Workflows*: the Controller bot flagged it (expensed above the $2,500 capitalization threshold).
   Open the decision package → **Correct** → `1500 Equipment`.
3. Client → *To-do* → **Authorize payment**. The backend posts the entries and simulates the payment; both dashboards update.
4. Employee: the Learning bot proposes a scoped rule with its test results → **Approve and publish**.
5. Client → send sample **S4** (same vendor, $3,200): the rule is reused — it goes straight to the client's authorization.
6. Optional: sample **S3** has changed bank details and a hidden instruction for the AI. It is blocked (class D) until
   a person verifies by phone, and the injected instruction is flagged and ignored.

**Workflow 2 — Month-end Close**
1. Employee → *Command Center* → **Start month-end close** for Kerrytown Coffee Roasters.
2. The bots reconcile the bank feed, auto-categorize what approved rules cover, and ask the client about one unknown
   $1,840 payment. Client → *To-do* → pick an answer.
3. Employee → the sign-off package: reconciliation, checklist, variances, adjusting entries → **Sign off**.
4. Client → *Finances*: November is closed, with a plain-English summary. Employee approves the learned rule.

*Firm admin → Demo controls → Reset demo data* restores the dataset for another take.

## Docs

| File | What it covers |
|---|---|
| [`SETUP.md`](SETUP.md) | step-by-step setup, connecting Grok, the demo, troubleshooting |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | how it fits together (the submission write-up) |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | the interface rules: themes, colour, type, layout, components |
| [`docs/UI_AUDIT.md`](docs/UI_AUDIT.md) | the audit of every button, the layout, the design and the colouring |
| `/design` in the running app | live reference of both themes and every shared component |

## Layout

```
backend/app/
  main.py            FastAPI app: /api/client, /api/employee, /api/bot, /mcp, /api/routines
  store.py           Excel (.xlsx) workbook, single writer
  accounting.py      deterministic ledger: entries, P&L, balance sheet, cash flow, reconciliation
  engine.py          workflow / task / approval records (the state machine)
  tools.py, tool_handlers.py   controlled business functions + the guardrail gateway
  guardrails.py      policy classes A automate / B employee / C client / D block
  decisions.py       human approval gateway (approve, correct, reject, return)
  runner.py          webhook dispatch, native lease + watchdog, in-app routine runner
  drivers.py         Grok API driver and simulated driver
  grok.py            Grok API client (Responses API function calling, Chat Completions fallback)
  learning.py        capture → propose → evaluate → approve → publish → measure
  assistant.py       "Ask Grok" in both portals
bots/                the seven bot templates + two routine prompts
frontend/src/        Next.js: app/ (landing, client and employee portals, /design reference), components/
                     (ui kit, fx and domain building blocks, shell, vendor: React Bits, Magic UI, 21st.dev, Uiverse),
                     lib/ (typed API client, format, themes)
docs/ARCHITECTURE.md the write-up
```

Tests: `cd backend && uv run pytest -q`. A full run of both workflows against a live server:
`cd backend && uv run python scripts/e2e_demo.py`.
