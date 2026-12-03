# Grok Bot quick setup

The fastest way to put Arbor Ledger's seven bots into Grok Bot. Grok Bot creates Bots only inside its app (desktop,
iPhone or Android). You can create them there by hand, or ask your primary Bot to: one message creates all seven. The
role files, the token, the two routines and the pasting take five more short steps. The full reference is in
[`README.md`](README.md).

How it runs: both routines belong to **Arbor Chief of Staff**, and every run executes on your Mac. A run reaches Arbor
Ledger at `http://127.0.0.1:8000` with the token in `~/.arbor/env`, and does every stage itself, acting as the role the
brief names and following that role's file. The other six Bots hold the role instructions, but they run on their own
computers and cannot reach your Mac, so they are never handed a stage. No tunnel is needed.

## 1. Create the seven Bots (about 2 minutes)

1. Open the Grok Bot app and go to the chat with your primary Bot (the sidebar marks it Main Bot).
2. Drag these seven files from this folder into the message box: `01-chief-of-staff.md`, `02-client-relations.md`,
   `03-document-intelligence.md`, `04-accounting.md`, `05-cash-operations.md`, `06-controller.md`, `07-learning.md`.
3. Paste this message and send it:

```text
Set up a team of seven Bots for my project Arbor Ledger, a demo AI accounting firm (all data is fictional and no real money moves). Create one new Bot per attached file, one job each, named exactly:

1. Arbor Chief of Staff: 01-chief-of-staff.md (bot id chief_of_staff)
2. Arbor Client Relations: 02-client-relations.md (bot id client_relations)
3. Arbor Document Intelligence: 03-document-intelligence.md (bot id document_intelligence)
4. Arbor Accounting: 04-accounting.md (bot id accounting)
5. Arbor Cash Operations: 05-cash-operations.md (bot id cash_operations)
6. Arbor Controller: 06-controller.md (bot id controller)
7. Arbor Learning & Optimization: 07-learning.md (bot id learning)

Send each of the six specialist Bots its own file and this first message, filled in with its own name, and have it remember it as a lasting rule:
"You are the <Bot name> bot of Arbor Ledger, an accounting firm. The attached file is your standing instruction for every Arbor Ledger workflow: follow its Procedure in order, never break its 'Rules you never break', and call only the tools in its front matter. Reply with your bot id and your tool list."

Send Arbor Chief of Staff all seven files and have it remember this lasting rule instead: "For Arbor Ledger you run every stage yourself on my Mac, acting as the role the brief names, and the other six Arbor Bots are the role owners whose instruction files you follow. For each stage, open that role's file in ~/arbor/bots/ on my Mac, follow its Procedure and rules, call only tools that are in both its front matter and the brief's tool list, and send every call with the brief's bot id."

Do not create any routines yet, do not ask me for any keys yet, and do not contact any outside service. When you are done, list the seven Bots with each one's bot id and tool list.
```

Your primary Bot creates the seven Bots, gives each its instructions and reports back with their ids and tools. If it
asks before creating several Bots, say yes. The names start with "Arbor" so they do not collide with a Bot you already
have.

## 2. Put the role files on your Mac

Routine runs read the role files from `~/arbor/bots/`. In a terminal, in the repository folder:

```bash
mkdir -p ~/arbor/bots && cp bots/0*.md ~/arbor/bots/
```

## 3. Give Arbor Chief of Staff the token, safely

Start Arbor Ledger (`./dev.sh`) and open **Firm admin → Integrations**. Leave **Public base URL** empty: the **Brief
URL** then starts with `http://127.0.0.1:8000`. Copy the **bot token** (it starts with `arb_`).

Never paste the token into a chat. Grok Bot's secure secret card keeps it hidden. Send this to **Arbor Chief of Staff**:

```text
For Arbor Ledger, send me a secure secret card for ARBOR_BOT_TOKEN. Once I have filled it in, save it on my Mac in ~/.arbor/env (permissions 600) together with this line:
ARBOR_BASE_URL=http://127.0.0.1:8000
Send the token only in the header "Authorization: Bearer <ARBOR_BOT_TOKEN>" and only to URLs that start with ARBOR_BASE_URL. Never print it in chat, logs or tool arguments. Confirm with "saved".
```

Fill the token into the card when it appears. Write `127.0.0.1`, not `localhost`: `ARBOR_BASE_URL` must match the
Brief URL's base character for character, port included. The other six Bots need no token. To check the connection,
send Arbor Chief of Staff the connectivity check in [`README.md`](README.md), step 3.

## 4. Create the two routines

Send **Arbor Chief of Staff** the prompt inside [`routine-ap-invoice.md`](routine-ap-invoice.md). When it confirms, send
the prompt inside [`routine-month-end-close.md`](routine-month-end-close.md). If Grok Bot asks you to approve the
commands a routine runs on your Mac, approve them.

## 5. Connect the routines to Arbor Ledger

Open each routine in Grok Bot. Its **Webhook** section shows **POST to** and **key**. In Arbor Ledger, **Firm admin →
Integrations → Grok Bot routines**, paste them into the matching routine (Bill to Pay, Month-end Close), save, and press
**Send test webhook**. The AI mode then reads "Grok Bot routines".

On the same page, set **Grok Bot timeout** to 120 seconds.

## 6. Try it

Client portal → Documents → send the sample **Green coffee invoice**. Watch the run in the Arbor Chief of Staff chat and
the workflow in the employee portal, then authorize the payment in the client's To-do: a second webhook fires and the
next run finishes the workflow.

A run takes 15 to 20 seconds to make its first call. If none arrives within the Grok Bot timeout, the app hands the step
to the Grok API or the Simulation, so a demo never stalls. Once Grok Bot has made a call, the app never takes over: if
the run stops without finishing the step, the workflow waits for an employee, who can retry it or cancel it.

A Bot on another machine needs a tunnel and a Public base URL: see "Optional: a Bot on another machine" in
[`README.md`](README.md).
