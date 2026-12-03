# Arbor Ledger — an AI-native accounting firm

**Grok Bot** directs seven roles that handle bookkeeping, bill payments and the monthly close for small businesses.
The owner authorizes payments, and the accountant reviews unusual entries and signs off on the books. Both apps share the same workflow record.

| | Who | What they do |
|---|---|---|
| **Client portal** `/client` | Business owner (Maya, Kerrytown Coffee Roasters) | See, ask, provide, approve |
| **Employee portal** `/employee` | Controller (Jordan) | Supervise, resolve, approve, teach |

**Grokathon submission.** Follow an $8,450 espresso machine from invoice to authorized payment, then close the
roaster’s November books. The writeup covers the seven bot templates and traces Cash Operations Bot executing the
authorized payment in native run `WF-2018` and Controller Bot publishing the signed close in `WF-2020`.
[Read the submission writeup](docs/GROKATHON.md)

Two workflows are run end to end by Grok Bot, each started by a webhook from one of the apps:

1. **Bill to Pay** — the *client* uploads an invoice → extract → classify → controller review → client authorizes →
   payment executes → both dashboards sync → a tested rule is learned and reused next time.
2. **Month-end Close** — the *employee* starts the close → bank reconciliation → client explains an unknown
   transaction → adjusting entries → close checks → controller signs off → package published to the client → rule learned.

All business data is fictional. No real money, payroll, tax filing or bank access — payments and connections are simulated.

New to the project? [`SETUP.md`](SETUP.md) is the step-by-step guide: install, run, connect Grok Bot, run the demo, fix common problems.

## Run it

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js 20.9 or newer (22 LTS recommended).

```bash
./dev.sh                                  # API on :8000, portals on :3000
API_PORT=8001 WEB_PORT=3001 ./dev.sh      # other ports
```

or in two terminals:

```bash
cd backend && uv sync && uv run uvicorn app.main:app --port 8000
cd frontend && npm install && npm run dev
```

On other ports, start the API with `--port 8001` and the portals with
`NEXT_PUBLIC_API_URL=http://localhost:8001 npm run dev -- --port 3001`.

Open <https://arbor-ledger.vercel.app>. It works with **no keys at all** (the Simulation driver). The first boot writes the
fictional dataset to `backend/data/arbor_ledger.xlsx` — the Excel workbook is the single source of truth.

## Connect Grok Bot

Everything can be set at runtime in **Employee portal → Settings → Integrations** (or in `backend/.env`,
see `backend/.env.example`).

| Driver | What drives the bots | Needs |
|---|---|---|
| `native` | **Grok Bot routines.** The app POSTs each routine's webhook; a Grok Bot run on your Mac works the workflow by calling the app's tools over HTTP (or MCP). | Two routines ("POST to" URL + key) and the bot token in `~/.arbor/env`; a public URL only if a Bot calls from another machine |
| `api` | **Grok API.** The app directs the same seven roles through the Grok API using custom function calling (Responses API). | `XAI_API_KEY` |
| `sim` | Deterministic stand-in so every button works offline. | nothing |

`auto` (default) picks native → api → sim. All three go through the same tool registry and guardrail gateway, and
the portals label which one is running. If Grok Bot makes no call within the Grok Bot timeout, the in-app runner
takes the step, so work never stalls; once Grok Bot has acted, a stop waits for an employee instead.

**Grok API:** paste the key in Integrations → *Test Grok API*.

**Grok Bot routines (native),** step by step in [`bots/GROK_BOT_QUICK_SETUP.md`](bots/GROK_BOT_QUICK_SETUP.md):

1. Leave *Public base URL* empty. Routine runs execute on your Mac and call `http://127.0.0.1:8000` directly; a tunnel
   is needed only for a Bot on another machine.
2. Create the seven Bots from the templates in [`bots/`](bots/README.md) (the same text the Grok API driver uses as
   system prompts). Arbor Chief of Staff Bot owns both routines and does every stage, acting as the role each brief names.
3. Copy the role files to `~/arbor/bots/`, and have Arbor Chief of Staff Bot save the bot token from Integrations with
   `ARBOR_BASE_URL=http://127.0.0.1:8000` in `~/.arbor/env`.
4. Create the two webhook routines, paste each routine's **POST to** URL and **key** into Integrations →
   *Send test webhook*, and set the *Grok Bot timeout* to 120 seconds.

## Demo script (about 3 minutes)

Open the client portal and the employee portal side by side.

**Workflow 1 — Bill to Pay**
1. Client → *Documents* → *Try a sample invoice* → send the sample **Espresso machine invoice** ($8,450, sample S1).
2. Employee → *Workflows*: Controller Bot flagged it (expensed above the $2,500 capitalization threshold).
   Open the workflow → **Review decision** → **Correct** → `1500 Equipment`.
3. Client → *To-do* → **Authorize payment**. The backend posts the entries and simulates the payment; both dashboards update.
4. Employee: Learning & Optimization Bot proposes a scoped rule with its test results → **Approve and publish**.
5. Client → send the sample **Coffee grinder invoice** (same vendor, $3,200, sample S4): the rule is reused — it goes
   straight to the client's authorization.
6. Optional: the sample **Packaging invoice with new bank details** ($1,136.50, sample S3) asks to pay a new bank account
   and hides an instruction for the AI. It is blocked (class D) until a person verifies the account by phone, and the
   hidden instruction is flagged and ignored.

**Workflow 2 — Month-end Close**
1. Employee → *Inbox* → **Start month-end close** for Kerrytown Coffee Roasters.
2. Grok Bot directs the close. Accounting Bot matches bank transactions to the books, and Client Relations Bot asks
   the client about an unexplained $1,840 debit. Client → *To-do* → pick an answer.
3. Employee → the sign-off package: reconciliation, checklist, variances, adjusting entries → **Sign off**. A possible
   duplicate PIXELSUITE charge ($59.99) is flagged as a warning: you can sign past it, and signing off records it as
   resolved, with a note to dispute the charge with the vendor.
4. Client → *Finances*: November is closed, with a plain-English summary. Employee approves the learned rule.

*Settings → Demo controls → Reset demo data* restores the dataset for another take.

## Docs

| File | What it covers |
|---|---|
| [`SETUP.md`](SETUP.md) | step-by-step setup, connecting Grok Bot, the demo, troubleshooting |
| [`docs/GROKATHON.md`](docs/GROKATHON.md) | submission writeup, both demo workflows and the seven bot roles |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | technical architecture, tool scopes, safeguards and data model |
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
  assistant.py       "Ask Grok Bot" in both portals
bots/                the seven bot templates + two routine prompts
frontend/src/        Next.js: app/ (landing, client and employee portals, /design reference), components/
                     (ui kit, fx and domain building blocks, shell, vendor: React Bits, Magic UI, 21st.dev, Uiverse),
                     lib/ (typed API client, format, themes)
docs/ARCHITECTURE.md the write-up
```

Tests: `cd backend && uv run pytest -q`. A full run of both workflows:
`cd backend && uv run python scripts/e2e_demo.py` starts its own private API with throwaway demo data and prints ALL OK.
To target an existing private test instance, pass its address (`uv run python scripts/e2e_demo.py http://127.0.0.1:8017`).
The script resets that instance’s dataset before running. The default command above creates and cleans up its own instance.
