# Setup guide for Armaan

This gets Arbor Ledger running on your machine, connects it to Grok, and walks you through the demo.
Running it with no keys takes about five minutes. Connecting Grok Bot takes about fifteen more.

## 1. What you need

| Tool | Version | Install |
|---|---|---|
| git | any recent | already on macOS / Linux |
| [uv](https://docs.astral.sh/uv/) | any recent | `curl -LsSf https://astral.sh/uv/install.sh \| sh` or `brew install uv` |
| Node.js | 20 or newer | `brew install node` or <https://nodejs.org> |

You do not need to install Python: `uv` downloads the right one (3.11 or newer) the first time it runs.

On Windows, use WSL 2 (Ubuntu) and follow the same steps inside it; `dev.sh` is a bash script.

Optional, only for the Grok steps in section 5:

- an xAI API key
- a Grok Bot account
- `cloudflared` (`brew install cloudflared`) or `ngrok`, to give Grok Bot a public address for your laptop

## 2. Get the code

Clone the repository you were given the link to, or unzip the copy you were sent, then open a terminal in that folder.

Keep the folder **outside** iCloud Drive, Dropbox and OneDrive. The app rewrites an Excel workbook many times a minute,
and file-sync tools respond by creating conflict copies.

## 3. Start it

```bash
./dev.sh
```

The first run installs the backend and frontend dependencies, so give it a minute or two. When it is ready it prints:

```
  Client portal    http://localhost:3000/client
  Employee portal  http://localhost:3000/employee
  API docs         http://localhost:8000/docs
```

Leave that terminal open. Press `Ctrl+C` in it to stop both servers.

If you prefer two terminals:

```bash
# terminal 1: the API (FastAPI) on port 8000
cd backend && uv sync && uv run uvicorn app.main:app --port 8000

# terminal 2: the two portals (Next.js) on port 3000
cd frontend && npm install && npm run dev
```

The first boot creates the fictional data set in `backend/data/` (an Excel workbook, the document vault and the
settings file). That folder is not in git.

## 4. Check that it works

1. Open <http://localhost:3000>. You should see the landing page with two ways in.
2. Click **Enter as Maya** (the client: owner of Kerrytown Coffee Roasters). Open it in one window.
3. Open <http://localhost:3000/employee> in a second window (the employee: Jordan, the controller).
   The two portals keep separate sign-ins, so they can sit side by side.
4. In the client portal go to **Documents** and send the sample **Green coffee invoice**.
   Within a few seconds a payment appears under **To-do**. Authorize it and watch both windows update.

With no keys configured the portals say **AI mode: Simulation (no API key)**. That is expected: every button works, and a scripted stand-in
plays the bots. Section 5 replaces it with Grok.

To run the automated checks:

```bash
cd backend && uv run pytest -q                    # 92 tests
cd backend && uv run python scripts/e2e_demo.py   # plays both workflows against the running API, then prints ALL OK
```

The second command changes the demo data. Put it back with **Employee portal → Firm admin → Demo controls → Reset demo
data**.

## 5. Connect Grok

Everything here is set in **Employee portal → Firm admin → Integrations**. It takes effect immediately, with no
restart. (The same values can go in `backend/.env`; copy `backend/.env.example` to start.)

There are three ways the bots can be driven. The app picks the best one that is configured, and labels which is running:

| Mode | What drives the bots | What you need |
|---|---|---|
| Grok Bot routines | Grok Bot routines, started by a webhook from the app, calling the app's tools | a Grok Bot account, two routines, a public address |
| Grok API | the same seven roles run as Grok agents with function calling, orchestrated inside the app | an xAI API key |
| Simulation | a scripted stand-in, no model | nothing |

### 5a. Grok API (two minutes)

1. Firm admin → Integrations → paste the xAI API key and save it.
2. Press **Test Grok API**. The result appears next to the button.
3. The AI mode shown in the portals changes from "Simulation (no API key)" to "Grok API". Send another sample invoice to see it run.

### 5b. Grok Bot (about fifteen minutes)

Grok Bot runs in the cloud, so it needs a public address for the API on your laptop.

1. Open a tunnel to port 8000 and copy the `https://…` address it prints:

   ```bash
   cloudflared tunnel --url http://localhost:8000
   ```

2. Firm admin → Integrations → paste that address as **Public base URL** and save it.
   The same page shows the **bot token**, the **tools URL** and the **MCP URL**. You will paste these into Grok Bot.
3. In Grok Bot, create the bots and the two webhook routines. [`bots/GROK_BOT_QUICK_SETUP.md`](bots/GROK_BOT_QUICK_SETUP.md)
   does it with one message to your primary Bot; [`bots/README.md`](bots/README.md) has the full reference.
4. Each routine shows a **POST to** address and a **key** in its Webhook section. Paste them into Integrations, one pair
   for *Bill to Pay* and one for *Month-end Close*, and save them.
5. Press **Send test webhook** for each. A success means Grok Bot accepted the run.

If Grok Bot does not act within 45 seconds, the app carries on with the Grok API (or the simulation), so a demo never
stalls. The workflow page shows which one ran each step.

The tunnel address changes every time you restart `cloudflared`. Update **Public base URL** when it does.

## 6. Run the demo

Open the client portal and the employee portal side by side.

**Bill to Pay** (started from the client app)

1. Client → Documents → send the sample **Espresso machine invoice** ($8,450).
2. Employee → Workflows → open it. The Controller bot stopped it for review: an $8,450 machine was booked as an expense,
   above the $2,500 capitalization threshold. Choose **Correct** and pick **1500 Equipment**.
3. Client → To-do → **Authorize** the payment. Both windows update: the bill is paid and booked.
4. Employee: the Learning bot proposes a rule from that correction, with its test results. **Approve and publish**.
5. Client → send the sample **Coffee grinder invoice** (same vendor, $3,200). The rule is reused: it skips the review and
   goes straight to authorization.
6. Optional: the sample **Packaging invoice with new bank details** is blocked until someone verifies the bank account,
   and the instruction hidden inside the document is flagged and ignored.

**Month-end Close** (started from the employee app)

1. Employee → Command Center → **Start month-end close** → Kerrytown Coffee Roasters.
2. The bots reconcile the bank feed and ask the client about one payment they cannot identify.
   Client → To-do → answer it.
3. Employee → open the sign-off package (reconciliation, checklist, variances, adjusting entries) → **Sign off and
   close November 2026**.
4. Client → Finances: November is closed, with a plain-English summary.

Start again from clean data any time: **Firm admin → Demo controls → Reset demo data**.

## 7. Where things are

| Path | What it is |
|---|---|
| `backend/app/` | the API: workflows, guardrails, the ledger, the tools the bots call, the Grok clients |
| `backend/data/` | created at first boot: the Excel workbook, uploaded documents, saved settings and keys (not in git) |
| `backend/.env.example` | every setting, with comments |
| `frontend/src/app/` | the pages: `/` landing, `/client/*`, `/employee/*`, `/design` (component reference) |
| `frontend/src/components/` | interface components; `vendor/` holds the React Bits, Magic UI, 21st.dev-listed and Uiverse pieces |
| `bots/` | the seven bot templates, the two routine prompts and the Grok Bot setup steps |
| `docs/ARCHITECTURE.md` | how it fits together (the submission write-up) |
| `docs/DESIGN_SYSTEM.md` | the interface rules, colours and components |
| `docs/UI_AUDIT.md` | the audit of every button, layout, design and colour |

## 8. If something goes wrong

**The portal says it cannot reach the server.** The API is not running or is on another port. Check the terminal for an
error, then confirm <http://localhost:8000/docs> opens.

**"Address already in use".** Something else holds the port. Free it and start again:

```bash
lsof -ti tcp:8000 | xargs kill      # the API
lsof -ti tcp:3000 | xargs kill      # the portals
```

To use a different API port: `PORT=8001 ./dev.sh`.

**`uv: command not found` or `npm: command not found`.** Install it (section 1), open a new terminal, try again.

**The page loads with a plain system font.** The typeface is downloaded once, the first time the frontend starts. Start
it once while online.

**The data looks wrong or half-finished.** Reset it: Firm admin → Demo controls → Reset demo data. To wipe everything,
including saved keys, stop the servers and delete `backend/data/`; it is rebuilt on the next start.

**Files named `arbor_ledger 2.xlsx` appear.** The folder is inside a file-sync service. Move the project out of it.

**It still says "Simulation" after adding a key.** Press **Test Grok API** on the Integrations page and read the message.
A wrong key or model name is reported there.

**Grok Bot never picks the work up.** Check, in order: the tunnel is still running and its address matches **Public base
URL**; the routine's POST-to address and key are pasted for the right workflow; the bot token in Grok Bot matches the
one on the Integrations page. Then press **Send test webhook**.

## 9. Before you hand it in

```bash
cd backend && uv run pytest -q
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

All four should finish without errors.
