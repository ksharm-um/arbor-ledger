# Final verification: shared S1–S9, shell-kit K1–K4, client-pages C1–C3, employee-pages E1–E8

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Independent re-test, 2026-12-01. I edited nothing in the repository.

- Frontend: the running dev server on :3000. Data: my private backend `finish-verify` on :8095 (driver `sim`, no API key). Every probe I wrote blocks requests to :8000, and the audit and shot tools were given `--api http://127.0.0.1:8095` literally. The backend is stopped and :8095 is free.
- States, in order:
  1. `message` on fresh data, for E6.
  2. `reset` then `s1-review s2-authorize s3-blocked close-explain message`: WF-2017 awaiting the employee, WF-2018 awaiting the client, WF-2019 blocked (class D), WF-2020 awaiting the client. This is the audit state. Every audit, ISO sweep, C3 capture and the final look ran in it.
  3. After that, on purpose: E1 started WF-2021 (Huron Valley close, later signed off to test LedgerCards). Accounting was paused and WF-2022 started (Northside close) to get a step that can be redirected (E3). Kerrytown's close (WF-2020) was explained by the client and advanced to sign-off (S4 / S5 / S8 on the real exceptions and variances).
- Probes live in `shots/fv/`. Captures are in `screenshots/finish/fv-*.png`. Audit JSON is in `fv-audit/` (the brief's routes) and `fv-audit-extra/` (25 more tab and hash routes).

Static checks on the whole frontend:

- `tsc --noEmit` (non-incremental): 0 errors.
- `eslint src`: 0 problems.
- Stock palette grep: hits only in vendor header comments that record upstream classes.
- `italic|uppercase|font-display|font-serif|Sparkles`: hits only in vendored components and `/design` pages, plus a doc comment in `ui/markdown.tsx`. ThoughtLine's sparkle is not reachable: its default glyph is `dot`, and GrokAssistant passes `none`.
- `placeholder:text-ink-4`: 0 hits.

## Verdicts

| id | status | evidence |
|---|---|---|
| S1 | resolved | I measured the computed `::placeholder` colour against the field's real background. Dark: "Find a client", "Message Maya at Kerrytown Coffee Roasters" and "Write a message to Maya Okafor" are #808983 on #0b0d0c, 5.41:1. The Ask Grok composer is also 5.41:1. Cmd-K "Search clients, workflows, bills…" is 4.82:1 on #171b19. Light: "Ask a question or leave a note for Jordan", the client Ask Grok composer and "Search file name or vendor" are #666a67 on #fff, 5.49:1. `/design/vendor/registry` (PromptInput, ActionSearchBar, CommandInput) measures 4.82–5.49:1 in both schemes. |
| S2 | resolved | Message headers and the ruled "Summary" / "Status update" lines read "Client Relations bot  Grok" / "Cash Operations bot  Grok" in quiet ink-3 with no box. Checked on /employee/messages and /client/connect (fv-s2-thread-top-1440.png, fv-c3-connect-1440.png). |
| S3 | resolved | The heads read Account / "Nov 30, 2026" / "Oct 31, 2026" / Change on client #balance-sheet and on Client 360 Financials. The caption reads "Balance sheet as of Nov 30, 2026, compared with Oct 31, 2026". The prior date matches the backend (`period_bounds(prev_period(...))`). The change % is ink-3 at opacity 1: 5.49:1 light, 5.22:1 dark. At 390 every statement line button is 28px tall (48px when the name wraps); rows stay 32px. |
| S4 | resolved | 390: the WF-2021 sign-off, the WF-2021 completed LedgerCards card and the WF-2020 sign-off each show the two-line list. The list is 348px in a 348px box with 0 items past the edge. Rows read "Prior $15,240.00 · Change +$8,734.00 · +57.3%" or "No change". Flagged rows keep the tint and left rule (fv-s4-WF-2021-390.png, fv-wf2020-signoff-390-b.png). 1440: the original table, 774px in a 774px container. |
| S5 | resolved | 390: eight expanded entries in the Client 360 ledger are each 314px in a 314px box, with Debit and Credit in view and Memo hidden by container width. JE-00516 on WF-2021 (Cr 1590 Accumulated Depreciation) and all four WF-2020 entries are 306/306. 1440: code and name sit on one line and credits are indented, as before (fv-e8-c360-ledger-1440.png). |
| S6 | resolved | Tile 03 reads "Document Intelligence · Idle · Intake & extraction". The API's `/bots` role is "Intake & extraction"; lib/bots still says "Extraction & evidence", and the tile no longer uses it. |
| S7 | resolved | Driver cells show "Simulation". Their title is "Simulation. A scripted stand-in with no model, …" and screen readers hear "Driver: Simulation". This holds on /employee/workflows (20 rows), the WF headers ("WF-2017 · Bill to Pay · Simulation") and the Client 360 #workflows tab at 1440 and 390. One caveat: the engineer said the /design/domain-a specimens read the new names. That is true for DriverBadge only. The AiModeBadge specimens still show the stale fixture labels (see new problems). |
| S8 | resolved | I scanned the text nodes, titles and aria-labels of every portal route and the drawers for ISO dates. None come from domain components. The feed reads "Nov 24 - ACH DEBIT LAKESHORE EQUIP LEASING" and "…due Dec 14", with WF ids unchanged. The exception reads "TXN-00261 on Nov 20 matches TXN-00255 on Nov 19". JournalEntryTable memos read "(Nov 8 to Nov 21)". Checklist, variance comments and extraction text are readable. The one remaining surface is an employee file, not a domain component; see E8. |
| S9 | resolved | FRONTEND_FX_AGENTIC.md documents `FleetBot.role` and `name` and the workforce hand-over. FRONTEND_KIT_DOMAIN.md documents the readableText convention, DriverBadge / AiModeBadge with lib/drivers, the dated balance-sheet columns, VarianceTable's two forms and JournalEntryTable's memos. FRONTEND_SHELL.md documents AskGrokButton's props. |
| K1 | resolved | Direct loads at 390, sampled at 150 ms, 400 ms, 1 s and 3 s: the selected tab was fully clear of the fade and chevron on all 6 Connect hashes, Finances #ar, #ap, #cash-flow and #balance-sheet, Client 360 #memory, #messages and #workflows, admin #team, knowledge #skills and workforce #tasks. Every scroll on load was `instant`. It stays clear after a click on a half-hidden tab, ArrowRight / End / Home (focus moves too), a hash change, "Book a call", resizes to 360, 700 and 390, and a font swap. A strip the user scrolled away with the chevron stays where they put it. Admin at 390 fits with `data-fit="tight"` (fv-k1-all-390.png). |
| K2 | resolved | Rail and client account menu: "AI mode ▪ Simulation (no API key)", not truncated, at 1440 and 390. The Ask Grok footer and the answer line read "Simulation (no API key)". With /api/meta mocked: api mode shows "Grok API" in the rail and "Grok API · grok-4.7" in the footer; native mode shows "Grok Bot routines" in the rail and "Simulation (no API key)" in the footer. One leftover, on the landing page, outside the shell's files (see new problems). |
| K3 | resolved | Bell in both portals at 1440 and 390 (12 employee items, 8 client items): no ISO dates. Items read "Nov 24 - ACH DEBIT LAKESHORE EQUIP LEASING", "…leaves First Arbor Bank ••4821 on Dec 13" and "due Dec 14". The client's Ask Grok answer reads "Receipt needed: $148.00 on Nov 24". |
| K4 | resolved | In ui/** and globals.css, ink-4 is left only on disabled states, hover borders, the scrollbar, aria-hidden icons and bullets. KeyValue "—" and Markdown `ol` markers are ink-3: in the Accounting template, ol markers are #808983 on #0f1211, 5.22:1, and ul bullets stay ink-4 as decoration. |
| C1 | resolved | DOM sweep of /client, /client/todo (all 3 items), all six Finances tabs, the P&L and balance-sheet ledger drawers, /client/documents with drawer and history, and all six Connect tabs, at 1440 and 390: no ISO dates. "Receipt needed: $148.00 on Nov 24" and "What was this $1,840.00 payment on Nov 24?" on Home. The ledger drawer shows "Biweekly payroll - hourly team (Nov 8 to Nov 21)". No ISO dates in aria-labels either. |
| C2 | resolved | I clicked all 18 entry points. Each is `ui-btn-secondary` with the accent marker and opened the panel with exactly the prefill the functional audit recorded: To-do, Documents, Finances per tab, "Walk me through how November 2026 went…", "Which customers owe me money…", the reminder prompt for KCR-1231, "Which bills should I pay first, and can I afford them with the cash I have?", "Explain the activity in … (account …) for November 2026." and "What is happening with ….pdf…". Empty prefill on Home and Connect. Accessible names are unchanged ("Draft a reminder with Grok" etc.). Both drawers close first. Both old files are deleted and nothing imports them. Two deviations, both disclosed: the document drawer button stays md, not the brief's sm, to match its 36px neighbours; and it is rendered only when `doc` is set instead of `disabled={!doc}`. |
| C3 | resolved | I captured /client, /client/todo, /client/finances (overview and #ar), /client/documents and /client/connect at 1440 and 390 in the busy state and looked at every capture. Every Ask Grok looks the same, there are no ISO dates in prose, and the layouts are intact (fv-c3-*.png). The invoice preview shows "2026-11-28": that is the vendor's own document, so I did not count it. |
| E1 | resolved | On CL-002 and CL-003, "Start month-end close" (title "Start the November 2026 close") opens the shared "Start month-end close" dialog with that client selected and focus on the picker. At 390 it opens as a bottom sheet. Escape returns focus to the button. Escape and Cancel created nothing: 20 workflows before and after. Confirming toasted "November 2026 close started for Huron Valley HVAC", landed on /employee/workflows/WF-2021 and made 21 workflows. The page uses the same CloseDialog / useStartClose as the Command Center. |
| E2 | resolved | Clicking each Command Center figure was a client-side navigation (the document never reloaded). Active workflows landed on #all with "All" selected; before the fix it opened on "Needs me". Decisions waiting and Blocked landed on #needs ("Needs me"). Waiting on clients went to Client 360 Overview. Auto-completed went to Workforce "Handoff feed". Hours saved and Automation rate went to Knowledge "Review queue". `next.router.push` to workflows #client and #all, admin #audit, knowledge #rules, workforce #tasks, Client 360 #ledger and messages #CL-002 each selected the right tab. Direct loads of #all, #client and no hash still work. |
| E3 | resolved | s3-blocked (busy state) at 1440 and 390: 0 Redirect controls on /employee/workforce, #tasks and the Controller inspector's Queue tab; the blocked TSK-00147 is still listed. RedirectModal on a step that can be redirected (WF-2022 reconcile, Accounting paused), with the workflow request delayed 1.8 s: at 0.35 s the skeleton shows, focus is on the dialog (not body) and there is no textarea; at 3 s the textarea shows and has focus, and the frame did not move. With the response rewritten: a finished step says "This step is already done" (not "not started"), an earlier step says "This step has not started yet", and a pending approval gives the "waiting on a human decision" notice, each with focus on the dialog. Escape returns focus to the Redirect button. Same results at 390. |
| E4 | resolved | /employee/admin: "Copy brief URL", "Copy tools URL", "Copy MCP server URL", "Copy bot token", "Copy local runner URL"; #demo: "Copy workbook path". There is a single generic brief URL for both workflows, so "Copy brief URL" is more accurate than the brief's example name. |
| E5 | resolved | The admin header has no AI-mode badge. Integrations reads "Running bot work now: Simulation" and the driver panel shows "Simulation · In use". Workflow headers, Command Center cards and the briefing say "Simulation". The workforce driver strip reads "Grok Bot routines / Grok API / Simulation". There is no "Simulated" / "Native" / "orchestrat" in employee pages; the remaining "Simulated settlement." and "simulated feed" are about payments and feeds. |
| E6 | resolved | After seeding `message`, the server had CL-001 unread 2. Visiting /employee left it at 2. /employee/messages showed "2 unread" and the row's ▪2 marker with 0 read POSTs. Clicking the thread sent one POST to `/messages/CL-001/read`, the header read "All caught up" and the server went to 0. Reloading, with and without the hash, kept it clear. Same at 390 ("1 unread", open, back to the list, cleared). A direct deep link to #CL-001 also marks it read. |
| E7 | resolved | Segmented counts are #808983 on the well (ink-3). Every remaining ink-4 in components/employee and app/employee is aria-hidden, a spinner, an icon or a border. The audit reports 0 contrast findings on all Client 360 tabs and the other employee routes at 1440, 1024 and 390. |
| E8 | still-failing | The named surfaces are fixed: decision cards, lanes, open-approval rows, the briefing, workflow pages, the task queue, knowledge and the audit log. One surface is not: the Client 360 Ledger tab renders `{entry.memo}` raw in both its table (LedgerTab.tsx:153) and its phone list (LedgerTab.tsx:83). It shows 6 raw ISO dates at 1440 and 390 in every state, e.g. "Biweekly payroll - hourly team (2026-11-08 to 2026-11-21)" and "Payroll taxes remitted - biweekly payroll of 2026-11-20". Expanding that same row shows "(Nov 8 to Nov 21)" in the JournalEntryTable directly under it, and the client ledger drawer shows the readable form too (fv-e8-c360-ledger-1440.png / -390.png). The engineer's statement that the Client 360 tabs had no ISO dates is incorrect. The fix is `readableText(entry.memo)` in both places. |

## Objective audit (busy state, :8095)

Total findings per route (overflow + offscreen + clipped + contrast + type + a11y + targets), and console errors:

| route | 1440 | 1024 | 390 | console |
|---|---|---|---|---|
| `/` | 20 | 20 | 21 | 0 |
| `/client` | 0 | 0 | 0 | 0 |
| `/client/todo` | 0 | 0 | 0 | 0 |
| `/client/finances` | 0 | 0 | 0 | 0 |
| `/client/finances#pnl` | 0 | 0 | 0 | 0 |
| `/client/finances#ar` | 0 | 0 | 0 | 0 |
| `/client/documents` | 0 | 0 | 0 | 0 |
| `/client/connect` | 0 | 0 | 0 | 0 |
| `/client/connect#meetings` | 0 | 0 | 0 | 0 |
| `/employee` | 0 | 0 | 0 | 0 |
| `/employee/clients` | 0 | 0 | 0 | 0 |
| `/employee/clients/CL-001` | 0 | 0 | 0 | 0 |
| `/employee/workflows` | 0 | 0 | 0 | 0 |
| `/employee/workflows/WF-2017` | 0 | 0 | 0 | 0 |
| `/employee/workflows/WF-2018` | 0 | 0 | 0 | 0 |
| `/employee/workflows/WF-2019` | 0 | 0 | 0 | 0 |
| `/employee/workflows/WF-2020` | 0 | 0 | 0 | 0 |
| `/employee/workforce` | 0 | 0 | 0 | 0 |
| `/employee/knowledge` | 0 | 0 | 0 | 0 |
| `/employee/messages` | 0 | 0 | 0 | 0 |
| `/employee/admin` | 0 | 0 | 0 | 0 |
| `/employee/admin#integrations` | 0 | 0 | 0 | 0 |

The landing page `/` hits are all false positives:

- **20 contrast hits at each width**, every one at 1.00:1 with the text colour equal to its background. These are scroll-reveal sections that are still at opacity 0 because the audit never scrolls. After hovering every section into view, 19 of them go away.
- **The one contrast hit left** is an sr-only "Class" label.
- **The one target hit at 390** is the 1×1 sr-only radio inside the uv-seg segmented control. Its visible label is the real target.

I also audited 25 more tab and hash routes: all Client 360 tabs, workforce #tasks, knowledge #rules / #policies / #skills, admin #audit / #team / #demo, messages #CL-001, workflows #all, finances #balance-sheet / #cash-flow / #ap, and connect #billing / #accounts / #team / #changes. All were 0 at every width, with 0 console errors.

The audit tool skips one-character text, so it cannot see the "—" dashes. I measured them separately; see new problems.

## Final look (/client and /employee, 1440 and 390, busy state)

I looked at both pages at both widths: fv-c3-home-1440-y*.png, fv-c3-home-390-y*.png, fv-final-employee-1440-a/b.png and fv-final-employee-390-y*.png. Nothing is broken:

- Figures take their whose-move colours: amber 2, red 1, blue 3.
- The lanes, briefing, feed and portfolio are intact, and the 390 stacks read cleanly.
- The Ask Grok buttons are consistent and dates are readable.

The odd things I found are listed below.

## New problems (not covered by an item, or outside its files)

1. **The landing page preview still says "Simulated".** The product preview in the hero reads "AI mode ▪ Simulated" (components/landing/command-preview.tsx:103). The landing top bar and footer, and the product rail, read "Simulation (no API key)". This is the last visible use of the old driver word (fv-landing-preview-ai-mode-crop.png).
2. **The /design/domain-a AiModeBadge specimens show stale labels**: "Grok Bot (native routine)", "Grok API orchestration" and "Simulated (no API key)". These come from fixtures in app/design/domain-a/page.tsx:155-166 (fv-s7-design-domain-a-aimode.png). Only the DriverBadge row shows the new names.
3. **"No value" / "no change" dashes are still ink-4 in shared and client components.** Measured:
   - client balance-sheet Change "—" (reports.tsx:81/83): 2.41:1
   - client AR "Days overdue" "—": 2.41:1
   - client DocumentsTable Flags "—": 2.41:1
   - VarianceTable flat rows (close.tsx:155/159): 2.27:1 on dark

   Also in the client ledger drawer, DocumentFacts, fx layout/payment empty values and Money with a missing value. K4 and E7 raised the same dash to ink-3 in the kit and employee pages, so the rule is now applied unevenly.
4. **Some icon-only CopyButtons are still named "Copy to clipboard"**: the API-unreachable screen (providers/portal.tsx:721 and 730, two identical names on one screen) and the client DocumentDrawer payment reference (DocumentDrawer.tsx:246).
5. **Statement tables on phones hide columns with no hint (pre-existing, not a regression).** The client Balance sheet / P&L and Client 360 Financials at 390 put the prior-date and Change columns past the scroller's right edge with no fade or chevron. This is the same pattern S4 fixed for the variance table (fv-s3-client-bs-390.png).
6. **RedirectModal's notices are all amber.** "This step is already done", "This step has not started yet" and "This task is finished" use `Callout tone="warning"`, the employee's-move colour, although nothing waits on the employee. This is minor colour semantics.
7. **Backend prose has pluralisation slips**: "1 entries proposed for sign-off" (close Adjust step and sign-off summary) and "0 variance(s) flagged" (timeline).

## Cleanup

`be.sh stop finish-verify 8095` ran; :8095 no longer answers and nothing listens on it. The shared :8000 API was never called: my probes blocked it, and the tools were pointed at :8095.
