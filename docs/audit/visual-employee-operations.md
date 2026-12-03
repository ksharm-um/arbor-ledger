# Visual audit: employee operations (Command Center, Clients, Client 360, Workflows, workflow detail, employee shell)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Auditor: independent design review against `docs/DESIGN_SYSTEM.md`. No repository file was edited.

- Screenshots: `S = screenshots/audit/employee-ops-review/` (copied there from `.../out/audit/eo/`, which another agent also writes into; the copies are mine and unchanged).
- Objective audit JSON: `eo-json/*.json`.
- Private backend: port 8052, started under the name `audit-employee-ops-8052`. The name `audit-employee-ops` collided with another job (its pid file belonged to a `be.sh reset audit-employee-ops 8043` process, which killed my first server and wiped the shared data folder), so I used a distinct name. I stopped my server at the end and port 8052 is free. I did not run `stop audit-employee-ops` because that would kill the other job's server.
- States seeded (all on the private backend): clean data; close waiting on the client (created by the instant "Start month-end close" on Client 360); A = `s1-review s3-blocked s2-authorize close-signoff`; D = `s1-learning s3-review s2-declined close-done`; E = `s1-review s3-blocked close-signoff`; running (step delay 2.5 s, sample S2 in flight). Errors: unknown ids (WF-9999, CL-999) and an API on a dead port (8099).
- Widths: 1440, 1024, 390 for every route. The objective audit script ran on every route and tab at all three widths, plus with the palette, notifications and Ask Grok open.

## Verdict in one paragraph

This is now a normal-looking, professional dark operations app. The typeface is consistent (the script found no italics, no uppercase and no non-Geist text on any route), there is no overflow at any width, structure comes from hairlines and spacing, and the workflow decision page is well built. What lets it down is consistency and truthfulness between pages, not decoration. The Command Center's "Waiting on clients" figure contradicts the portfolio table and the "All clear… nothing is held up" line. The live handoff feed is truncated on almost every line. A blocked workflow shows two Retry buttons under a sentence saying bots cannot clear the block. Risk is shown in the amber and rose kept for whose move it is. The employee's own queue is named five different ways, and one tab calls the viewer "accountant". There are two different "Start month-end close" dialogs, and two more entry points start a close with no dialog at all. On a phone, the Client 360 tables push the amounts off screen. The weakest page is the Command Center: it is the landing page, and it has the data contradiction, the unreadable feed, and a focal problem (at 1440×900 the first "Open decision" button sits below the fold, under seven equal-weight stats and a briefing that repeats the same items).

## Objective audit results (all routes, 1440 / 1024 / 390)

| Route | overflow | offscreen | clipped | contrast | type | a11y | targets (390) | console |
|---|---|---|---|---|---|---|---|---|
| /employee (clean, A, palette/notifications/Grok open) | 0 | 0 | 0 | 0 | 0 | 0 | 3–6 | 0 |
| /employee/clients (table, card view) | 0 | 0 | 0 | 0 | 0 | 0 | 0–1 | 0 |
| /employee/clients/CL-001 #overview, #memory, #history, #messages, #documents | 0 | 0 | 0 | 0 | 0 | 0 | 3–5 | 0 |
| #ledger, #payables, #bank, #workflows | 0 | 0 | 0 | 1–2 | 0 | 0 | 4 | 0 |
| #financials | 0 | 0 | 0 | 1 (false positive) | 0 | 0 | 5 | 0 |
| /employee/workflows (needs, all) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /employee/workflows/WF-2017…2020 (review, block, waiting on client, sign-off) | 0 | 0 | 0 | 2–3 | 0 | 0 | 2–5 | 0 |

How I resolved each candidate:
- **Real.** Segmented filter counts `#49504c` on `#0b0d0c` = **2.35:1** at 11px (`components/employee/clients/Segmented.tsx:69`, `text-ink-4`): EO-16. Timeline filter counts **2.38:1** (`components/employee/workflows/TimelineCard.tsx:105`): EO-18. Highlighted journal line account code `#808983` on `#212817` = **4.2:1** (`components/domain/journal.tsx:94`): EO-30.
- **False positives.** Every BotFlow / stepper / guardrail-tile flag ("Accountant" 2.41, "Accounting" 3.28, "Upload" 1.57, "Class" 3.67) and the "View transactions" 1:1 in Financials are `sr-only` spans that the script measured. No visible text is affected.
- **Targets.** WF id links in the feed and history (50×16) are inline in a sentence, so WCAG 2.5.8 exempts them. Portfolio and Clients name links (≈169×18) sit inside a clickable row, so the row is the real target. The 24×24 copy buttons and 24 px segmented buttons pass AA (24 px) but miss the script's 28 px. The standalone controls that really are small are "Source" toggles 66×20 (`components/domain/documents.tsx`) and the workflow header's "All workflows" 104×20 and client link 163×20: EO-41.
- **Console.** Clean everywhere. The only errors were the expected 404s on WF-9999 / CL-999 and the connection-refused on the dead-port test.

---

## Employee shell (sidebar, top bar, command palette, notifications, Ask Grok, account menu, error pages)

Captured: `S/shell-palette-1440.png`, `S/shell-palette-search-1440.png`, `S/shell-palette-nomatch-1440.png`, `S/shell-palette-390.png`, `S/shell-notif-1440.png`, `S/shell-notif-390.png`, `S/shell-grok-1440.png`, `S/shell-grok-1024.png`, `S/shell-grok-390.png`, `S/shell-grok-answer-1440.png`, `S/shell-grok-wf-1440.png`, `S/shell-usermenu-1440.png`, `S/shell-mobilenav-390.png`, `S/err-cmd-down-1440.png`, `S/err-wfl-down-1440.png`, `S/err-c360-down-1440.png`, `S/err-wf404-1440.png`, `S/err-cl404-1440.png`, `S/load-*.png`.

Good:
- The sidebar is grouped (Operate / Fleet / Firm). The active item gets a lime left bar on a raised fill. The amber count on Workflows matches the Command Center. The footer key-value strip (period, AI mode, date) is quiet and correct.
- The palette is conventional cmdk. The empty state is a "Go to" list, results are grouped (Clients / Workflows / Bills) with mono ids on the right, there are keyboard hints in the footer and a plain "No results" sentence. At 390 it becomes a near-full-width sheet with a Close button.
- The notifications popover is a readable timeline with a "New" marker and a link to the full feed.
- Ask Grok docks at 1440 and the content column reflows (stat strip 3+4, cards still fit). At 1024 and 390 it overlays. The answer shows the tool lookup line and follow-up chips.
- The API-unreachable screen is calm and useful. Not-found pages keep the shell and offer a way back.

Problems:
- Palette subtitles leak raw backend enums: "WF-2017 - Kerrytown Coffee Roasters - **awaiting_client**" (`S/shell-palette-search-1440.png`). The string is built in `backend/app/views.py:371` and rendered verbatim by `components/shell/GlobalSearch.tsx:350`. AI mode is named three ways: "Simulated (no API key)" (sidebar), "Simulated: no API key" (Grok footer), "Simulated (offline)" (Grok answer). EO-38.
- The API-down screen tells you to start the backend on `--port 8000` while the address it shows is `http://127.0.0.1:8099` (`S/err-cmd-down-1440.png`). EO-40.
- Not-found (`S/err-wf404-1440.png`, `S/err-cl404-1440.png`) is a full-width danger-tinted card with the icon in a tinted rounded square and a "Try again" button that cannot help a 404. On the workflow 404 the real way out, "Back to all workflows", is a second centred button outside the card. A missing record is not "blocked" (danger). EO-31 (kit `ErrorState`).
- ConfirmDialog in danger tone puts its warning icon inside a tinted rounded square (`components/ui/overlay.tsx:423`; `S/dlg-je-reject-1440.png`, `S/dlg-cancel-1440.png`), one of the "tells" section 1 bans. EO-27.
- Every primary button in the console theme has a lime outer glow (`--btn-shadow` in `app/globals.css:279`: `0 6px 24px -8px rgb(195 242 81 / .45)`). It is decorative neon on "Start month-end close", "Approve as proposed", "Open decision" and so on. EO-34.
- Every page eyebrow ("■ November 2026", "■ Client 360") starts with the lime status square, the same mark the status grammar uses for "the machine has it". It is decoration that reads as a status (`components/ui/page-header.tsx:25`, `components/fx/layout.tsx:93`). EO-35, EO-36.
- Clickable table rows show keyboard focus as a single lime line along the top edge. The 2px outline is clipped by the table wrapper (`S/focus-row-1440.png`). EO-33.
- Kit Tabs overflow on a phone with no hint: Client 360 shows 3½ of 10 tabs cut mid-word ("Payables & rece", `S/c360-E-390-top.png`), and the Workflows queue shows "Waiting on cli" (`S/wfl-needs-390.png`). Bank feed's segmented filter runs off the edge the same way (`S/c360-E-bank-390.png`). EO-32.

## Command Center `/employee`

Captured: clean `S/cmd-clean-1440.png`, `S/cmd-clean-1024.png`, `S/cmd-clean-390.png`. Close waiting on the client: `S/cmd-closewait-1440.png`, `S/cmd-lanes-zoom.png`. State A: `S/cmd-work-1440.png`, `S/cmd-work-1024.png` (+ `-s0/-s1`), `S/cmd-work-390.png` (+ `-s0..s2`), `S/cmd-feed-zoom.png`. State D: `S/cmd-D-1440.png`. Running: `S/cmd-running-1440.png`. Start-close dialog: `S/modal-close-cmd-1440.png`, `S/modal-close-cmd-390.png`.

Good:
- One ruled stat strip, not seven cards. Non-zero "needs you" figures take their whose-move colour (3 amber, 1 rose, 1 blue) and zeros go dim. The figures roll and are accessible (`role="img" aria-label="3"`).
- The briefing is a plain panel: actor tile, one bold headline ("3 decisions need you; 1 workflow blocked."), short rows with guardrail tiles.
- The three lanes work. An empty lane is a single dim line, an all-empty board is a single "All clear" line, and a running card has the light on its top border (`S/cmd-running-1440.png`).
- The portfolio table is dense with mono right-aligned money, and decisions / waiting-on-client counts are coloured by whose move.

Problems:
- **Numbers contradict each other.** On clean data the strip says "Waiting on clients **0**" and the board says "All clear. Nothing is waiting on you, no bot is mid-task, and nothing is held up." In the same view the portfolio row for Kerrytown says "Waiting on client **1**": the open receipt request APR-0029. The same pattern holds in every state: 1 vs 2 with the close waiting, 0 vs 1 in state D. The strip counts workflows awaiting the client, the column counts client to-dos, and the labels are identical. Verified from the DOM text. EO-01 (major).
- **The live handoff feed is unreadable.** I counted 28 single-line ellipses in one view: "Close package ready for sign-off: …", "Ran close checks: 9 pass, 1 warn, …", "Proposed adjusting entry JE-0051…". The detail line is used up by the same client name on every row ("Kerrytown Coffee Roasters · 3 varianc…"). The tool chip and the WF id then wrap onto extra lines, so each event is four lines tall and carries one truncated sentence. A React Bits GradualBlur smears the last visible event, and in a still frame it looks like a rendering fault (`S/cmd-feed-zoom.png`, `S/cmd-work-1440.png`, `S/cmd-D-1440.png`). `HandoffFeed.tsx` passes `compact` + `showClient` into the 320 px column, and `compact` truncates titles to one line (`components/domain/activity-feed.tsx:257`). EO-02 (major).
- **Focus.** At 1440×900 the first "Open decision" button sits around y=930, below the fold. Above it are seven equal-weight stats and a briefing that lists the same three decisions. On a phone the decision cards start about 1300 px down (`S/cmd-work-390-s0.png`, `S/cmd-work-390-s1.png`). EO-42.
- Stat links do not land where the number is: "Waiting on clients" opens **Messages**, and "Decisions waiting", "Blocked" and "Active workflows" all open `/employee/workflows` on its default tab. The Workflows page supports `#client`, `#needs` and `#all` (`components/employee/command/CommandStats.tsx:37-85`). EO-09.
- "Active workflows **1** · Across **3** clients" (`S/cmd-running-1440.png`) and "0 · Across 3 clients" on clean data. The sub-line uses the total client count (`CommandStats.tsx`: `` `Across ${stats.clients} client…` ``). EO-10.
- Decision cards show backend-joined reasons with stray punctuation: "$8,450.00 is at or above the $2,500.00 capitalization threshold but is proposed as an expense.**;** No approved rule…" (`S/cmd-work-1440.png`). The workflow page already splits these with `splitReasons`. The root cause is `backend/app/tool_handlers.py:504`. EO-14.
- Two "Ask Grok" buttons on one screen (top bar + briefing header). The briefing one has no icon while its neighbour "Refresh briefing" has one. EO-39.
- The portfolio row action mixes "Open →" (navigation) and "Start close". "Start close" starts a month-end close **immediately**, and so does the Client 360 header button (`helpers.ts:47-63` `useStartClose`), while the page header's identically worded button opens a dialog. EO-13.
- The portfolio table on a phone shows Client / Health / Cash, and the other eight columns sit behind an unhinted sideways scroll (1093 px inside 348 px). EO-12 (shared with Clients).

## Clients `/employee/clients`

Captured: `S/clients-1440.png`, `S/clients-1024.png`, `S/clients-390.png`, `S/clients-E-1440.png`, `S/clients-E-390.png`, card view `S/clients-grid-1440.png`, `S/clients-grid-390.png`, no match `S/clients-nomatch-1440.png`, `S/clients-work-1440.png`.

Good: a real list page. Four-figure strip, health filter tabs with counts, search, sort select, a cards / table toggle with accessible names, the same dense table as the Command Center, a footnote "Showing 3 of 3 clients…", a clean card view and a sensible "No clients match" state.

Problems:
- The only header action is a "Command Center" button, which duplicates the sidebar and looks like a page action that isn't one. The strip says "Pending decisions 3 · **Waiting on an accountant**" to the accountant. The filter says "Good" while every row says "Healthy" (`app/employee/clients/page.tsx:145, 179, 202`). EO-11.
- Phone: as on the Command Center, 8 of 11 columns are hidden behind an unhinted sideways scroll (`S/clients-E-390.png`), while Workflows switches to cards on a phone and this page already has a card view. EO-12.

## Client 360 `/employee/clients/CL-001` (ten tabs)

Captured at 1440: `S/c360-overview-1440.png`, `S/c360-overview-work-1440.png` (+ slices), `S/c360-ledger-1440.png`, `S/c360-ledger-top-1440.png`, `S/c360-ledger-expand-1440.png`, `S/c360-financials-1440.png`, `S/c360-fin-bs-1440.png`, `S/c360-fin-cf-1440.png`, `S/c360-fin-tb-1440.png`, `S/c360-payables-1440.png`, `S/c360-E-payables-1440.png`, `S/c360-documents-1440.png`, `S/c360-E-documents-1440.png`, `S/c360-doc-drawer-1440.png`, `S/c360-bank-1440.png`, `S/c360-bank-top-1440.png`, `S/c360-workflows-1440.png`, `S/c360-workflows-work-1440.png`, `S/c360-memory-1440.png`, `S/c360-E-memory-1440.png`, `S/c360-history-1440.png`, `S/c360-E-history-1440.png`, `S/c360-messages-1440.png`, `S/c360-E-messages-1440.png`. At 1024: overview, ledger, financials, workflows, bank (`S/c360-*-1024.png`). At 390: all ten (`S/c360-*-390.png`), `S/c360-E-390-top.png`, `S/c360-E-ledger-390.png`, `S/c360-E-bank-390.png`. Modals: `S/c360-preview-modal-1440.png`, `S/c360-preview-E-1440.png`, `S/c360-preview-E-390.png`, `S/c360-message-modal-1440.png`, `S/c360-msg-E-1440.png`. Not found: `S/err-cl404-1440.png`.

Good:
- The identity strip is a ruled key-value grid with copy buttons, and tabs are mirrored in the URL hash.
- The Overview has a two-row stat strip, open approvals as decision rows (one primary "Open decision", the rest secondary), the six-month chart beside "In plain English" with the key figure in medium weight, and then ruled sections.
- The Ledger has expandable entries. Financials follows the statement pattern with codes in mono and drill-down.
- Payables shows aging, a ruled bills table with "in 3d" hints and "Workflow ↗" links.
- History is the best timeline in the product: full width, so nothing is truncated (`S/c360-E-history-1440.png`).
- Memory reads rules as sentences ("When a bill from **Mitten Coffee Importers** arrives, book it to **5010 Green Coffee**").
- Messages is a proper transcript with day separators and a composer, and the preview modal shows the client's light Home inside the dark portal.

Problems:
- **Workflows tab, wrong person and two statuses per row.** The progress cell says "Step 6 of 8 · Sign-off **Waiting on accountant**" to the accountant, because the stepper is rendered without `viewer="employee"` (`components/employee/clients/tabs/WorkflowsTab.tsx:87`). The status cell then stacks two markers, "Needs your review" + "Medium risk" (amber + amber), or "Waiting on client" (blue) + "Medium risk" (amber) (`S/c360-workflows-work-1440.png`). EO-04 (major).
- **Phone tables hide the money.** Ledger at 390 shows Date / Entry / Memo, with the memo cut by the card edge and the amounts off canvas. On Bank feed the 14 rem description column pushes Amount out, so only stray "−" signs peek at the right edge (`S/c360-E-ledger-390.png`, `S/c360-E-bank-390.png`). Payables and the variance table behave the same way. EO-07 (major).
- The open approvals rows repeat the ".;" joined summary and list policies as one run-on line ("POL-B1 Capitalization threshold ($2,500.00); POL-B2 New vendor or no matching rule; POL-A1 Routine…") (`S/c360-overview-work-1440-s1.png`). EO-15.
- Segmented filter counts at 2.35:1 (above). EO-16.
- The "All clients" back link sits inside the header's action group (far right at 1440). On a phone it wraps into the button rows: "All clients" + "Preview client view" on one line, "Message client" alone on the next (`S/c360-E-390-top.png`). Workflow detail puts its back link above the title, which is the convention. EO-17.
- The stat strip colours deltas green/red ("−15.8%", "−8.6 pts" in danger red; `S/c360-overview-work-1440-s0.png`), a fifth colour meaning on top of whose move it is (kit `DeltaMark`, `components/ui/stat.tsx:40-41`). EO-28.

## Workflows `/employee/workflows`

Captured: `S/wfl-closewait-1440.png` (Needs me, empty), `S/wfl-all-1440.png`, `S/wfl-all-1024.png`, `S/wfl-all-390.png` (+ slices), `S/wfl-client-1440.png`, `S/wfl-needs-390.png`, `S/wfl-needs-work-1440.png`, `S/wfl-needs-work-390.png`, `S/wfl-all-work-1440.png`, `S/wfl-running-1440.png`, `S/wfl-stagezoom.png`, `S/focus-row-1440.png`, `S/hover-wfl-1440.png`, `S/modal-close-wfl-1440.png`.

Good: queue tabs with counts, a type segmented control, a client select and search on one toolbar, "N of M workflows" right-aligned, and a table with mono ids, a stage bar, a whose-move status and relative times. It turns into a clean card list at 1024 and below. The blocked row carries its reason in danger text under the title, and the empty "Nothing needs you right now" state is compact with a way out.

Problems:
- **The other "Start month-end close".** This page's dialog (`components/employee/workflows/StartCloseModal.tsx`) is a different component from the Command Center's (`components/employee/command/StartCloseModal.tsx`). It has a separate period select and different copy ("Fires the month-end close routine…" vs "Kicks off the close routine…"). It also defaults to a client whose close is already running, so it opens on an info callout and a primary "Open the close in progress" instead of starting anything (`S/modal-close-both-s.png`). EO-06 (major).
- Completed rows show eight grey segments that are nearly the same grey as the pending segments of live rows, so a finished workflow reads as "not started". Their stage label is "Wrap-up" (`S/wfl-stagezoom.png`). EO-23.
- A boxed "Simulated" badge sits on every row (20 identical boxes in one column) and in every workflow header. Boxed badges are meant for the few things that must stand out (`DriverBadge`, shared). EO-37.
- Naming: this page's tab is "**Needs me**", its status is "Needs you", Client 360 says "Needs your review", the decision says "Needs your decision" and the step says "Waiting on you". EO-08.

## Workflow detail `/employee/workflows/[id]`

Captured:
- Journal entry review (B): `S/wf-2017-1440.png` (+ slices), `S/wf-2017-1024.png`, `S/wf-2017-390.png`, `S/wf-2017-390-mid.png`, `S/wf-2017-scrolled-1440.png`.
- Bank-change block (D): `S/wf-2018-1440.png` (+ slices), `S/wf-2018-390.png` (+ slices).
- Payment waiting on the client: `S/wf-2019-1440.png`, `S/wf-2019-390.png`, `S/dlg-approve-1440.png` (WF-2018 after approval).
- Close waiting on the client: `S/wf-close-waitclient-1440.png`, `-1024.png`, `-390.png` (+ slices).
- Close sign-off: `S/wf-2020-1440.png` (+ slices), `S/wf-2019-390-mid.png`.
- Learning rule, flagged review, declined, closed: `S/wfD-2017-1440.png`, `S/wfD-2018-1440.png`, `S/wfD-2019-1440.png`, `S/wfD-2020-1440.png` (+ slices).
- Running: `S/wf-running-1440.png`.
- Dialogs: `S/dlg-je-reject-1440.png`, `S/dlg-je-return-1440.png`, `S/dlg-je-correct-1440.png`, `S/dlg-cancel-1440.png`, `S/dlg-bank-verify-1440.png`, `S/dlg-bank-verify-390.png`, `S/dlg-bank-reject-1440.png`, `S/dlg-close-signoff-1440.png`, `S/dlg-close-return-1440.png`, `S/wf-redirect-1440.png`.
- Not found: `S/err-wf404-1440.png`.

Good:
- The page has a clear focal object. The decision package has a class tile, policy, "Needs your decision" in amber and the amount large. Evidence and proposal come in ruled two-column blocks, and the actions sit together in a sticky bar with one primary.
- The bank-change panel matches the spec, with "•••• 4471 Verified" against "•••• 9026 Does not match" set large, and the injected instruction is quoted verbatim.
- The close sign-off package is strong: reconciliation figures, a checklist, exceptions, a variance table and adjusting entries as journal cards.
- Confirmations are ordinary dialogs with required notes where the audit trail needs one, and on a phone they become bottom sheets with full-width buttons.
- When running, the step tile is lit, there is a working row with a timer, and a scan line passes over the document.
- Completed and rejected workflows get a calm outcome block with a decision history.

Problems:
- **Blocked: two Retry buttons and a contradiction.** The header has Refresh / **Retry** / Cancel, and the status line ends in a second **Retry**. The decision package below says "Bots cannot clear this block" (`S/wf-2018-1440-s0.png`). On a phone the two Retry buttons are 300 px apart (`S/wf-2018-390-s0.png`). `WorkflowHeader.tsx:294-298` and `NowLine` lines 131-133 / 176-178. EO-03 (major).
- Risk in the status colours: the header always shows an amber "Medium risk" or rose "High risk" marker, including beside a blue "Waiting on Kerrytown Coffee Roasters" (`S/wf-2019-1440.png`) and after the block is cleared (`S/wfD-2018-1440-s0.png`). `components/domain/chips.tsx:240-243`. EO-05 (major).
- The blocked reason is said three or four times on one page: the status line, the package's lead paragraph, the timeline, and the Command Center card. "Instructions aimed at the AI were found" appears in the package flags and again as a callout in Evidence. EO-26.
- Inconsistent confirmation. "Approve as proposed" (journal entry) and "Approve and publish" (learning rule) act on the first click: my capture approved WF-2018 instantly and the toast appeared (`S/dlg-approve-1440.png`). The bank-change and sign-off primaries open a confirmation. Behaviour is frozen by section 10, so this is recorded for a decision, not as a defect of the rebuild. EO-19.
- The correction panel stacks two action rows. The panel has "Save correction and approve" + "Cancel" + a "Close" ×, and the sticky bar still shows Reject / Return to bot / Correct (pressed) / Approve as proposed, 10 px below (`S/dlg-je-correct-1440.png`). That gives three ways to close the panel. EO-20.
- Labels use a spaced hyphen as a dash: "Could not verify - reject payment", "Verified by phone - update bank details", "Verified - update bank details". EO-21.
- The closed close says "Posted 7 entries · 4 entries proposed for sign-off" after sign-off (`S/wfD-2020-1440-s0.png`). EO-22.
- The steps rail scrolls to the current step with no edge fade. At 1024 the first step is cut mid-word ("load", "ent", "at-lakes-", `S/wf-2017-1024.png`), and at 390 the right edge shows "Re… Co…". EO-24.
- On a phone the sticky decision bar wraps into two ragged right-aligned rows (Reject + Return to bot / Correct + Approve as proposed, `S/wf-2017-390-mid.png`). The dialogs on the same page stack full-width, which is better. EO-25.
- Timeline filter counts at 2.38:1, and the highlighted journal line code at 4.2:1 (above). EO-18, EO-30.
- The variance table colours changes green/red by favourability ("+$8,734.00" in danger red; `S/wf-2020-1440-s1.png`), `components/domain/close.tsx:142`. EO-29.
- Small standalone targets at 390: "All workflows" 104×20, the header client link 163×20, and "Source" toggles 66×20. EO-41.

## Backend data and copy (no frontend owner; listed so the owner sees them)

- Event timestamps are wall-clock ("Posted Dec 1, 4:03 PM", "Uploaded Dec 1, 4:14 PM"), while the app's date is fixed at "Mon, Nov 30, 2026" in the sidebar and the Command Center header. A November close shows entries posted in December.
- Titles carry ISO dates ("Receipt needed: $148.00 on 2026-11-24", "What was this $1,840.00 payment on 2026-11-24?") while the UI elsewhere says "Nov 24".
- `backend/app/tool_handlers.py:504` joins sentence reasons with "; ", which produces ".;" in every summary and timeline detail. EO-14 and EO-15 cover the frontend side.

## Findings index

| id | sev | owner | one line |
|---|---|---|---|
| EO-01 | major | employee-command | "Waiting on clients" stat and "All clear… nothing is held up" contradict the portfolio "Waiting on client" column |
| EO-02 | major | employee-command | Live handoff feed: 28 truncated lines, repeated client name, smeared last row |
| EO-03 | major | employee-workflows | Blocked workflow shows Retry twice while saying bots cannot clear the block |
| EO-04 | major | employee-client360 | Workflows tab says "Waiting on accountant" to the accountant; two status markers per row |
| EO-05 | major | shared | Risk chips use amber/rose, the whose-move colours |
| EO-06 | major | employee-workflows | Second, different "Start month-end close" dialog |
| EO-07 | major | employee-client360 | Phone: ledger/bank/payables tables push amounts off screen |
| EO-08 | minor | shared | Employee's move named five ways ("Needs your review" outlier in StatusChip) |
| EO-09 | minor | employee-command | Stat links don't deep-link; "Waiting on clients" opens Messages |
| EO-10 | minor | employee-command | "Active workflows 1 · Across 3 clients" uses total clients |
| EO-11 | minor | employee-command | Clients page: pointless "Command Center" header button; "Waiting on an accountant"; "Good" vs "Healthy" |
| EO-12 | minor | employee-command | Clients/portfolio table on phone: 8 of 11 columns behind unhinted scroll |
| EO-13 | minor | employee-command | "Start close" row action and Client 360 button start a close with no dialog |
| EO-14 | minor | employee-command | Decision cards show ".;" joined reasons |
| EO-15 | minor | employee-client360 | Open approvals show ".;" summary and run-on policy line |
| EO-16 | minor | employee-client360 | Segmented counts 2.35:1 |
| EO-17 | minor | employee-client360 | Back link in the action group; ragged header buttons on phone |
| EO-18 | minor | employee-workflows | Timeline filter counts 2.38:1 |
| EO-19 | minor | employee-workflows | One-click approve vs confirmed approve, by decision type |
| EO-20 | minor | employee-workflows | Correction panel adds a second action row |
| EO-21 | minor | employee-workflows | Spaced hyphens as dashes in button labels |
| EO-22 | minor | employee-workflows | Closed close outcome: stale "4 entries proposed for sign-off" |
| EO-23 | minor | employee-workflows | Completed stage bar looks empty; "Wrap-up" label |
| EO-24 | minor | employee-workflows | Steps rail clipped at the edge with no fade |
| EO-25 | minor | employee-workflows | Sticky decision bar wraps raggedly on phone |
| EO-26 | minor | employee-workflows | Same blocked sentence 3–4 times on one page |
| EO-27 | minor | kit | ConfirmDialog icon in a tinted square |
| EO-28 | minor | kit | DeltaMark colours good/bad green/red |
| EO-29 | minor | shared | Variance change column green/red |
| EO-30 | minor | shared | Highlighted journal line code 4.2:1 |
| EO-31 | minor | kit | ErrorState for not found: danger card, icon tile, useless "Try again" |
| EO-32 | minor | kit | Tabs overflow on phone with no affordance |
| EO-33 | minor | kit | Row focus ring clipped to a top line |
| EO-34 | minor | kit | Lime glow on every primary button |
| EO-35 | minor | kit | Lime status square before every PageHeader eyebrow |
| EO-36 | minor | shared | Lime status square before every Masthead eyebrow |
| EO-37 | minor | shared | Boxed "Simulated" badge on every row and header |
| EO-38 | minor | shell | Palette shows raw "awaiting_client"; AI mode named three ways |
| EO-39 | minor | employee-command | Two "Ask Grok" buttons on the Command Center |
| EO-40 | minor | shell | API-down screen suggests port 8000 for an API on 8099 |
| EO-41 | minor | shared | "Source" toggles 66×20 at 390 (plus workflow header links 20 px tall) |
| EO-42 | minor | employee-command | Decisions start below the fold under seven stats and a repeating briefing |
