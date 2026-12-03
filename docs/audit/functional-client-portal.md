# Client portal - functional audit of every control (CH, CT, CF, CD, CC)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Auditor: independent QA pass, no repository file edited.
Date of run: 2026-12-01 (demo "today" in the data is Mon, Nov 30, 2026).
Scope: `/client`, `/client/todo`, `/client/finances`, `/client/documents`, `/client/connect`.
Checklist: `checklists/client-portal.md` (152 numbered items, written before the rebuild).

## Result

| | count |
|---|---|
| Items | 152 |
| Pass | 149 |
| Changed (works, but a user would notice a different label) | 2 (CH-14, CF-25) |
| Fail | 0 |
| Not testable | 1 (CD-27: unreachable branch) |

No checklist control is missing, dead, throwing or wired to the wrong effect. Every mutation was checked on the server
side (request body + status, then the page or a re-fetch showing the new state), every toast text was captured, and every
dialog was opened, dismissed with Escape, and confirmed. No console errors other than the HTTP errors the probe injected on
purpose.

Findings returned to the orchestrator (all minor):

| # | id | owner | what |
|---|---|---|---|
| F-1 | CH-14 | client-home | "Mark done" lost its visible label: it is now a bare checkbox square (name only in `aria-label` / tooltip), and the checkbox look suggests it can be unticked although the action is irreversible |
| F-2 | CF-25 | client-finances | Visible label shortened from "Draft a reminder with Grok" to "Draft a reminder" (accessible name kept via `aria-label`) |
| F-3 | statement-change-contrast | shared | Change percentages in the P&L and balance-sheet tables are 3.95:1 / 4.24:1 at 12px (`opacity-75`), below WCAG AA |
| F-4 | close-workflow-dead-link | client-home | "Work in progress" row (and timeline link) of the month-end close workflow lands on `/client/documents#WF-…`, which matches no document: nothing opens and nothing explains why (pre-existing, kept from the old build) |
| F-5 | quick-answers-arrows | client-todo | "Quick answers" is a `radiogroup` of `role=radio` buttons without arrow-key navigation; every option is its own Tab stop |
| F-6 | slot-picker-arrows | client-connect | "Available times" `radiogroup` (19 radios) has no arrow-key navigation; 19 Tab stops before the form |
| F-7 | field-required-not-announced | kit | Kit `Field required` only paints an `aria-hidden` asterisk; the control gets no `required` / `aria-required` (Business changes "Details", call-back reason) |

## How it was tested (reproducible)

- Private control plane: `be.sh start audit-client 8041` (reset twice during the run). The shared API on :8000 was never
  contacted: the probe aborts every request to :8000.
- States: `seed_state.py http://127.0.0.1:8041 s1-authorize s2-authorize` (payment authorizations APR-0031/0032),
  `close-explain` (transaction explanation), after reset `s2-authorize close-explain` (APR-0030 payment, APR-0031 explain),
  plus the seeded missing-document APR-0029.
- Driver: `node audit-client/probe.mjs --url <route> --api http://127.0.0.1:8041 --steps '<json>'`
  (a superset of `shots/shot.mjs`). Extra steps used below:
  `url` (prints path + hash), `grok` (Ask Grok panel open state + composer text), `toasts` (every toast seen, captured by a
  MutationObserver), `mut` (every non-GET API call with status and body), `gets` (GET log), `route` (answer a URL glob with
  an HTTP error), `mock` (rewrite a GET response), `mockPost` (answer a POST), `delay` (hold a POST to see busy states),
  `download` (wait for a download, print name + content), `popup` (new tab URL), `chooser` (proves a click opens the
  native file picker), `dialogs` (title, text, buttons of open dialogs), `focused`, `tab`.
- "Mocked" below means the UI path was driven with an intercepted API response because the demo backend never produces
  that state (for example, it creates no client-audience generic decisions). The request the UI sends was still captured.
- Screenshots: `audit-client/out/*.png`, `screenshots/audit/ch-home-1440.png`.

---

## 1. Home `/client` (CH)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| CH-01 | LinkButton "Upload a document" | Masthead actions, top right (primary) | pass | click `main >> role=link[name="Upload a document"]` -> `url: /client/documents` |
| CH-02 | "Ask Grok" (GrokButton) | Masthead actions; now a secondary button with the accent marker (was violet outline + sparkle, which DESIGN_SYSTEM forbids) | pass | click -> `grok: {"open":true,"text":""}`; Escape -> `{"open":false}` |
| CH-03 | KPI tile "Owed to you" (link) | Cash overview number strip, 4th cell | pass | click `a[href="/client/finances#ar"]` -> `/client/finances#ar`, selected tab "Owed to you" |
| CH-04 | KPI tile "Bills to pay" (link) | number strip, 5th cell | pass | -> `/client/finances#ap`, selected tab "Bills to pay" |
| CH-05 | Alert "View" (`aria-label="View: {title}"`) | Now quiet rows at the bottom of the "Needs you" list (ghost sm) instead of Callout banners, as DESIGN_SYSTEM section 9 prescribes | pass | API alerts `todo`, `ar`, `conn-CON-005`: "View: 1 item needs you" -> `/client/todo`; "View: $3,600.00 of customer invoices are overdue" -> `/client/finances`; "View: Reconnect InvoiceDock" -> `/client/connect` (all equal `alert.link`). Note: the detail line of an alert is hidden when it repeats the title of a listed to-do (`needs-you.tsx:181`), so "1 item needs you" shows no detail |
| CH-06 | "See all" | "Needs you" section header action | pass | -> `/client/todo` |
| CH-07 | "Review" (`aria-label="Review: {title}"`) | each "Needs you" row (first row primary, the rest secondary) | pass | "Review: Receipt needed: $148.00 on 2026-11-24" -> `/client/todo#APR-0029`; To-do row `aria-current=true` = that item |
| CH-08 | "All documents" | "Work in progress" header action (section renamed from "In progress") | pass | -> `/client/documents` |
| CH-09 | Workflow row (whole row is a link) | "Work in progress" list | pass | with S1/S2 seeded: row `a[href="/client/documents#WF-2017"]` -> drawer opened on `great-lakes-espresso-machine.pdf`. See F-4 for the month-end-close row |
| CH-10 | "Upload a document" (empty state) | "Work in progress" one-line empty state | pass | clean data (0 workflows): 2nd "Upload a document" link -> `/client/documents` |
| CH-11 | Bar chart tooltip (hover / tap / arrows) | "Last 6 months" card | pass | focus `[role=group][aria-label^="Revenue, costs and profit by month"]`, ArrowRight -> tooltip "Jun / Revenue $74.2k / Costs $63.9k / Profit $10.3k"; ArrowRight x2 -> "Aug ..."; Escape -> 0 tooltips; hover 5th column -> "Oct ..." (`out/ch11-tooltip.png`). Tap: `onPointerDown` sets the group (`domain/charts.tsx`) |
| CH-12 | Activity feed workflow links | "Work completed for you" timeline | pass | click `a:text-is("WF-2020")` -> `/client/documents#WF-2020`, drawer "sheet.csv"; `WF-2018` -> drawer "mitten-green-coffee.pdf" |
| CH-13 | "Start" (`aria-label="Start: {label}"`) | "Finish setting up" row, right (now secondary) | pass | "Start: Connect billing system" -> `/client/connect` (= `step.link`) |
| CH-14 | "Mark done" (`aria-label="Mark done: {label}"`) | "Finish setting up" row: now a checkbox-style square with no visible text (tooltip "Mark done") | **changed** (F-1) | dblclick -> exactly one `POST /api/client/setup/connect_billing/complete -> 200`; toast `"Connect billing system" marked done`; the section disappears (all steps done) and stays gone after reload. Function intact; visible label gone |
| CH-15 | "Messages" row | "Your accounting team" panel | pass | -> `/client/connect`; badge "No new messages"; with mocked `unread_messages: 3` -> "3 unread" |
| CH-16 | "Add to calendar" (`download`) | "Next meeting" block | pass | `href=http://127.0.0.1:8041/api/meetings/MTG-0001/ics?token=…`, `download` attribute present; download event `MTG-0001.ics` (417 B, `BEGIN:VCALENDAR … SUMMARY:Monthly review call`) |
| CH-17 | "Reschedule or cancel" | "Next meeting" block | pass | -> `/client/connect` |
| CH-18 | "Book a call" | no-meeting box | pass (mocked) | `/api/client/home` mocked with `next_meeting.status="cancelled"` -> "Nothing on the calendar. Pick a time to walk through your numbers with Jordan Reyes." + "Book a call" -> `/client/connect` |
| CH-19 | "Ask a follow-up" | under "In plain English" | pass | `grok: {"open":true,"text":""}` |
| CH-20 | "Try again" | page ErrorState | pass | `route **/api/client/home 500` + reload -> "Something went wrong loading this / Try again" (`out/ch20-error.png`); unroute + click -> page content renders |

## 2. To-do `/client/todo` (CT)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| CT-01 | IconButton "Refresh" | page header | pass | click -> one extra `GET /api/client/todos -> 200` |
| CT-02 | "Ask Grok" | page header (secondary, no sparkle) | pass | `grok text: "What needs my attention today, and why?"` |
| CT-03 | Tab "To do" (count) | Tabs under the header | pass | count shown even at 0 ("To do 0"); ArrowLeft/ArrowRight move selection and focus |
| CT-04 | Tab "Done" (count) | Tabs | pass | click -> `Done 16:true`, list "Completed items"; count hidden when 0 (mocked empty) |
| CT-05 | "Upload a document" | empty "To do" state | pass | after the last item was decided -> `/client/documents` (`out/ct20-after-upload.png`) |
| CT-06 | "See what you decided" | empty "To do" state | pass | -> Done tab selected |
| CT-07 | "Go to your to-dos" | empty "Done" state | pass (mocked) | todos mocked to `completed: []` and 1 pending -> "Nothing decided yet" + button -> To do tab selected (`out/ct07-done-empty.png`) |
| CT-08 | List row button | left list | pass | 3rd Done row -> `aria-current="true"` + detail "Authorize payment: $620.75 to Arbor Print & Sign"; at 390px tapping a row scrolls the detail to the top (top = 88px) |
| CT-09 | Deep link `#<approval id>` | URL | pass | `#APR-0020` -> Done tab + APR-0020; reload keeps it; `history.pushState(#APR-0029)` -> To do + APR-0029 within 1.2 s; `location.hash="APR-0024"` -> Done + APR-0024; at 390px detail scrolled into view (top 78px) |
| CT-10 | "Authorize payment" | PaymentCard footer (primary, right of "Decline") | pass | opens CT-11 |
| CT-11 | ConfirmDialog "Authorize this payment?" | modal | pass | text: description + Payee / Amount / To account ending ••7731 / From First Arbor Bank ••4821 / Payment date + "This demo simulates the payment - no real money moves."; no note field; Escape and Cancel close with no request; dblclick confirm -> exactly one `POST /todos/APR-0031/decide {"decision":"approve"} -> 200`, toast "Payment authorized", To do 3 -> 2, Done 16 -> 17, next item APR-0029 selected; with `POST` forced to 500 the dialog stays open showing "Simulated 500 from the probe" (`out/ct11-error.png`) |
| CT-12 | "Decline" | PaymentCard footer (secondary) | pass | opens CT-13 |
| CT-13 | ConfirmDialog "Decline this payment?" (danger) | modal | pass | "$4,024.00 to Mitten Coffee Importers will not be sent. Your accountant sees your reason and follows up."; label "Why are you declining?*", placeholder as specified; "Decline payment" disabled for empty and whitespace-only note; Ctrl+Enter -> `{"decision":"reject","note":"Hold until next week - QA probe"} -> 200`; toast "Payment declined" |
| CT-14 | Quick answers (`role=radio` in `radiogroup "Quick answers"`) | TransactionExplanation; now radio rows instead of chips | pass | 5 options; click -> `aria-checked` true, "Send explanation" enabled, helper text hidden; click again -> cleared, button disabled. No arrow-key support (F-5) |
| CT-15 | Textarea | TransactionExplanation | pass | label "Add details (optional if you picked an option)", hint "A sentence is plenty…", placeholder as specified, `rows=3` |
| CT-16 | Ctrl/Cmd+Enter in the textarea | TransactionExplanation | pass | Ctrl+Enter -> `POST decide {"decision":"approve","option_id":"opt1","explanation":"Monthly lease on the roaster afterburner (QA)"} -> 200` |
| CT-17 | "Send explanation" | panel footer (primary) | pass | disabled until a chip or text; helper "Pick a quick answer or type a few words to continue." only while not ready; forced 500 -> toast "That didn't work / Simulated 500…", typed text and chosen option kept; success toast "Explanation sent - thank you" |
| CT-18 | "I do not recognize this" | panel footer (secondary) | pass | opens CT-19 |
| CT-19 | ConfirmDialog "You do not recognize this transaction?" (danger) | modal | pass | description as specified, "Yes, flag it"; body `{"decision":"reject","note":"Client does not recognize this transaction"}`; 500 -> dialog stays with the message (`out/ct19-error.png`); real run -> toast "Flagged for your accountant", Done row "Not recognized" |
| CT-20 | Drop area (title "Drag the document here") | MissingDocument "Send the document" | pass | "Choose file" and a click on the box both open the native picker; `.docx` -> "That file type is not supported / Please send a PDF, PNG, JPG, TXT or CSV file."; 0 B -> "That file is empty…"; 21 MB -> "That file is too large / big.pdf is 21.0 MB. The limit is 20.0 MB."; drop of 2 files -> "One file at a time / We took one.pdf…" and only one.pdf posted; drag over -> "Drop it to send" + accent border; 500 -> "Upload failed"; busy -> "Sending to Document Intelligence huron-receipt.txt · 83 B", `aria-busy`, "I do not have it" disabled (`out/ct20-busy.png`); real upload `POST /todos/APR-0029/upload -> 200`, toast "Document sent - thank you", item to Done |
| CT-21 | "I do not have it" | panel footer (secondary) + helper text | pass | opens CT-22 |
| CT-22 | ConfirmDialog "You do not have this document?" | modal | pass | label "What should we know?*", placeholder as specified, "Send note" disabled while empty, Escape closes; real run -> `{"decision":"reject","note":"Paid in cash at the market…"} -> 200`, toast "Thanks - your accountant has your note", Done row "Not available" with the note |
| CT-23 | "Approve" | GenericDecision panel footer (primary) | pass (mocked) | the backend never creates client-audience kinds other than the three above, so a `journal_entry_review` item was injected into `GET /api/client/todos` and `POST …/APR-QA-1/decide` was answered by the probe (`out/ct-generic.png`) |
| CT-24 | ConfirmDialog "Approve this?" | modal | pass (mocked) | description = `action.description` ("Book the espresso machine to 1500 Equipment"), optional "Add a note"; without note -> `{"decision":"approve"}`, with note -> `{"decision":"approve","note":"QA approve note"}`; toast "Approved"; Escape closes |
| CT-25 | "Decline" | GenericDecision footer (secondary) | pass (mocked) | opens CT-26 |
| CT-26 | ConfirmDialog "Decline this?" (danger) | modal | pass (mocked) | description as specified; "Why are you declining?*" required; `{"decision":"reject","note":"QA: wrong account"}`; toast "Declined" |
| CT-27 | "Send back with a question" | GenericDecision footer (ghost) | pass (mocked) | opens CT-28 |
| CT-28 | ConfirmDialog "Send this back?" | modal | pass (mocked) | "Your question*" required; `{"decision":"return","note":"QA: which account?"}`; toast "Sent back to the firm" |
| CT-29 | DocumentPreview "Open in new tab" | "The invoice" (payment), "Related document" (generic), "What you sent" (read-only missing document) | pass | payment: popup `…/api/files/DOC-1006?token=…`; generic (mocked): "Related document" present; read-only missing document (mocked document): "What you sent" -> popup `…/api/files/DOC-1005?token=…` |
| CT-30 | "Try again" | first-load ErrorState | pass | todos 500 -> ErrorState; unroute + click -> `GET /api/client/todos -> 200`, tabs render |

## 3. Finances `/client/finances` (CF)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| CF-01 | Tab "Overview" | underline tabs | pass | -> `#overview`, tabpanel `aria-label="Overview"`; `history.length` unchanged (replaceState) |
| CF-02 | Tab "Profit & loss" | tabs | pass | -> `#pnl`, panel "Profit & loss" |
| CF-03 | Tab "Balance sheet" | tabs | pass | -> `#balance-sheet` |
| CF-04 | Tab "Cash flow" | tabs | pass | -> `#cash-flow` |
| CF-05 | Tab "Owed to you" | tabs | pass | -> `#ar` |
| CF-06 | Tab "Bills to pay" | tabs | pass | -> `#ap` |
| CF-07 | Hash deep link / Back / Forward | URL | pass | `#cash-flow` loads Cash flow, survives reload; `#bogus` -> Overview; `#balance-sheet` then `#ap`, Back -> Balance sheet, Forward -> Bills to pay; `location.hash="pnl"` -> P&L; ArrowRight on the tabs moves to P&L and rewrites the hash |
| CF-08 | Period select (sr-only "Period") | page header (period tabs only) | pass | options "November 2026 - awaiting sign-off", "October 2026 - closed", …; select 2026-10 -> P&L "October 2026"; not rendered on #ar; periods 500 -> disabled, single option "November 2026", statements still load |
| CF-09 | "Ask Grok" | page header (secondary + marker) | pass | prompts: P&L "Why did my profit change in November 2026?" (then "October 2026" after the period change), BS "Explain my balance sheet at the end of October 2026 in plain English.", CF "Where did my cash go in October 2026?", Overview "How did October 2026 go compared with the month before?", AR "Who owes me money, and who should I follow up with first?", AP "Which bills should I pay first, and can I afford them?" |
| CF-10 | Overview tile "Owed to you" | "Where you stand today" strip | pass | click -> `#ar`, panel "Owed to you", no extra history entry |
| CF-11 | Overview tile "Bills to pay" | strip | pass | -> `#ap`, panel "Bills to pay"; six-column strip intact (`out/cf-overview-1440.png`) |
| CF-12 | Bar chart tooltip | "Last 6 months" card | pass | ArrowLeft -> "Nov / Revenue $83.9k / Costs $73.1k / Profit $10.8k"; hover -> "Jul …" |
| CF-13 | "Ask a follow-up" | "In plain English" section | pass | `grok text ""` |
| CF-14 | "Open To-do" | Month-end close card, waiting-on-you row | pass (mocked) | the real close package in the explain state returns `exceptions: []`, so the row cannot appear with demo data; package mocked with 1 open `unexplained` + 1 `variance` exception -> "1 item needs a quick answer from you", "Close checks passed 1 of 2", "Open To-do" -> `/client/todo` (`out/cf14-close-mock.png`) |
| CF-15 | "See the full profit & loss" | close card footer | pass | -> `#pnl` |
| CF-16 | "Ask Grok about November 2026" | close card footer | pass | prefill "Walk me through how November 2026 went for my business." |
| CF-17 | "Try again" x3 | Overview, close card, month numbers | pass | overview, close and pnl each 500 -> 3 ErrorStates (`out/cf17-errors.png`); each Try again recovers its own block |
| CF-18 | "Export CSV" | P&L card header | pass | `kerrytown-coffee-roasters-profit-and-loss-2026-11.csv`, rows "Section,Code,Account,2026-11,2026-10", totals incl. "Gross margin (ratio)"; no toast |
| CF-19 | P&L line buttons | P&L table (17 lines, name "{code} {name} View transactions") | pass | "5010 Green Coffee" -> drawer "Transactions - Green Coffee / Account 5010 · November 2026 · 3 transactions" (`out/cf-ledger.png`) |
| CF-20 | "Export CSV" | Balance sheet card header | pass | `kerrytown-coffee-roasters-balance-sheet-2026-11-30.csv`, header `…Balance,Prior`, "Total liabilities & equity" |
| CF-21 | Balance-sheet line buttons | BS table | pass | 13 clickable lines; "3900 Current year earnings" has no button (title "Computed from this year's profit and loss"); "1500" -> drawer "November 2026"; after selecting September: "1000" -> "Account 1000 · September 2026 · 43 transactions" |
| CF-22 | "Export CSV" | Cash flow statement header | pass | `kerrytown-coffee-roasters-cash-flow-2026-11.csv` (Opening, Cash in, Total, Cash out, Net change 788.66, Closing) |
| CF-23 | "Who should I chase first?" | AR aging block header | pass | prefill "Which customers owe me money, and who should I follow up with first?"; hidden when nothing overdue (mocked) |
| CF-24 | "Export CSV" | "Unpaid invoices" header | pass | `kerrytown-coffee-roasters-owed-to-you-2026-11-30.csv`, overdue rows first, footer totals; disabled with no invoices (mocked) |
| CF-25 | Overdue-row Grok button | AR table action column | **changed** (F-2) | visible text "Draft a reminder" (checklist: "Draft a reminder with Grok"), `aria-label="Draft a reminder with Grok"`; prefill "Draft a friendly payment reminder to Ypsi Daybreak Diner for invoice KCR-1231 ($2,480.00), 34 days overdue." |
| CF-26 | Tile "Waiting for your OK" | AP stats strip | pass | with S2 awaiting authorization: link -> `/client/todo`; with none waiting: not a link, "No payment is waiting on you" |
| CF-27 | "What should I pay first?" | AP aging block header | pass | prefill "Which bills should I pay first, and can I afford them with the cash I have?"; hidden with no bills (mocked) |
| CF-28 | "Export CSV" | "Open bills" header | pass | `kerrytown-coffee-roasters-bills-to-pay-2026-11-30.csv`; disabled with no bills (mocked) |
| CF-29 | "Upload a bill" | AP empty state | pass (mocked) | AP mocked to `bills: []` -> "No bills waiting to be paid" + "Upload a bill" -> `/client/documents` |
| CF-30 | "View invoice" (`aria-label="View invoice MC-5582 from Mitten Coffee Importers"`) | AP row (ghost sm) | pass | modal title "Invoice MC-5582 · Mitten Coffee Importers", description "$4,024.00 due Dec 13, 2026"; Escape closes |
| CF-31 | "Authorize" (`aria-label="Authorize payment to Mitten Coffee Importers"`) | AP row | pass | -> `/client/todo` (no hash, as specified) |
| CF-32 | Ledger drawer close (x, Esc, backdrop) | drawer | pass | Escape, backdrop click and "Close panel" each close it |
| CF-33 | "View source" (`aria-label="View source document for …"`) | ledger row (only rows with a document) | pass | 1 of 3 rows has it; opens "Source document" modal over the drawer (`out/cf-ledger-modal.png`); Escape / Close / backdrop close only the modal |
| CF-34 | "Ask Grok about this" | ledger drawer footer | pass | closes drawer (and modal), `grok text "Explain the activity in Green Coffee (account 5010) for November 2026."` |
| CF-35 | "Export CSV" | ledger drawer footer | pass | `kerrytown-coffee-roasters-5010-green-coffee-2026-11.csv`, last row ",Net change,23974"; disabled while the ledger failed to load |
| CF-36 | "All documents" | modal footer | pass | -> `/client/documents`, overlays gone |
| CF-37 | "Close" + x / Esc / backdrop | modal | pass | each closes the modal, drawer stays |
| CF-38 | DocumentPreview + Source toggles | modal body | pass | popup `…/api/files/DOC-1007?token=…`; "Source" `aria-expanded` true/false, snippet panel present |
| CF-39 | "Try again" (tabs, drawer, modal) | each | pass | P&L, balance sheet, cash flow, AR, AP, ledger (`/accounts/6100/ledger`) and document modal (`/documents/DOC-1007`) each forced to 500 -> ErrorState -> Try again recovers |

## 4. Documents `/client/documents` (CD)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| CD-01 | LinkButton "To-do" | page header | pass | -> `/client/todo` |
| CD-02 | "Ask Grok" | page header | pass | prefill "What is the status of the last document I sent?" |
| CD-03 | Drop area click | full-width drop area (section `aria-label="Upload a document"`) | pass | click on the box -> native file chooser; `HTMLInputElement.click` called once |
| CD-04 | "Choose file" | inside the drop area (primary) | pass | one click -> exactly one `input.click()` (stopPropagation works) + chooser |
| CD-05 | Hidden file input | drop area | pass | `accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"`, `tabIndex=-1`, `aria-label="Choose a file to upload"`, value reset to "" after each pick |
| CD-06 | Drag and drop | drop area | pass (synthetic DragEvent with a real DataTransfer) | dragenter -> "Drop it to send" + `border-accent`; drop -> file taken; while an upload is in flight: no highlight and the drop is ignored (only the first file was posted) |
| CD-07 | Validation toasts / upload | drop area | pass | unsupported, empty, too large and "One file at a time" toasts (texts as specified); 500 -> "Upload failed"; valid `sheet.csv` -> busy "Sending to Document Intelligence sheet.csv · 18 B" (`out/cd-busy.png`), sample buttons disabled, toast "Sent to Document Intelligence", new row first, drawer opened on it |
| CD-08 | "Send this invoice" / "Send again" | sample cards (now always secondary) | pass | S3 -> `POST /documents/sample {"sample_id":"S3"} -> 200`; while held: S3 `aria-busy`, all four disabled, "Choose file" disabled (`out/cd08-sending.png`); toast "Sent to Document Intelligence"; drawer "packline-bank-change.pdf"; dblclick on S4 -> one POST |
| CD-09 | "View" | sample card (only when sent) | pass | S1 card -> drawer "great-lakes-espresso-machine.pdf" |
| CD-10 | "Try again" | samples block | pass | `/documents/samples` 500 -> ErrorState; Try again -> 4 cards |
| CD-11 | Search input | "Your documents" header | pass | "great" -> 2 rows; "great lakes 20417" -> 1; "Mitten" -> 2 (filename, vendor, invoice number, every word) |
| CD-12 | "Clear search" | inside the search input | pass | clears, 8 rows, button gone |
| CD-13 | Filter tabs with counts | above the table | pass | "All 8 / In progress 1 / Needs attention 0 / Processed 7"; "In progress" -> 1 row; arrow keys switch tabs |
| CD-14 | "Show all documents" | no-match line | pass | "There is nothing in this view right now." / `Nothing found for "zzzz" in this view.` + button resets query and tab. Copy note: the old "No documents match" title is no longer shown |
| CD-15 | Table row (`aria-label="Open {filename}"`) | table | pass | click, Enter and Space open the drawer; open row `data-selected` |
| CD-16 | "Try again" | table | pass | `/documents` 500 -> ErrorState; Try again -> `GET 200`, 10 rows |
| CD-17 | Deep link `#<doc id or workflow id>` | URL | pass | `#DOC-1006`, `#WF-2017`, `pushState #WF-2021` open the drawer; reload on `#DOC-1005` re-opens it; `#DOC-1008` before it existed -> opened by itself once the document was uploaded |
| CD-18 | Drawer close (x, Esc, backdrop) | drawer | pass | each closes; focus returns to the row |
| CD-19 | "Ask Grok about this" | drawer footer (ghost) | pass | drawer closes, prefill "What is happening with great-lakes-espresso-machine.pdf, and do you need anything from me?" |
| CD-20 | "Open original" | drawer footer | pass | popup `…/api/files/DOC-1006?token=…` |
| CD-21 | "Close" | drawer footer | pass | closes |
| CD-22 | "Go to To-do" | drawer "Needs your decision" panel | pass | `/client/documents#WF-2017` -> panel with APR-0030 -> link `/client/todo#APR-0030` -> To-do with APR-0030 selected (`out/cd22-drawer.png`) |
| CD-23 | CopyButton (payment reference) | "The bill" PaymentCard | pass | clipboard = "SIM-ACH-ABAA8AC2", button name -> "Copied" |
| CD-24 | DocumentPreview "Open in new tab" | drawer left column | pass | popup DOC-1006 |
| CD-25 | ExtractionFields "Source" toggles | drawer | pass | `aria-expanded` true -> snippet "Remit To: Great Lakes Restaurant Supply - Account ending 7731"; second click false |
| CD-26 | "Try again" (title "We could not load the latest on this document") | drawer body | pass | detail 500 with a row open -> that title + "The history will appear once the document loads." (`out/cd26-error.png`); Try again -> history renders |
| CD-27 | "Try again" (default title, no seed) | drawer body | not-testable | unreachable: the drawer opens only through `openDoc` or a hash match, and both set `seed` to the matching row, so `doc` is never null while open. The branch still exists (`DocumentDrawer.tsx:461-463`) |
| CD-28 | ActivityFeed | drawer "What has happened so far" | pass | events listed (payment, decision, …) with tool chip and ids |

## 5. Connect `/client/connect` (CC)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| CC-01 | "Ask Grok" | page header (secondary) | pass | `grok text ""` |
| CC-02 | "Book a call" | page header (now secondary) | pass | -> `#meetings`, `history.length` unchanged |
| CC-03 | Tabs (6) with pills | underline tabs | pass | each sets `#messages/#meetings/#changes/#billing/#accounts/#team`; pills "Meetings 1", "Billing 1"; Billing pill gone after paying |
| CC-04 | Hash deep link + aliases | URL | pass | `#INVOICES`->Billing, `#controller`->Your team, `#connected-accounts`->Connected accounts, `#business_changes`->Business changes, `#nonsense`->Messages; reload on `#billing` keeps Billing |
| CC-05 | "Try again" (view tabs) | tab panel | pass | `/connect` 500 -> ErrorState on Billing and Your team, Messages unaffected; Try again -> Team content |
| CC-06 | Message composer | Messages thread card | pass | placeholder "Ask a question or leave a note for Jordan"; Shift+Enter adds a line; Enter -> `POST /messages {"body":"QA line one\nQA line two…"} -> 200`, draft cleared, bot reply appended, no toast (instant reply); 500 -> toast "Message not sent / …", draft kept; empty or blank -> no request, Send disabled |
| CC-07 | Quick questions (3) | "Quick questions" list | pass | "Which bills are due this week?" -> POST; all three disabled on load error and while a send is in flight |
| CC-08 | "Book a call" | "On this thread" | pass | -> `#meetings` |
| CC-09 | "Request a call back" | "On this thread" | pass | -> `#team` |
| CC-10 | "Try again" | thread | pass | `/messages` 500 -> ErrorState; Try again -> composer |
| CC-11 | "Add to calendar" | Upcoming row | pass | download `MTG-0001.ics` |
| CC-12 | "Cancel" | Upcoming row (ghost) | pass | opens CC-13 |
| CC-13 | ConfirmDialog "Cancel this call?" | modal | pass | "Monthly review call on Dec 3, 10:00 AM - 10:30 AM with Jordan Reyes. The time opens up again…"; "Keep it" and Escape close; 500 -> dialog stays + toast "Could not cancel the call"; real cancel -> `POST /meetings/MTG-0002/cancel -> 200`, toast "Call cancelled / … · Dec 1, 11:00 AM - 11:30 AM", row moves to "Past and cancelled" |
| CC-14 | Select "What is it about?" | Book a call form | pass | 5 options as specified |
| CC-15 | Input "Anything we should prepare?" | form | pass | maxLength 140, hint and placeholder as specified |
| CC-16 | Slot radios (`radiogroup "Available times"`) | slot grid by day | pass | 19 radios, `aria-label` = full label ("Tue Dec 1 - 10:00 AM"), visible time only. No arrow-key navigation (F-6) |
| CC-17 | "Book {label}" / "Pick a time to book" | form submit | pass | disabled until a slot; 409 -> toast "Could not book that time" + slots re-fetched; Enter in the note -> `POST /meetings {"start":"2026-12-01T11:00:00-05:00","topic":"Cash planning - QA probe prep"} -> 200`, toast "Call booked for Tue Dec 1 - 11:00 AM / Jordan Reyes has it on the calendar…", slot and note cleared, topic kept, pill 2; dblclick -> one POST |
| CC-18 | "Try again" | Pick a time | pass | slots 500 -> ErrorState (`out/cc18-slots-error.png`); Try again -> 18 radios |
| CC-19 | Select "What changed?" + hint | Report a change form | pass | 7 options; hint changes ("Lender, amount and monthly payment…") |
| CC-20 | Textarea "Details" | form | pass | error "Add a sentence or two so we know what to do." after blur; rows 4, maxLength 1000. Required not announced (F-7) |
| CC-21 | Date "Effective date" | form | pass | hint "Optional. When it starts or started." |
| CC-22 | "Send to my accounting team" | form footer | pass | empty -> error, no request; 500 -> toast "Could not send that change", text kept; dblclick -> one `POST /business-changes` with `effective_date`, toast "Thanks - we have it", details + date cleared, type kept, history "New loan or financing … Effective Dec 1, 2026" |
| CC-23 | "Export CSV" | Invoices section header (ghost) | pass | `arbor-ledger-invoices.csv` + toast "Invoice list downloaded" |
| CC-24 | "Pay now" | due invoice row | pass | opens CC-25 |
| CC-25 | ConfirmDialog "Pay $1,450.00 to Arbor Ledger?" | modal | pass | Invoice/For/Due/Amount + demo callout; Escape closes; 500 -> stays + toast "Payment did not go through"; confirm -> `POST /billing/FI-0003/pay -> 200` (one request), toast "Paid $1,450.00 / November 2026 invoice marked paid. Simulated - no real money moved.", "Amount due $0.00" |
| CC-26 | "Sync now" | connection row | pass | while held: that button busy, all action buttons disabled; toast "Pulled 2 new transactions / From First Arbor Bank…"; mocked 0 -> "Already up to date / Nothing new from First Arbor Bank."; 500 -> "Could not sync PayPilot" |
| CC-27 | "Connect" / "Reconnect" | connection row (primary) | pass | "Tillpoint POS connected"; "InvoiceDock reconnected"; on clean data Reconnect also sent `POST /setup/connect_billing/complete -> 200` and Home's "Finish setting up" disappeared |
| CC-28 | "Disconnect" | connection row (ghost) | pass | hidden once disconnected |
| CC-29 | ConfirmDialog "Disconnect Tillpoint POS?" | modal | pass | "Keep connected" and Escape close; 500 -> stays + toast "Could not disconnect Tillpoint POS"; confirm -> toast "Tillpoint POS disconnected / You can reconnect it at any time.", row shows "Connect" |
| CC-30 | "Email" row | controller card | pass | `mailto:jordan.reyes@arborledger.example` |
| CC-31 | "Phone" row | controller card | pass | `tel:7345550110` |
| CC-32 | "Message Jordan" | controller card | pass | -> `#messages` |
| CC-33 | "Book a call" | controller card | pass | -> `#meetings` |
| CC-34 | Input "What would you like to talk about?" | call-back form | pass | no error on blur; error after an empty submit; maxLength 200; hint as specified |
| CC-35 | "Request a call back" | call-back form footer | pass | 500 -> toast "Could not send the request", text kept; dblclick -> one `POST /callback-request -> 200`, toast "Jordan will call you back", field cleared, `/messages` re-fetched, thread shows "Please call me back: …" |

---

## Careless-user checks

| check | result |
|---|---|
| Double-click the primary action | One request each: Mark done, Authorize confirm, Send explanation path, sample send, Book, Send to my accounting team, Pay, Request a call back, upload busy lock. |
| Escape in every dialog / overlay | Closes: all ConfirmDialogs (authorize, decline, flag, no document, approve, decline, send back, cancel call, pay, disconnect), document drawer, ledger drawer, source modal (only the top one), Ask Grok panel. Focus returns to the trigger (checked on Decline, document row, Disconnect). |
| Submit forms empty | Business change and call-back show their errors without a request; note-required dialogs keep the confirm disabled (also for whitespace); message composer sends nothing; Book stays disabled until a slot is picked. |
| Keyboard | Tab order on Home is top bar, header actions, numbers, Needs you, side column, sections in reading order. Tabs (To-do, Finances, Documents) move with arrow keys. Table rows open with Enter / Space. Chart reads with arrow keys. Radiogroups do not (F-5, F-6). |
| Reload on a deep link with a hash | `/client/todo#APR-0020`, `/client/finances#cash-flow`, `/client/documents#DOC-1005`, `/client/connect#billing` all restore. |
| Error and slow paths | Every listed "Try again" recovers; busy states visible while a request is held for 2-3 s. |
| Grok prefill is never sent | No `POST /api/client/assistant/chat` in any run. |

## Objective page audit (`shots/audit-page.mjs`)

All five routes at 1440 / 1024 / 390, plus the drawer, payment detail, every Connect tab, every Finances tab and every page with
the Ask Grok panel docked (1440, 1280): overflow 0, offscreen 0, clipped 0, type 0, a11y 0, console 0.

- Contrast: only F-3 (statement change percentages). The other hits are `sr-only` text (false positives).
- Targets at 390 (heuristic 28px): the logo link (shell, 120x22), DocumentPreview "Open in new tab" (121x24), extraction
  "Source" toggles (66x20), message-thread workflow links (64x16). They have enough spacing to meet WCAG 2.5.8, so they are
  not raised as findings.

## Finding detail

**F-1 (CH-14, client-home, minor, changed).** `frontend/src/components/client/home/setup-checklist.tsx:56-82`. The old build
had a secondary "Mark done" button with a check icon. The new control is a checkbox square with no text. Its name lives only in
`aria-label="Mark done: Connect billing system"` and `title="Mark done"`. A checkbox suggests it can be unticked, but ticking
calls `POST /setup/{key}/complete` at once, with no undo. DESIGN_SYSTEM section 2.1 requires "a clearly labelled button" and
section 1 says to use the ordinary control when a control's working could be doubted.
Repro: clean data, `/client`, "Finish setting up", row "Connect billing system". Fix: show the words "Mark done" (a secondary sm
button beside "Start", or visible text next to the box) and keep the aria-label.

**F-2 (CF-25, client-finances, minor, changed).** `frontend/src/components/client/finances/receivables-tab.tsx:161-163` renders
"Draft a reminder" with `aria-label="Draft a reminder with Grok"`. Repro: `/client/finances#ar`, rows KCR-1231 / KCR-1244.
Fix: restore the visible text "Draft a reminder with Grok", or decide that the short label is intended.

**F-3 (shared, minor, colour).** `frontend/src/components/domain/reports.tsx:85`: `<span className="ml-2 hidden text-xs font-normal
opacity-75 md:inline">` inside `text-ok-fg` / `text-danger-fg` gives #528c71 on white = 3.95:1 and #be5f52 on white = 4.24:1 at
12px (need 4.5). Repro: `node shots/audit-page.mjs --url /client/finances#pnl --api http://127.0.0.1:8041 --widths 1440`
(9 + 10 hits; also on `#balance-sheet`). Fix: drop `opacity-75`, or set the percentage in `text-ink-3`.

**F-4 (client-home, minor, function, pre-existing).** `frontend/src/components/client/home/work-in-progress.tsx:16` links every
active workflow to `/client/documents#<wf id>`. The month-end close workflow has no document, so
`/client/documents#WF-2018` matches nothing (`app/client/documents/page.tsx:36-47` keeps waiting) and the user lands on the plain
Documents page. The timeline links to that workflow (`ActivityFeed linkWorkflows="client"`) behave the same. The checklist
(CH-09, CH-12) describes this behaviour, so it was kept on purpose. A change needs the owner's decision.
Repro: `seed_state … close-explain`, `/client`, click "November 2026 close - Kerrytown Coffee Roasters". Suggested fix:
for `wf.type === "month_end_close"`, link to `/client/finances#overview` (the close card).

**F-5 (client-todo, minor, accessibility).** `frontend/src/components/client/todo/TransactionExplanation.tsx:38-66`: the
`role="radiogroup"` contains `role="radio"` buttons, but ArrowDown/ArrowRight do nothing (`aria-checked` unchanged, focus
stays), and every option is a Tab stop. Repro: `/client/todo#<transaction explanation id>`, focus the first answer, press
ArrowDown. Fix: roving tabindex (selected or first radio `tabIndex=0`, others -1) and arrow keys that move and select.

**F-6 (client-connect, minor, accessibility).** `frontend/src/components/client/connect/MeetingsTab.tsx:79-115`: 19 slot radios,
all `tabIndex=0`, and arrow keys do nothing (checked: focus stays on "Tue Dec 1 - 10:00 AM", 0 checked). Same fix as F-5.

**F-7 (kit, minor, accessibility).** `frontend/src/components/ui/form.tsx` (Field, about lines 79-93) adds `aria-invalid` and
`aria-describedby` to its control, and an `aria-hidden` asterisk to the label. It never adds `required` or `aria-required`.
Checked: Business changes "Details" textarea `required=false`, `aria-required=null`; the call-back input is the same. Screen
readers do not hear that a field is required until the error appears. Fix: pass `aria-required` (or `required`) through
`cloneElement` when `required` is set.

## Notes (not findings)

- Copy and heading changes that follow DESIGN_SYSTEM section 9: "Needs your attention" -> "Needs you" (alerts moved inside
  it); "In progress" -> "Work in progress"; upload card heading folded into the drop area ("Drop an invoice, receipt or
  statement here", "up to 20 MB"); "No documents match" title dropped; KPI tiles -> one figure plus a number strip; Grok
  buttons lost the violet colour and the sparkle.
- Backend data observations (outside the frontend): the client close package in the explain state has no exceptions (CF-14
  needed a mock); `paid_at` uses the real clock (Dec 1) while the demo date is Nov 30; a declined payment leaves its bill
  "Approved" in Bills to pay.
- Test data created on the private backend only (since stopped): uploads, meetings MTG-0002/0003, a business change, a call-back
  request, a paid firm invoice, connection changes.
