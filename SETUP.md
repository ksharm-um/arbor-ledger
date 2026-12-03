# Setup guide for Armaan

This gets Arbor Ledger running on your machine, connects it to Grok, and walks you through the demo.
Running it with no keys takes about five minutes. Connecting Grok Bot takes about fifteen more.

### Vercel deployment

Deploy from the repository root. `vercel.json` routes both portals and the FastAPI service through one domain. Link a private Vercel Blob store to the project so the backend receives `BLOB_READ_WRITE_TOKEN`.

Each browser starts with its own sample books in Simulation. Switch on Grok Bot routines in the employee sidebar or the client's account menu. The change applies to both portals in that browser. Use the same team invite on different computers to share one workbook. Simulation runs the accounting steps on Vercel. Routines on sends invoice uploads and close requests to their respective Grok Bot webhooks. Each callback carries the workspace in its path so Grok Bot updates the correct books. A step already in progress finishes with its current driver. The next webhook uses the selected mode, including when a person approves a step.

Set the production webhook pairs `GROKBOT_WEBHOOK_URL_AP` / `GROKBOT_WEBHOOK_KEY_AP` and `GROKBOT_WEBHOOK_URL_CLOSE` / `GROKBOT_WEBHOOK_KEY_CLOSE`. Set `PUBLIC_BASE_URL` to the production origin, `ARBOR_ROUTINES_WORKSPACE` to a random 32-character lowercase hex workspace ID and `ARBOR_NATIVE_CALLBACK_TOKEN` to a separate secret. The invite path is `/api/demo/join/<workspace>?portal=client` or `?portal=employee`. On the Mac, `source ~/.arbor/env vercel` selects this origin and callback token. Keep Grok Bot running during live demos. Run `vercel deploy --prod` from the linked checkout to publish changes.

## 1. What you need

| Tool | Version | Install |
|---|---|---|
| git | any recent | already on macOS / Linux |
| [uv](https://docs.astral.sh/uv/) | any recent | `curl -LsSf https://astral.sh/uv/install.sh \| sh` or `brew install uv` |
| Node.js | 20.9 or newer (22 LTS recommended) | `brew install node` or <https://nodejs.org> |

You do not need to install Python: `uv` downloads the right one (3.11 or newer) the first time it runs.

On Windows, use WSL 2 (Ubuntu) and follow the same steps inside it; `dev.sh` is a bash script.

Optional, only for the Grok steps in section 5:

- an xAI API key
- the Grok Bot app on this Mac, signed in
- `cloudflared` (`brew install cloudflared`) or `ngrok`, only if a Grok Bot must call the app from another machine

## 2. Get the code

The repository is private. Ask its owner (ksharm-um on GitHub) to add you as a collaborator first, then clone it with
the GitHub CLI (signed in with `gh auth login`) or with git:

```bash
gh repo clone ksharm-um/arbor-ledger && cd arbor-ledger
# or
git clone https://github.com/ksharm-um/arbor-ledger.git && cd arbor-ledger
```

If you were sent a zip instead, unzip it and open a terminal in that folder.

Keep the folder **outside** iCloud Drive, Dropbox and OneDrive. The app rewrites an Excel workbook many times a minute,
and file-sync tools respond by creating conflict copies.

## 3. Start it

```bash
./dev.sh
```

The first run installs the backend and frontend dependencies, so give it a minute or two. When both servers answer it
prints:

```
  Client portal    http://localhost:3000/client
  Employee portal  http://localhost:3000/employee
  API docs         http://localhost:8000/docs
```

Leave that terminal open. Press `Ctrl+C` in it to stop both servers.

The API uses port 8000 and the portals port 3000. To use other ports, set both (`PORT=8001` alone also moves the API):

```bash
API_PORT=8001 WEB_PORT=3001 ./dev.sh
```

If a port is taken, `dev.sh` says so and stops, instead of starting half the app.

If you prefer two terminals:

```bash
# terminal 1: the API (FastAPI) on port 8000
cd backend && uv sync && uv run uvicorn app.main:app --port 8000

# terminal 2: the two portals (Next.js) on port 3000
cd frontend && npm install && npm run dev
```

On other ports, give the API its port and tell the portals where the API is:

```bash
cd backend && uv run uvicorn app.main:app --port 8001
cd frontend && NEXT_PUBLIC_API_URL=http://localhost:8001 npm run dev -- --port 3001
```

The backend gives the bots, and its own routine runner, the address of the port it listens on, so `--port` is all it
needs.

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
cd backend && uv run pytest -q                    # every test passes; tests use a temporary data folder
cd backend && uv run python scripts/e2e_demo.py   # plays both workflows end to end, then prints ALL OK
```

With no address, `e2e_demo.py` starts its own private API on a free port, with fresh demo data in a temporary folder,
and removes it afterwards. Your running demo and `backend/data/` are not touched, so it works in any order with the
steps above. It takes under a minute.

To play the workflows against the API you are running instead, give its address:

```bash
cd backend && uv run python scripts/e2e_demo.py http://127.0.0.1:8000
```

Given an address, the script first resets that server's demo data, the same as **Employee portal → Settings → Demo
controls → Reset demo data**, so it always starts from the same state (`--no-reset` skips that). The data the run
leaves behind stays on that server; reset it again before you demo.

## 5. Connect Grok

Everything here is set in **Employee portal → Settings → Integrations**. It takes effect immediately, with no
restart. (The same values can go in `backend/.env`; copy `backend/.env.example` to start.)

There are three ways the bots can be driven. The app picks the best one that is configured, and labels which is running:

| Mode | What drives the bots | What you need |
|---|---|---|
| Grok Bot routines | Grok Bot routines, started by a webhook from the app, calling the app's tools | the Grok Bot app on this Mac and two routines; a public address only for a Bot on another machine |
| Grok API | the same seven roles run as Grok agents with function calling, orchestrated inside the app | an xAI API key |
| Simulation | a scripted stand-in, no model | nothing |

### 5a. Grok API (two minutes)

1. Settings → Integrations → paste the xAI API key and save it.
2. Press **Test Grok API**. The result appears next to the button.
3. The AI mode shown in the portals changes from "Simulation (no API key)" to "Grok API". Send another sample invoice to see it run.

### 5b. Grok Bot (about fifteen minutes)

Both routines belong to the Bot **Arbor Chief of Staff**, and every run executes on this Mac. A run calls the API at
`http://127.0.0.1:8000` with the token saved in `~/.arbor/env`, and does every stage itself, acting as the role the
brief names and following that role's file in `~/arbor/bots/`. The six specialist Bots hold the role instructions, but
they run on their own computers and cannot reach this Mac. No tunnel is needed.

1. Settings → Integrations: leave **Public base URL** empty. The **Brief URL** and **Tools URL** then start with
   `http://127.0.0.1:8000`, and the page shows the **bot token**.
2. Create the Bots in Grok Bot, by hand or with one message to your primary Bot:
   [`bots/GROK_BOT_QUICK_SETUP.md`](bots/GROK_BOT_QUICK_SETUP.md) has the message, and
   [`bots/README.md`](bots/README.md) the full reference.
3. Copy the role files to the folder the routines read:

   ```bash
   mkdir -p ~/arbor/bots && cp bots/0*.md ~/arbor/bots/
   ```

4. Have Arbor Chief of Staff save the bot token in `~/.arbor/env` with `ARBOR_BASE_URL=http://127.0.0.1:8000`, using
   Grok Bot's secure secret card (the message is in the [quick setup](bots/GROK_BOT_QUICK_SETUP.md), step 3). Write
   `127.0.0.1`, not `localhost`: `ARBOR_BASE_URL` must match the start of the Brief URL character for character, port
   included.
5. Send Arbor Chief of Staff the two routine prompts, [`bots/routine-ap-invoice.md`](bots/routine-ap-invoice.md) and
   [`bots/routine-month-end-close.md`](bots/routine-month-end-close.md).
6. Each routine shows a **POST to** address and a **key** in its Webhook section. Paste them into Integrations → Grok Bot
   routines, one pair for *Bill to Pay* and one for *Month-end Close*, and save them.
7. Press **Send test webhook** for each. A success means Grok Bot accepted the run.
8. On the same page set **Grok Bot timeout** to 120 seconds (the default is 45).

A run takes 15 to 20 seconds to make its first call. If none arrives within the Grok Bot timeout, the app hands the step
to the Grok API (or the Simulation), so a demo never stalls. Once Grok Bot has made a call, the app never takes over: if
the run stops without finishing the step, the workflow waits for an employee, who can retry it or cancel it. The
workflow page shows which one ran each step.

Only a Bot that calls from another machine needs a public address: open a tunnel to the API port
(`cloudflared tunnel --url http://127.0.0.1:8000`), paste its `https://…` address as **Public base URL**, and use the
same address as that Bot's `ARBOR_BASE_URL`. A quick tunnel's address changes every time `cloudflared` restarts; update
both when it does.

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
6. Optional: the sample **Packaging invoice with new bank details** ($1,136.50) is blocked until an employee verifies
   the new account by phone and enters its last four digits, and the instruction hidden inside the document is flagged
   and ignored.

**Month-end Close** (started from the employee app)

1. Employee → Inbox → **Start month-end close** → Kerrytown Coffee Roasters.
2. The bots reconcile the bank feed and ask the client about one payment they cannot identify.
   Client → To-do → answer it.
3. Employee → open the sign-off package (reconciliation, checklist, variances, adjusting entries) → **Sign off and
   close November 2026**. A possible duplicate PIXELSUITE charge ($59.99) is flagged as a warning: you can sign past it,
   and signing off records it as resolved, with a note to dispute the charge with the vendor.
4. Client → Finances: November is closed, with a plain-English summary.

Start again from clean data any time: **Settings → Demo controls → Reset demo data**.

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
error, then confirm <http://localhost:8000/docs> opens (or the API port you chose).

**"Port 8000 is already in use" or "Address already in use".** Something else holds the port. Free it and start again:

```bash
lsof -ti tcp:8000 | xargs kill      # the API
lsof -ti tcp:3000 | xargs kill      # the portals
```

Or leave it running and use other ports for this copy:

```bash
API_PORT=8001 WEB_PORT=3001 ./dev.sh
```

The two-terminal equivalent is in section 3.

**`uv: command not found` or `npm: command not found`.** Install it (section 1), open a new terminal, try again.

**The page loads with a plain system font.** The typeface is downloaded once, the first time the frontend starts. Start
it once while online.

**The data looks wrong or half-finished.** Reset it: Settings → Demo controls → Reset demo data. To wipe everything,
including saved keys, stop the servers and delete `backend/data/`; it is rebuilt on the next start.

**Files named `arbor_ledger 2.xlsx` appear.** The folder is inside a file-sync service. Move the project out of it.

**It still says "Simulation" after adding a key.** Press **Test Grok API** on the Integrations page and read the message.
A wrong key or model name is reported there.

**Grok Bot never picks the work up.** Check, in order:

1. `ARBOR_BASE_URL` in `~/.arbor/env` is exactly the start of the Brief URL on the Integrations page
   (`http://127.0.0.1:8000`, or the API port you chose). A run that sees anything else posts "refused: unexpected host".
2. The routine's POST to address and key are pasted for the right workflow.
3. The token in `~/.arbor/env` matches the bot token on the Integrations page. A run that is refused posts "auth failed".
4. The connectivity check in [`bots/README.md`](bots/README.md), step 3, passes.
5. Only if you use a tunnel: it is still running, and its address matches **Public base URL** and `ARBOR_BASE_URL`.

Then press **Send test webhook**, and read the run's summary line in the Arbor Chief of Staff chat.

**The token.** The bot token is generated once and kept in `backend/data/runtime_settings.json`, so restarts and Reset
demo data keep it. It changes only if you delete `backend/data/`; set `BOT_API_TOKEN` in `backend/.env` if you want to
keep the same token after that.

## 9. Before you hand it in

```bash
cd backend && uv run pytest -q
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

All four should finish without errors.
