# Functional audit: employee-ops (Command Center, Clients, Client 360)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository. Since this audit, for example, the Clients list
> (EL-06) opens as cards again, with the table view one click away.

Scope: `/employee`, `/employee/clients`, `/employee/clients/[id]`. Checklist: `checklists/employee-ops.md`, ids EC-01..32, EL-01..11, E3-01..64 (107 items), written before the rebuild.

Environment: Next dev server on http://localhost:3000 (not restarted, no build). Private backend `audit-employee-ops` on http://127.0.0.1:8043 with its own data (step delay 0.35 s; 2.5 s for the "bot is running" captures). The shared API on :8000 was never used: every run passed `--api http://127.0.0.1:8043` literally and the first run printed `localStorage["arbor.apiBase"] = "http://127.0.0.1:8043"`. No repository file was edited.

## Result

| total | pass | changed | fail | not-testable |
|---|---|---|---|---|
| 107 | 95 | 11 | 1 | 0 |

- **Fail (1): EC-31.** "View client workflows" in the Command Center's start-close warning lands on the Client 360 **Overview** tab instead of **Workflows** (seen 4 times). The Client 360 hash hook is byte-identical to the pre-rebuild code in git HEAD, so this is very likely pre-existing, but the behaviour the checklist describes does not happen.
- **Changed (11):** EC-14..EC-21 (decision, blocked and in-flight lists became the three-lane "Open work" board, as DESIGN_SYSTEM §9 asks), EL-06 (Clients list now opens in Table view, checklist default is Card view), E3-27 (report Export CSV moved into each report card header), E3-62 ("Ask Grok to draft it" moved from the modal footer into the body).
- Every mutation was checked on the server (`seed_state.py status` or `GET /api/employee/clients/CL-001`). Every careless double-click produced exactly one record. Escape closes every dialog and drawer and is ignored while a mutation is in flight. No console errors, page errors or failed requests on any run.
- Branches the demo data never reaches (EC-04 links in briefing bullets, E3-37 "not attached to a workflow", E3-49 empty rules) were forced by rewriting the API response inside the page (fetch wrapper in `eo-probe/steps/forced-branches.json`) and then exercised; they count as pass.

## How to repeat

Tools: `tmp/shots/shot.mjs` (captures and steps), `tmp/shots/audit-page.mjs` (objective audit). Probes and step files written for this audit (not in the repo):

- `tmp/shots/eo-probe/hash.mjs`, `hash-nav.mjs` (EC-31), `download.mjs` (E3-14), `taborder.mjs` (keyboard order)
- `tmp/shots/eo-probe/steps/*.json`: `err-cc-list`, `list`, `ledger`, `ledger2`, `financials`, `payables`, `documents`, `documents2`, `bank`, `memory`, `memory-delete`, `history-messages`, `preview`, `message-modal`, `c360-errors`, `busy`, `c360-busy`, `forced-branches`
- Run one with: `cd tmp/shots && node shot.mjs --url /employee/clients/CL-001 --api http://127.0.0.1:8043 --w 1440 --h 900 --wait 3500 --steps @tmp/shots/eo-probe/steps/<file>.json`
- Error states: the steps wrap `window.fetch` so one endpoint returns HTTP 503 `{"detail":"Simulated outage for the audit"}`, then restore it and press Try again. Busy states: the wrapper delays one POST by 2.5 to 3.5 s.
- CSV exports: the steps wrap `URL.createObjectURL` and `HTMLAnchorElement.prototype.click` to capture the Blob and the `download` name, then read the Blob text.
- Screenshots: `tmp/shots/out/audit/eo/*.png`. Audit JSON: `tmp/shots/out/audit/eo/json/*.json`.

Data states used: clean data; `s1-review s2-authorize s3-blocked` (decision B, waiting on client, blocked D); closes started from the UI (WF-2020..2022); after a reset `s1-review s2-authorize meeting message` for Client 360; a reset for busy states; a reset with 2.5 s bots plus `s2-authorize` for a running card.

## Findings (most severe first)

1. **EC-31, major, function, owner employee-client360.** Steps: with clean data, on `/employee` press **Start close** on the Huron Valley HVAC portfolio row (its period becomes "Awaiting sign-off"); go back to `/employee`, click **Start month-end close** in the header, choose Huron Valley HVAC in the Client select, click **View client workflows**. Expected: Client 360 opens on the Workflows tab. Actual: URL is `/employee/clients/CL-002#workflows`, modal closed, selected tab "Overview". Probe `eo-probe/hash-nav.mjs` logs `pushState(/employee/clients/CL-002#workflows)` at 3644 ms while `location` was still `/employee`, then the first tab render "Overview". `useHashTab` in `app/employee/clients/[id]/page.tsx` reads the hash only in its lazy `useState` initialiser; the App Router pushes the URL after the new page has rendered, and `pushState` fires no `hashchange`. A hard load of the same URL does open Workflows (probe `hash.mjs`), and a manual `location.hash = "ledger"` switches tabs. Fix: in `useHashTab`, also read the hash in a mount effect (`useEffect(() => { const t = tabFromHash(); if (t) setTabState(t); }, [])`), which runs after Next has pushed the URL; or subscribe with `useSyncExternalStore`. EC-31 is the only in-app link that relies on this.
2. **EL-06, minor, changed, owner employee-command.** `app/employee/clients/page.tsx` line 102: `useState<ViewMode>("table")`; on load `Table view` has `aria-pressed="true"`. Checklist default is cards. DESIGN_SYSTEM §9 describes the Clients page as "a dense list", so this may be intended; it conflicts with §10 rule 1 (behaviour frozen). At 390 px the table shows only Client, Health and Cash before horizontal scrolling. Decide and either restore `"cards"` or update the checklist.
3. **Portfolio table columns, minor, changed, owner employee-command.** `PortfolioTable.tsx`: "Last activity" is `hidden @6xl:table-cell`, so at a 1440 px window the visible headers are `Client, Health, Cash, Revenue, Net income, Margin, Open work, Decisions, Waiting on client, Close, Actions` (at 1920 "Last activity" appears; with the Ask Grok panel docked it disappears again). Header labels also changed: "Revenue MTD" to "Revenue", "Net income MTD" to "Net income", "Open workflows" to "Open work" (the old names survive only as `title`). Amounts now round to whole dollars (exact value in `title`).
4. **EC-14..EC-21, minor, changed, owner employee-command.** The three lists became the "Open work" board (Needs you / Running / Waiting on client and blocked), as §9 asks. Every link works (see table). Information that moved into hover-only `title` tooltips, which touch and keyboard users cannot reach: the requesting bot and the policy on decision cards (old rows showed "from <bot>" and the policy line), and the driver on workflow cards (old rows showed a DriverBadge). Show them as text if they matter.
5. **Overview empty sections fold, minor, changed, owner employee-client360.** `OverviewTab.tsx` lines 301-307, 438-441: when two or more of Connections, Close periods, Upcoming meetings, Business changes are empty, their sections (headings included) are not rendered and one line reads "Nothing on file yet for upcoming meetings and business changes." Seen on CL-002 and CL-003. The checklist's per-section empty states ("No upcoming meetings / The client books calls from their Connect page.", "No changes reported / ...") no longer appear.
6. **Low-contrast text in Client 360, minor, accessibility, owner employee-client360.** audit-page at 1440/1024/390: Segmented counts on inactive options `#49504c` on `#0b0d0c` = 2.35:1 (Ledger, Payables, Bank feed, Workflows tabs; `Segmented.tsx` line 69 `text-ink-4`); Payables due hint "in 13d" `#49504c` on `#0f1211` = 2.27:1 (`PayablesTab.tsx` line 36). The same `text-ink-4` is used for "Not coded yet", "of $X" under a part-paid balance, vendor "None" and "Not on file". DESIGN_SYSTEM §10 rule 4 requires passing contrast. Use `text-ink-3` (or another token that reaches 4.5:1).
7. **Portfolio zero counts, minor, accessibility, owner employee-command.** `PortfolioTable.tsx` line 21: a zero in Open work / Decisions / Waiting on client is `text-ink-4`, measured `rgb(73,80,76)` on `rgb(15,18,17)` = 2.27:1.
8. **Toast covers the Messages composer's Send button, minor, layout, owner shell.** Client 360 #messages at 1440x900: after a send the toast (x 1060..1420, y 834..880) sits on the Send button (x 1308..1382, y 824..854); `elementFromPoint` at the button centre returns the toast for about 5 s (`c360-toast-overlap.png`, seen twice). The toast stack steps aside for the Ask Grok panel and the client tab bar but not for in-page composers. Enter still sends.
9. **Small touch targets on phones, minor, responsive, owner employee-client360.** At 390: copy buttons 24x24, Segmented options 24 px tall, the standalone text links "Workflow" (72x20) and "Open close workflow" (136x20), and on the Command Center the client link on workflow cards (146x16). They meet WCAG's 24 px minimum only partly; the audit threshold is 28 px.
10. **E3-27 and E3-62 moved, minor, changed, owner employee-client360.** Report "Export CSV" is now in each report card header (was in the summary strip); "Ask Grok to draft it" is in the Message modal body under "Not sure how to put it? Grok can write a first draft for you to edit." (was in the footer, violet outline). Both work. No change needed unless the old placement matters.

## Per-item results

### Command Center `/employee`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EC-01 | Button "Start month-end close" | Masthead actions, top right (primary, calendar icon) | pass | Click opens dialog "Start month-end close" (`cc-modal.png`). With GET /api/employee/command-center forced to 503 the page shows the error state and the button has `disabled=true`; after Try again `disabled=false`. |
| EC-02 | Button "Ask Grok" | Briefing panel header, right (ghost; icon dropped) | pass | `aside[aria-label="Grok assistant"]` opens; its textarea value is "What should I focus on first today?" and has focus; nothing is sent. |
| EC-03 | Button "Refresh briefing" | Briefing panel header (ghost; was secondary) | pass | Toast "Briefing refreshed"; header changed from "Generated 2m ago" to "Generated just now". With the POST delayed 3 s: `disabled=true`, `aria-busy=true`. |
| EC-04 | Links inside briefing bullets | Briefing rows (kit Markdown) | pass (forced data) | Simulated briefings contain no links, so the response was rewritten in the page. "[B] Kerrytown Coffee Roasters: see [the client](/employee/clients/CL-001) now" showed the class B badge and a link; clicking it went to /employee/clients/CL-001. "[external link](https://example.com/x)" rendered with `target=_blank`; `**bold**` rendered; the newline collapsed to a space (`cc-briefing-forced.png`). |
| EC-05 | LinkButton "AI Workforce" | Live handoff feed header | pass | Navigated to /employee/workforce. |
| EC-06 | Workflow links in the feed | Live handoff feed, right column | pass | "WF-2016" went to /employee/workflows/WF-2016; every event shows its client name; 15 linked events (keyboard order). |
| EC-07 | Tile "Decisions waiting" | Status strip, cell 1 | pass | Went to /employee/workflows (no hash). Sub copy shortened: "Needs your decision" / "Nothing needs you". |
| EC-08 | Tile "Active workflows" | Status strip, cell 4 (order now follows DESIGN_SYSTEM §9) | pass | Went to /employee/workflows. Sub "Across 3 clients". |
| EC-09 | Tile "Blocked" | Status strip, cell 2 | pass | Went to /employee/workflows. Sub "Stopped by class D" when 1, "No guardrail blocks" when 0; value in danger colour when above 0. |
| EC-10 | Tile "Waiting on clients" | Status strip, cell 3 | pass | Went to /employee/messages. Sub "Approve or explain". |
| EC-11 | Tile "Auto-completed today" | Status strip, cell 5 | pass | Went to /employee/workforce. |
| EC-12 | Tile "Hours saved (30d)" | Status strip, cell 6 | pass | Went to /employee/knowledge. Value "10.6h". |
| EC-13 | Tile "Automation rate" | Status strip, cell 7 | pass | Went to /employee/knowledge. Value "25%". |
| EC-14 | Client link per decision | Decision card in the "Needs you" lane of the "Open work" board (was a row in "Decisions waiting on you") | changed (place) | State s1-review + s3-blocked: "Kerrytown Coffee Roasters" on the "Verify bank details before paying Packline Supply Co." card went to /employee/clients/CL-001. |
| EC-15 | LinkButton "Open decision" | Decision card, bottom right (secondary; was primary) | changed (place) | "Review entry: Great Lakes..." card went to /employee/workflows/WF-2017; the class D card went to WF-2019. Requesting bot and policy now only in tooltips. |
| EC-16 | LinkButton "Browse workflows" | "Needs you" lane empty line, or the board's all-clear line (ghost) | changed (place) | Clean data shows "All clear. Nothing is waiting on you, no bot is mid-task, and nothing is held up." with Browse workflows; it went to /employee/workflows. |
| EC-17 | Blocked workflow title link | Workflow card in the "Waiting on client / blocked" lane (was the "Blocked work" card) | changed (place) | "Packline Supply Co. - PL-88417 - $1,136.50" went to /employee/workflows/WF-2019; the card shows the guardrail reason. |
| EC-18 | Blocked workflow client link | Same card | changed (place) | Went to /employee/clients/CL-001. |
| EC-19 | LinkButton "Resolve" | Same card (secondary) | changed (place) | Went to /employee/workflows/WF-2019. Shown for blocked, failed and paused workflows. |
| EC-20 | LinkButton "All workflows" | "Open work" section header (was the "In flight" header) | changed (place) | Went to /employee/workflows. |
| EC-21 | In-flight title link, client link, "Open" | Workflow card in the "Running" lane (running, queued) or the "Waiting on client / blocked" lane (awaiting client) | changed (place) | Mitten Coffee title went to WF-2018, client to CL-001, Open to WF-2018. A running card (2.5 s bots) wears the working border; `elementFromPoint` at the title hits the link and Open went to WF-2017 (`cc-running.png`). Driver now only in the time tooltip; stepper replaced by a segment bar with "4/8". |
| EC-22 | Portfolio row click | Client portfolio table (last section) | pass | Clicking the Revenue cell of Northside went to /employee/clients/CL-003. Rows have `tabindex=0`; Enter went to CL-001, Space to CL-002. |
| EC-23 | Client name link | Portfolio, first column | pass | "Huron Valley HVAC" went to /employee/clients/CL-002. |
| EC-24 | Button "Start close" | Portfolio, last column (ghost; icon dropped) | pass | Shown only for open periods; `title="Start the November 2026 close for Huron Valley HVAC"`. Toast "November 2026 close started for Huron Valley HVAC"; went to /employee/workflows/WF-2020; server lists WF-2020 month_end_close. With the POST delayed 3 s all three row buttons were disabled and the clicked one `aria-busy=true`. |
| EC-25 | LinkButton "Open" | Portfolio, last column | pass | After the CL-002 close started the row showed "Awaiting sign-off" and "Open"; it went to /employee/clients/CL-002. |
| EC-26 | LinkButton "All clients" | "Client portfolio" header | pass | Went to /employee/clients. |
| EC-27 | Modal "Start month-end close" | Overlay | pass | Escape, Cancel, the × button ("Close") and a backdrop mousedown each closed it (dialog count 0). While a start was in flight (3 s delay) ×, the select, Cancel and Start were disabled, Escape and backdrop were ignored, then it closed and navigated. |
| EC-28 | Select "Client" | Modal body | pass | Options "Kerrytown Coffee Roasters · November 2026 · Open", "Huron Valley HVAC · November 2026 · Awaiting sign-off", "Northside Dental Studio · November 2026 · Open"; default is the first open client; CL-003 stayed selected after Escape and reopen; disabled while busy. |
| EC-29 | Button "Cancel" | Modal footer | pass | Closes; disabled while busy. |
| EC-30 | Button "Start {period} close" | Modal footer | pass | Double-click on "Start November 2026 close" for Northside created one workflow, WF-2021 (server status); toast "November 2026 close started for Northside Dental Studio"; dialog closed; went to /employee/workflows/WF-2021. Disabled (`disabled=true`) when the selected period is not open. |
| EC-31 | LinkButton "View client workflows" | Warning callout in the modal | **fail** | Choosing Huron Valley (Awaiting sign-off) shows "November 2026 is awaiting sign-off for this client" and the link (href /employee/clients/CL-002#workflows). Clicking it closes the modal and the URL is /employee/clients/CL-002#workflows, but the selected tab is "Overview". Seen 4 times. See finding 1. |
| EC-32 | ErrorState "Try again" | Page body | pass | GET /api/employee/command-center forced to 503: "Something went wrong loading this / Simulated outage for the audit / Try again" (`cc-error.png`); after restoring, Try again loaded the page within 1.2 s. |

### Clients list `/employee/clients`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EL-01 | LinkButton "Command Center" | Masthead actions (secondary; icon dropped) | pass | Went to /employee. |
| EL-02 | Tile "Pending decisions" | Figure strip, cell 4 (the only linked tile) | pass | Went to /employee. The other three tiles are not links. |
| EL-03 | Search input | Toolbar, right | pass | `aria-label="Search clients by name, industry or owner"`, same placeholder. "dental" left Northside only and the health counts became All1 Good1 Watch0 At risk0; "maya" (owner) found Kerrytown; "ypsilanti" (city) found Huron Valley; "HVAC" found Huron Valley. |
| EL-04 | IconButton "Clear search" | Inside the input | pass | Present only while there is text; click emptied the field, restored 3 rows and removed itself. |
| EL-05 | Select in label "Sort" | Toolbar | pass | Options attention, name, cash, revenue with the same labels. Name: Huron, Kerrytown, Northside. Cash: $74,783, $74,673, $27,668. Revenue: $108,825, $102,500, $81,600. Attention: Kerrytown (2 decisions), Huron (1, Watch), Northside (1, Healthy). |
| EL-06 | Layout toggle "Card view" / "Table view" | Toolbar, right (group "Layout", `aria-pressed`, title tooltips, sr-only names) | changed (default) | Opens in Table view (`aria-pressed` true on Table). Checklist default is cards. Both views switch by click, Space and Enter (`list-cards.png`). See finding 2. |
| EL-07 | Tabs "Filter by health" | Toolbar, left | pass | All3 Good2 Watch1 At risk0; Watch showed Huron only; ArrowRight, End and Home move selection and focus. |
| EL-08 | Client card | Cards view grid | pass | Cards link to CL-001, CL-002, CL-003; clicking Northside went to /employee/clients/CL-003. |
| EL-09 | Table view rows | Table view (shared PortfolioRows) | pass | Cell click went to CL-002; name link to CL-003; "Open" to CL-002; "Start close" on Kerrytown gave toast "November 2026 close started for Kerrytown Coffee Roasters" and went to WF-2022. |
| EL-10 | Button "Clear filters" | "No clients match" empty state | pass | At risk showed "No clients have this health status right now." and Clear filters returned to All with 3 cards; sort and layout unchanged. "zzz" plus Good showed 'Nothing matches "zzz" with this health filter.'; Clear filters cleared both. |
| EL-11 | ErrorState "Try again" | Page body | pass | GET /api/employee/clients forced to 503 showed the error (`list-error.png`); Try again loaded the list within 1.2 s. |

### Client 360 `/employee/clients/[id]`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| E3-01 | LinkButton "All clients" | Masthead actions, first (ghost, arrow) | pass | Went to /employee/clients. Also shown in the error state next to Try again. |
| E3-02 | Button "Preview client view" | Masthead actions | pass | Opens the preview dialog. Absent while the client failed to load. |
| E3-03 | Button "Message client" | Masthead actions | pass | Opens "Message Maya Okafor". Absent while the client failed to load. |
| E3-04 | Button "Start month-end close" | Masthead actions (primary) | pass | `title="Start the November 2026 close"`, shown only while the period is open (gone once "In progress"). Double-click created one workflow, WF-2019 (server status); toast "November 2026 close started for Kerrytown Coffee Roasters"; went to /employee/workflows/WF-2019. With the POST delayed 3 s: `disabled=true`, `aria-busy=true`. No confirm dialog. |
| E3-05 | Tabs "Client sections" | Under the identity strip | pass | Overview, Ledger, Financials, Payables & receivables, Documents 7, Bank feed, Workflows 2, Memory 3, History, Messages. Each switch writes the hash (#ledger ...). ArrowRight, ArrowLeft, Home, End work. Hard load of #ledger or #workflows opens that tab; #nonsense opens Overview; setting `location.hash` switches tabs. |
| E3-06 | ErrorState "Try again" | Page body | pass | GET /api/employee/clients/CL-001 forced to 503: title "Client not available", All clients and Try again only (`c360-error.png`); retry loaded the client with 10 tabs. |
| E3-07 | Owner email link and copy button | Identity strip, Owner | pass | `mailto:maya@kerrytowncoffee.example`; copy put "maya@kerrytowncoffee.example" on the clipboard and the label changed to "Copied". |
| E3-08 | Owner phone link | Identity strip, Owner | pass | `tel:7345550142`. |
| E3-09 | Controller email, copy, phone | Identity strip, Controller | pass | `mailto:jordan.reyes@arborledger.example`; copy gave "jordan.reyes@arborledger.example"; `tel:7345550110`. Only the visible layout is focusable at 1440 and 390. |
| E3-10 | LinkButton "Open decision" | Overview, "Open approvals for this client" | pass | Went to /employee/workflows/WF-2017. Primary on the first employee approval only, secondary on later ones. |
| E3-11 | LinkButton "View workflow" | Same section, client approvals | pass | Mitten payment authorization went to WF-2018; the missing-document approval (no workflow) links to /employee/knowledge, as approvalHref specifies. Row shows "Waiting on client". |
| E3-12 | Button "Financials" | "Last six months" card header | pass | Switched to the Financials tab, hash #financials. |
| E3-13 | Link "Open close workflow" | Overview, "Close periods" | pass | After the November close started: "November 2026 · In progress · Not signed off yet · Open close workflow", link went to WF-2019. October and September rows (no workflow id) show no link. |
| E3-14 | LinkButton "Add to calendar" | Overview, "Upcoming meetings" | pass | Real click produced a browser download "MTG-0002.ics" (396 bytes, starts BEGIN:VCALENDAR) and the page stayed put (`eo-probe/download.mjs`). The API answers with `Content-Disposition: attachment`, which matters because the link is cross-origin. |
| E3-15 | Bar chart hover and arrow keys | Overview, "Last six months" | pass | Hover on the third column showed "Aug / Revenue $76.9k / Costs $64.8k / Net income $12.1k". Focus plus ArrowRight showed Jun, two more showed Aug, ArrowLeft showed Jul, Escape hid it. Legend Revenue, Costs, Net income. |
| E3-16 | Select "Period" | Ledger toolbar | pass | Default November 2026; options "All periods" plus six months newest first; changing it refetches. |
| E3-17 | Select "Account" | Ledger toolbar | pass | "All accounts" plus 37 "{code} {name}" options. 1500 with November produced the empty state below. |
| E3-18 | Segmented "Filter entries by status" | Ledger toolbar, "Status" | pass | All66 Posted65 Proposed1 Rejected0. Proposed left one Proposed row; Rejected showed "No entries with this status." and disabled Export. |
| E3-19 | Button "Export CSV" | Ledger toolbar, right | pass | File "ledger-CL-001-2026-11.csv", type text/csv; header exactly "Entry,Date,Period,Status,Memo,Source,Created by,Approved by,Account,Account name,Debit,Credit,Line memo"; 146 line rows for 66 entries; Created by "Accounting bot", Approved by raw ("Policy POL-A1 (RULE-001 v1)"). |
| E3-20 | Entry row click | Ledger table | pass | `aria-expanded` and selected state toggle; the detail row shows the journal lines; two rows open at once; Enter and Space on a focused row toggle it. |
| E3-21 | Link "Workflow" in a row | Ledger table, last cell | pass | With navigation blocked the row stayed `aria-expanded=false`; unblocked, it went to /employee/workflows/WF-2018. |
| E3-22 | Button "Show 75 more" | Under the ledger table | pass | All periods: "Showing 75 of 400 entries" and "Show 75 more"; click gave 150 rows. |
| E3-23 | Button "Clear filters" | Ledger empty state | pass | "No journal entries for this filter. Nothing is booked to 1500 Equipment in November 2026." Clear filters set period "", account "" and status All (75 rows). |
| E3-24 | ErrorState "Try again" | Ledger | pass | /ledger forced to 503 showed the error; retry showed 66 rows. |
| E3-25 | Segmented "Financial statement" | Financials toolbar | pass | Titles "Profit & loss · November 2026", "Balance sheet · as of Nov 30, 2026", "Cash flow · November 2026", "Trial balance · as of Nov 30, 2026". |
| E3-26 | Select "Period" / "As of the end of" | Financials toolbar, right | pass | Label switches with the view; October gave "Trial balance · as of Oct 31, 2026"; view and period survived switching to Overview and back. |
| E3-27 | Button "Export CSV" | Each report card header (was the summary strip) | changed (place) | pnl-CL-001-2026-11.csv header "Section,Code,Account,November 2026,October 2026", last row Net income; balance-sheet-CL-001-2026-11-30.csv "Section,Code,Account,As of 2026-11-30,Prior"; cash-flow-CL-001-2026-11.csv "Section,Code,Line,November 2026"; trial-balance-CL-001-2026-11-30.csv and -2026-10-31.csv "Code,Account,Type,Debit,Credit" ending with Total. |
| E3-28 | P&L line click | Financials, P&L table | pass | 4010 Wholesale Revenue (period October) opened Ledger (#ledger) with period 2026-10, account 4010, and "Lines on 4010 Wholesale Revenue are highlighted when you expand an entry." |
| E3-29 | Balance sheet line click | Financials, balance sheet table | pass | 1000 Operating Cash opened Ledger with All periods and account 1000. 13 clickable lines, none of them 3900. |
| E3-30 | ErrorState "Try again" (report) | Financials report card | pass | /reports/ forced to 503 showed the error and no Export; retry showed the figures and Export. |
| E3-31 | Segmented "Filter bills" | Payables, Bills header | pass | Open5 Paid72 All77; open sorted by due date ascending, Paid by due date descending (Nov 28, Nov 27 ...). |
| E3-32 | Link "Workflow" per bill | Bills table, last cell | pass | Went to /employee/workflows/WF-2018. |
| E3-33 | Segmented "Filter invoices" | Payables, Invoices header | pass | Unpaid8 Paid63 All71; unpaid sorted by days overdue (34, 9, then none). |
| E3-34 | Segmented "Filter documents" | Documents header | pass | All7, In progress2 (Extracted, In review), Processed5. |
| E3-35 | Document row click | Documents table | pass | Opens the drawer and marks the row selected; Enter on a focused row opens it too. |
| E3-36 | Drawer | Right side | pass | Title "mitten-green-coffee.pdf", subtitle "Invoice · uploaded Dec 1, 4:07 PM by Maya Okafor" (`c360-doc-drawer.png`). Escape, the × ("Close panel") and backdrop each close it. |
| E3-37 | LinkButton "Open workflow" | Drawer footer | pass | sunrise-bakehouse-sb-3310.pdf went to WF-2007 and the drawer closed. With workflow_id forced to null the footer reads "This document is not attached to a workflow." |
| E3-38 | "Open in new tab" and Source toggles | Drawer body | pass | Link `target=_blank` to /api/files/DOC-1007?token=..., which serves application/pdf inline. Source toggles flip `aria-expanded` and reveal "Remit To: Mitten Coffee Importers - Account ending 2210". |
| E3-39 | Search "Search bank transactions" | Bank feed toolbar | pass | "coffee" gave 19 rows with counts All19, Needs attention1, Matched18; typing reset the page size (120 shown before, 75 after clearing). |
| E3-40 | IconButton "Clear search" | Inside the bank search | pass | Present only with text; click emptied it and restored 75 rows. |
| E3-41 | Segmented "Filter transactions" | Bank feed toolbar | pass | All120, Needs attention4 (all Unmatched), Auto-categorized0, Matched116. |
| E3-42 | Button "Clear filters" | Bank feed empty state | pass | "zzzz" gave "No transactions match. Try another filter or search term."; Clear filters reset search and filter (75 rows). |
| E3-43 | Button "Show 45 more" | Under the bank table | pass | "Showing 75 of 120 transactions"; click showed 120. |
| E3-44 | Segmented "Filter workflows" | Workflows tab header | pass | CL-001 defaults to In progress (2) with Finished16 and All18; CL-002 (no workflows) defaults to All and shows "No workflows yet. A workflow starts when the client uploads a bill or when you start a month-end close." |
| E3-45 | Workflow title link | Workflows table | pass | Went to /employee/workflows/WF-2018. |
| E3-46 | LinkButton "Open" | Workflows table, last cell (ghost; was secondary) | pass | Went to /employee/workflows/WF-2017. |
| E3-47 | IconButton "Delete this note" | Memory notes list | pass | Opens the confirm dialog; disabled while a note is saving (POST delayed 3 s). |
| E3-48 | LinkButton "Knowledge & Learning" | Rules section header | pass | Went to /employee/knowledge. |
| E3-49 | LinkButton "Open Knowledge & Learning" | Rules empty state | pass (forced data) | Every demo client has at least one rule; with rules forced to [] the section read "No rules yet. When you correct a bot, ..." and the link went to /employee/knowledge. |
| E3-50 | Select "Kind" | "Teach the bots something" form | pass | Preference, Policy, Context with hints "How this client likes things done (tone, timing, channels).", "A client-specific accounting or approval rule of thumb.", "Background the bots should keep in mind."; disabled while saving; kept "context" after a save. |
| E3-51 | Textarea "Note" | Same form | pass | Counter "2/500 characters"; leaving it empty shows no error; submitting "ab" shows "Write a short note the bots can act on." with `aria-invalid=true`; 520 characters show "Keep it under 500 characters."; maxLength 550; Enter adds a line. |
| E3-52 | Button "Add to memory" | Same form | pass | Disabled when empty or blank. Double-click saved one note (MEM-0006 on the server); toast "Saved to client memory"; note cleared; list and tab count updated. |
| E3-53 | ConfirmDialog "Delete this memory note?" | Overlay | pass | Description quotes the note; focus on Cancel; Escape and Cancel keep the note. DELETE forced to 503: toast "Could not delete the note / Simulated outage for the audit" and the dialog stays open showing the message. Retry: toast "Note deleted from client memory", 3 notes on the server, tab "Memory 3". |
| E3-54 | Button "Ask Grok to summarize" | History header (icon dropped) | pass | Assistant prefill "Summarize what happened for Kerrytown Coffee Roasters this week.", not sent. |
| E3-55 | Workflow links in History | History feed | pass | 80 events; "WF-2018" went to /employee/workflows/WF-2018. |
| E3-56 | Message composer | Messages tab | pass | Placeholder "Write a message to Maya Okafor"; Shift+Enter adds a line; Enter sends. POST forced to 503: toast "Message not sent", draft kept. Then Enter: toast "Message sent to Maya Okafor", composer cleared, message in the thread. Enter on an empty or blank composer sends nothing. |
| E3-57 | Modal "Preview client view" | Overlay | pass | Description "Kerrytown Coffee Roasters · client portal Home"; light (paper) theme; the only interactive element is the modal's Close button (`c360-preview.png`); Escape, × and backdrop close it. |
| E3-58 | ErrorState "Try again" (preview) | Inside the preview | pass | /client-view forced to 503 showed the error; retry showed "Welcome back, Maya". |
| E3-59 | Modal "Message Maya Okafor" | Overlay | pass | Description "Kerrytown Coffee Roasters · appears in their Connect page straight away"; latest message quoted; Escape closes it; while sending (2.5 s delay) Escape is ignored and every button is disabled. |
| E3-60 | Textarea "Message" | Modal body | pass | Focused on open; hint "Plain English works best. Ctrl or Cmd + Enter sends."; 2,001 characters show "Keep it under 2,000 characters." and disable Send; Enter adds a line; Ctrl+Enter sends. |
| E3-61 | Button "Open full thread" | Modal footer, left | pass | Closes the modal and opens the Messages tab (#messages); the draft was still there on reopen. |
| E3-62 | Button "Ask Grok to draft it" | Modal body, under a helper line (was the footer; violet outline dropped) | changed (place) | Closes the modal; assistant prefill "Draft a short, friendly update for Maya Okafor at Kerrytown Coffee Roasters about " (trailing space kept). |
| E3-63 | Button "Send message" | Modal footer | pass | Disabled while empty. POST forced to 503: toast "Message not sent", modal open, draft kept. Success: toast "Message sent to Maya Okafor", modal closed, draft cleared, thread updated. Double-click sent one message (server count 1). |
| E3-64 | Button "Cancel" | Modal footer | pass | Closes the modal and keeps the draft; disabled while sending. |

## Careless-user checks

| check | result |
|---|---|
| Double-click primary actions | Start close (modal, Client 360 header): one workflow each. Add to memory: one note. Send message: one message. Refresh briefing and row Start close lock while running. |
| Escape in every dialog | Start-close modal, document drawer, preview modal, message modal, delete-note confirm: all close. Escape is ignored while a start or a send is running. |
| Submit forms empty | Memory form: Add disabled when empty or blank; "ab" blocked with an error. Message modal: Send disabled. Composer: Enter on empty or blank sends nothing. |
| Keyboard | Tab order on the Command Center: header action, seven tiles, Ask Grok, Refresh briefing, board links, AI Workforce, feed links, then the portfolio. Client 360: All clients, Preview, Message, Start close, contacts, then one tab stop for the tab list. No focus lands on hidden duplicate layouts. Arrow keys work on both tab lists and the chart; Enter and Space work on table rows and the layout toggle. |
| Reload on a deep link with a hash | Client 360 #ledger and #workflows open that tab; #nonsense falls back to Overview. Arriving through an in-app link with a hash does not work (EC-31). |
| Console | No console errors, page errors, failed requests or HTTP 4xx/5xx on any run, apart from the 503s I injected. |

## Objective audit (audit-page.mjs, widths 1440, 1024, 390)

| route | overflow | offscreen | clipped | contrast | type | a11y | small targets at 390 | console |
|---|---|---|---|---|---|---|---|---|
| /employee | 0 | 0 | 0 | 0 | 0 | 0 | 5 (inline links on cards and feed) | 0 |
| /employee/clients | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| /employee/clients/CL-001 (Overview) | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |
| #ledger | 0 | 0 | 0 | 1 (Segmented count 2.35:1) | 0 | 0 | 5 | 0 |
| #financials | 0 | 0 | 0 | 1, false positive (sr-only "View transactions") | 0 | 0 | 5 | 0 |
| #payables | 0 | 0 | 0 | 2 ("in 13d" 2.27:1, Segmented count 2.35:1) | 0 | 0 | 5 | 0 |
| #documents | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |
| #bank | 0 | 0 | 0 | 1 (Segmented count) | 0 | 0 | 4 | 0 |
| #workflows | 0 | 0 | 0 | 4 (3 false positives on sr-only stepper labels, 1 Segmented count) | 0 | 0 | 4 | 0 |
| #memory, #history, #messages | 0 | 0 | 0 | 0 | 0 | 0 | 3 to 5 | 0 |

Measured separately: portfolio zero counts 2.27:1 (finding 7). Visual review at 1440 and 390: no overlap or cut-off apart from the toast over the composer (finding 8); the portfolio table scrolls inside its own wrapper on phones, as before.

The backend `audit-employee-ops` (port 8043) was stopped after the audit.
