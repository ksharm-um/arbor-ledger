# UI audit: every button, the layout, the design, the colouring

This is the audit of the redesigned Arbor Ledger interface: the landing page, the client portal and the employee
portal. It records what was tested, what was found, what was fixed, and what an independent re-test confirmed.
The detailed reports are in [`docs/audit/`](audit/). They are a snapshot of the audit run on Dec 1, 2026: the
interface has changed in places since, and the screenshots and scripts the reports cite as evidence were kept locally
and are not in the repository.

**Bottom line:** every inventoried control was exercised against a live backend and its effect checked. Every portal
route now passes the automated checks for overflow, clipped text, colour contrast, typography and accessible names at
1440, 1024 and 390 px wide, with no console errors. Both workflows still run end to end. The production build succeeds.

## 1. How it was audited

| Step | What happened |
|---|---|
| **Checklists first** | Before the redesign, every control, data call, conditional branch and fragile behaviour of the old interface was written down and numbered: 518 items in [`audit/checklists/`](audit/checklists/). The redesign had to keep all of them. |
| **Every button** | Five independent testers took one area each. For every numbered item they seeded the state it needs on a private copy of the backend, used the control in headless Chrome, and checked the real effect: the request sent, the server state afterwards, the toast, the dialog, the navigation, the download. They also tried careless use: double clicks, Escape in every dialog, empty forms, keyboard only, reloads on deep links. |
| **Layout, design, colouring** | Three independent reviewers captured every route and state at 1440, 1024 and 390 px and judged them against [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md). An automated page check measured overflow, off-screen content, clipped text, WCAG contrast, italic or uppercase text, wrong fonts, missing accessible names, small touch targets and console errors. |
| **Fix** | One engineer per area fixed its findings and re-verified them the same way. |
| **Re-test** | Independent testers re-checked every major and functional finding. What was still open went through a finishing round and a final independent verification. |

No real money, accounts or external services were touched. All testing used private copies of the fictional demo data.

## 2. Every button

| Area | Items | Pass | Changed on purpose | Failed | Not testable |
|---|---:|---:|---:|---:|---:|
| Client portal (Home, To-do, Finances, Documents, Connect) | 152 | 149 | 2 | 0 | 1 |
| Employee: Workflows list and detail | 87 | 83 | 3 | 1 | 0 |
| Employee: Command Center, Clients, Client 360 | 107 | 95 | 11 | 1 | 0 |
| Employee: AI Workforce, Knowledge & Learning | 62 | 58 | 4 | 0 | 0 |
| Employee: Messages, Firm admin, landing page, both shells, 404 | 101 | 93 | 8 | 0 | 0 |
| **Total** | **509** | **478** | **28** | **2** | **1** |

**The two failures, both fixed and re-verified:**

- The "Start month-end close" dialog on Workflows did not put focus on its client picker. The picker appeared only after
  the client list loaded.
- "View client workflows" opened Client 360 on its Overview tab instead of Workflows. The page read the URL hash before
  client-side navigation had set it.

**Not testable:** one branch in the document drawer (CD-27) cannot be reached with any data the backend produces.

**Changed on purpose.** These work but look or sit differently from the old interface, as the design system required:

- The client portal has a top navigation and a phone tab bar instead of a sidebar.
- Search is a command palette (Ctrl or Cmd+K).
- The employee AI mode moved into the sidebar's status rows.
- The Clients list opens as cards, as before, with a dense table view one click away.
- The Command Center groups work into three lanes, and a workflow with a pending decision shows once instead of twice.
- On Workflows, below 64rem of width the list shows cards instead of a table.
- On a workflow page, the error and pause banners became a one-line notice under the steps, and the decision labels say
  whose move it is.
- On AI Workforce, the emergency pause sits under the fleet diagram and the bot cards became a roster.
- On Knowledge & Learning, the rules table reads each rule as a sentence.
- On Firm admin, the Grok Bot call-back URLs moved into the routine section.
- Two buttons have shorter visible labels; their accessible names are unchanged.

## 3. Layout, design and colouring

All three reviewers concluded that the interface now reads as a normal, professional product:

- one typeface, with no italics or uppercase text anywhere
- neutral surfaces and hairline structure
- conventional tables, tabs, dialogs and drawers
- visible focus rings
- colour reserved for whose move it is

Their criticism was consistency between pages, and it drove most of the fixes below.

| | Count |
|---|---:|
| Findings | 221 |
| Major | 42 |
| Minor | 179 |
| Blockers | 0 |

| Category | Findings |
|---|---:|
| Copy and wording | 47 |
| Design and consistency | 45 |
| Layout | 31 |
| Accessibility | 30 |
| Colour | 24 |
| Function | 23 |
| Responsive (phones, narrow widths) | 21 |

**Outcome.**

- **Fixed in the first round:** 206 findings.
- **Kept deliberately and documented:** 7, which are design decisions such as the command palette and the top navigation.
- **Handed to another area:** 7, fixed in the finishing round.
- **Re-test of the 58 major and functional findings:** 48 resolved. The 10 still open went through a finishing round of
  24 items.
- **Final independent verification of that round:** 23 resolved on the spot. The last one, raw dates in the Client 360
  ledger, was fixed and re-checked afterwards.

**What the fixes covered**

- **Colour means whose move it is everywhere:**
  - the same overdue invoice now has the same colour on every page
  - a broken connection is the client's move on every page
  - movement arrows are drawn in ink rather than a second good/bad colour scheme
  - notices use the colour of whoever has to act
- **Contrast:**
  - placeholders in every field, the command palette and the Ask Grok composer
  - counts in filters and tabs
  - "no value" dashes and secondary labels
  - All of these now meet WCAG AA (4.5:1) in both themes.
- **One vocabulary:**
  - The three ways bot work runs are named "Grok Bot routines", "Grok API" and "Simulation" on every page and in the
    backend.
  - There is one "Ask Grok" button style.
  - Dates appear as "Nov 24" everywhere instead of a mix with "2026-11-24".
  - Backend messages say "1 workflow blocked", not "1 workflow(s) blocked".
- **Phones:**
  - Ledger, bank-feed and payables tables become two-line rows with the amounts visible.
  - The month-end variance table and journal entries fit the screen.
  - Tabs show that they scroll, and the selected tab is always in view.
  - Wide statement tables fade at the edge that has more columns.
- **Behaviour:**
  - Every "Start close" button asks for confirmation.
  - Links from the Command Center figures land on the matching queue.
  - "Redirect" appears only on steps a bot can actually redo.
  - Unread client messages stay marked until the thread is opened. This needed a backend change: reading the inbox list
    no longer marks it read.
  - Every copy button has its own accessible name.
  - The Ask Grok panel traps focus and returns it when closed.
  - Policy switches announce which policy they control.

## 4. Final state

Automated page check on busy data (a review waiting on the employee, a payment waiting on the client, a blocked bank
change, a month-end close waiting on the client, an unread message):

| Route | 1440 | 1024 | 390 | Console errors |
|---|---|---|---|---|
| `/client`, `/client/todo`, `/client/finances` (all tabs), `/client/documents`, `/client/connect` (all tabs) | 0 | 0 | 0 | 0 |
| `/employee`, `/employee/clients`, `/employee/clients/CL-001` (all ten tabs), `/employee/workflows` and each seeded workflow | 0 | 0 | 0 | 0 |
| `/employee/workforce`, `/employee/knowledge` (all tabs), `/employee/messages`, `/employee/admin` (all tabs) | 0 | 0 | 0 | 0 |
| `/` (landing) | 20 | 20 | 21 | 0 |

The landing page's hits are false positives:

- 20 are sections that fade in on scroll. The check reads them at 0% opacity before they have been scrolled into view.
- The 21st is a visually hidden radio button inside a labelled segmented control.

Other checks on the code as it was at the end of the audit (Dec 1, 2026):

- **Types:** `npx tsc --noEmit` reports 0 errors.
- **Lint:** `npm run lint` is clean.
- **Production build:** `npm run build` succeeds for all 32 routes.
- **Backend:** `uv run pytest -q` passes all 92 tests, and `uv run python scripts/e2e_demo.py` plays both workflows end to
  end and prints ALL OK.

## 5. Limits of this audit

- **Browser and devices:** testing used headless Chrome on a Mac. No real phones, Safari or Firefox were used. Touch was
  simulated with mouse events, and screen readers were checked through accessible names and roles, not by listening.
- **Error branches:** 27 inventoried items are error branches, such as "the save failed" toasts. They are present in the
  code, but the testers could only reach them by injecting a failed response into the page.
- **Selects:** native select pop-ups cannot be captured headlessly. Every select was changed programmatically and its
  effect checked.
- **Landing background:** the landing page's WebGL background was not profiled on a low-end device.
- **AI drivers:** all testing ran in simulation mode. The Grok API and Grok Bot drivers use the same pages and controls,
  but they were not exercised against live xAI services here.

## 6. Reports

| File | Contents |
|---|---|
| [`audit/functional-client-portal.md`](audit/functional-client-portal.md) | every client portal control, item by item |
| [`audit/functional-employee-workflows.md`](audit/functional-employee-workflows.md) | Workflows list and detail |
| [`audit/functional-employee-command-clients.md`](audit/functional-employee-command-clients.md) | Command Center, Clients, Client 360 |
| [`audit/functional-employee-workforce-knowledge.md`](audit/functional-employee-workforce-knowledge.md) | AI Workforce, Knowledge & Learning |
| [`audit/functional-employee-admin-shell-landing.md`](audit/functional-employee-admin-shell-landing.md) | Messages, Firm admin, landing page, both shells, 404 |
| [`audit/visual-landing-and-client-portal.md`](audit/visual-landing-and-client-portal.md) | design review: landing and client portal |
| [`audit/visual-employee-operations.md`](audit/visual-employee-operations.md) | design review: Command Center, Clients, Workflows |
| [`audit/visual-employee-fleet-messages-admin.md`](audit/visual-employee-fleet-messages-admin.md) | design review: AI Workforce, Knowledge, Messages, Firm admin |
| [`audit/final-verification.md`](audit/final-verification.md) | the last independent re-test and route sweep |
| [`audit/checklists/`](audit/checklists/) | the 518-item inventories written before the redesign |

These reports were written while issues were still open. A report may describe a problem that the later rounds fixed;
sections 3 and 4 above give the final state. Screenshots referenced in the reports were kept locally and are not in the
repository.
