# Arbor Ledger

**AIET x SpaceXSI Grokathon · Automate a Business**

Arbor Ledger is a bookkeeping service for small businesses. At Kerrytown Coffee Roasters, owner Maya Okafor knows what she bought and whether to pay. Her controller, Jordan Reyes, decides how to book an unusual purchase and when to sign the books. Grok Bot directs the work between those decisions. A correction can become an approved rule for that client, so Jordan spends less time reviewing the same kind of bill.

## Two workflows to try

Open the client and employee portals side by side. Both show the same work from different perspectives. The demo uses fictional financial data and simulated payments. [Three-minute walkthrough](../README.md#demo-script-about-3-minutes)

### Bill to Pay

1. In the client’s **Documents**, send the **Espresso machine invoice** from **Try a sample invoice**. The upload fires the `document.uploaded` webhook. Grok Bot reads the $8,450 invoice and proposes a journal entry. The Controller Bot flags the expense because it exceeds the client’s $2,500 capitalization threshold.
2. In the employee’s **Workflows**, Jordan opens **Review decision** and corrects the entry to **1500 Equipment**. Maya then authorizes the payment in her **To-do**. The backend records the simulated payment and posts the entries. Both portals update.
3. Jordan reviews the Learning & Optimization Bot’s test results and publishes the proposed rule. Send the **Coffee grinder invoice** from the same vendor. The $3,200 bill goes straight to Maya for payment authorization. Her approval is still required.

### Month-end Close

1. In the employee’s **Inbox**, start the November close for Kerrytown Coffee Roasters. The `close.requested` webhook starts the second routine. Grok Bot reconciles the bank feed and asks Maya about a $1,840 debit from Lakeshore Equipment Leasing.
2. In her **To-do**, Maya identifies the monthly lease on the roaster afterburner. Her answer resumes the routine. Accounting Bot prepares the adjustments. Jordan receives the reconciliation, entries, checklist and variances together for review.
3. Jordan signs off in the employee portal. The backend locks November and publishes the statement package. Maya sees the closed period in **Finances** and receives a plain-language summary. Jordan separately decides whether to publish the lease rule for future closes.

## How it runs

The two Next.js portals have separate FastAPI surfaces. `/api/client` handles the owner’s documents, explanations and authorizations. `/api/employee` handles the firm’s portfolio, reviews and sign-offs. They share one workflow ID and one Excel workbook with a single writer. Server-sent events update the views as work advances and restrict client updates to that client’s records. [Client API](../backend/app/api_client.py) · [Employee API](../backend/app/api_employee.py) · [Workflow state](../backend/app/engine.py) · [Store](../backend/app/store.py)

In native mode, the app sends an HTTP POST to the configured Grok Bot routine. **Arbor Chief of Staff Bot** runs on the Mac that can reach the local backend. It reads the workflow brief at `GET /api/bot/workflows/{id}/brief`, loads the role template named there, and calls `POST /api/bot/tools/{tool}`. A completed stage yields a new brief. A human gate ends the run. A portal decision sends an `approval.decided` webhook and starts the next run. [Dispatcher](../backend/app/runner.py) · [Bill routine](../bots/routine-ap-invoice.md) · [Close routine](../bots/routine-month-end-close.md)

The tool gateway checks client scope, role, stage and arguments. Policy assigns routine work to automation, unusual entries to an employee, and payments to the client. A changed bank account blocks payment until a person verifies it by phone. Approval binds to the exact action reviewed. The backend checks the entries balance before posting them. [Tool gateway](../backend/app/tools.py) · [Policies](../backend/app/guardrails.py) · [Human decisions](../backend/app/decisions.py)

## Seven bot templates

Each template specifies when the role runs, what evidence it reads, which tools it may call and when a person must decide. Chief of Staff Bot performs each role locally during a native run.

| Role | Work it owns |
| --- | --- |
| [Chief of Staff Bot](../bots/01-chief-of-staff.md) | Plans the close, follows the brief to the next role and closes or escalates each workflow. |
| [Client Relations Bot](../bots/02-client-relations.md) | Asks Maya about unmatched transactions and delivers the client summary. |
| [Document Intelligence Bot](../bots/03-document-intelligence.md) | Extracts invoice fields with source evidence and flags duplicates or changed bank details. |
| [Accounting Bot](../bots/04-accounting.md) | Matches bank transactions and proposes balanced journal and adjusting entries. |
| [Cash Operations Bot](../bots/05-cash-operations.md) | Prepares payment, requests the owner’s authorization and calls for execution after approval. |
| [Controller Bot](../bots/06-controller.md) | Reviews proposed entries, runs close checks and presents the package for human sign-off. |
| [Learning & Optimization Bot](../bots/07-learning.md) | Tests a client-specific rule against past decisions and publishes it after employee approval. |

## Recorded native runs

The submission video pairs the portal walkthrough in **Simulation** with excerpts from two completed **Grok Bot routines**. Each excerpt names the role, tool and event ID from the saved native audit.

- **Bill to Pay · WF-2018.** After Maya authorized payment, Cash Operations Bot called `execute_payment` (EVT-000174). The proposed equipment rule passed all 11 evaluation cases. Learning & Optimization Bot later called `publish_rule` (EVT-000184).
- **Month-end Close · WF-2020.** Accounting Bot called `reconcile_bank` (EVT-000214). After Jordan signed off, the Controller Bot called `publish_close_package` (EVT-000237) and Client Relations Bot called `send_client_update` (EVT-000239).

During another run, open **Bots → Webhooks** in the employee portal to see the requests. To reproduce both workflows with scratch data, run `uv run python scripts/e2e_demo.py` from `backend/`. [End-to-end check](../backend/scripts/e2e_demo.py)
