# Functional audit: employee-fleet (`/employee/workforce`, `/employee/knowledge`)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Checklist: `checklists/employee-admin-shell.md`, ids EF-01..EF-35 and EK-01..EK-27 (62 items).
Rules checked against: `docs/DESIGN_SYSTEM.md` section 10.

## Result

| | count |
|---|---|
| Items | 62 |
| Pass | 58 |
| Changed (works, differs in place or label) | 4: EF-01, EF-03, EK-05, EK-20 |
| Fail | 0 |
| Not testable | 0 |

No checklist control is missing, dead or wrong. Every mutation was checked on the server, and every error path was forced with an injected failure. What remains:

- **Contrast.** Unpressed filter counts are 2.27:1 (workforce) and 2.35:1 (knowledge rules filter). Small text in the active driver panel is 4.2:1.
- **Changes a user will notice.** These are mostly layout moves that DESIGN_SYSTEM section 9 asks for.
- **Two older accessibility problems the rebuild kept.** Policy switches have no unique accessible name, and focus is lost after a failed confirmation.

## How it was tested

- **Backend.** Private control plane `audit-employee-fleet` on `http://127.0.0.1:8044`, reset three times: default step delay, 6 s step delay for work in flight, then default again. The shared :8000 API was never used.
- **Driving the app.** Every UI run went through `fleet-work/t.py`, a wrapper around `shots/shot.mjs` that always passes `--api http://127.0.0.1:8044`. Server checks used `fleet-work/api.py`.
- **Reproducing a run.** `python3 "fleet-work/t.py" "<route>" "fleet-work/<steps>.json"`.
  - Steps can include `{"evalfile": "/abs/file.js"}`, which the wrapper inlines as an `eval` step.
- **Folders.**
  - Step files and helper scripts: `fleet-work/` (called `W/` below).
  - Screenshots: `screenshots/audit/fleet/` (called `S/` below).
- **Data states.**
  - Seed scenarios: `s1-review`, `s1-learning`, `s3-review` and `close-signoff` (the last timed out after capturing the explanation feedback, which was all it was needed for).
  - API calls on the private backend:
    - pausing bots;
    - sending sample S2;
    - an employee correcting APR-0030 and APR-0034;
    - the client authorizing APR-0031.
- **Injected failures.** `W/fetchspy.js` wraps `window.fetch` in the page. It can count calls, delay a URL, fail a URL with a chosen status and message, or override a GET response. This was used for:
  - error states;
  - busy and disabled states;
  - the "untested rule" dialog, because the backend tests every proposal at once;
  - a single-kind handoff feed;
  - failed webhook rows.
- **Page remounts.** To make a page's first load fail, the wrapper was installed first and the page was then re-entered through the sidebar (client-side navigation keeps the wrapper).
- **Clipboard.** `navigator.clipboard.writeText` was intercepted (`W/clipspy.js`) to read the copied value.

## /employee/workforce (EF)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EF-01 | Button "Pause all bots" | "Emergency pause" panel under the Fleet section, between the fleet diagram and the Driver panel. It was a page-header action. Now a secondary button in danger ink; it was a solid danger button. | **changed** (place, style) | `W/s-pause-all.json`: shown only while not paused; opens the dialog. `S/wf-clean.png`, `S/pauseall-on.png` |
| EF-02 | Confirm "Pause all bots?" | Modal | pass | `W/s-pause-all.json`: title, description, confirm and Cancel are exact; Cancel is focused (danger tone). Escape and Cancel send 0 POST /system/pause; a double-clicked confirm sends exactly 1. Toast "All bots paused / Nothing new starts until you resume." with a warning icon. Server: system_paused=true, all 7 bots paused. `W/s-failures.json`: an injected 500 gives the toast "Bots were not paused / Injected pause failure" and the dialog stays open showing the message (`S/pauseall-failed.png`). |
| EF-03 | Paused banner + "Resume all" | Same slot below Fleet, as a danger panel. It was a Callout at the top of the page. Resume all is now primary; it was danger sm. | **changed** (place, style) | `S/pauseall-on.png`: "All bots are paused" with the exact body. `W/s-failures.json`: an injected 500 gives "Bots were not resumed / Injected resume failure" and the banner stays. A double-click sends 1 POST /system/resume, toast "All bots resumed", the banner is replaced by Pause all bots, and the top-bar "Bots paused" chip goes away. Server: system_paused=false. |
| EF-04 | AI mode badge | Masthead, right | pass | Text "Simulated (no API key)", title "Deterministic offline simulation. No model is called. Model: grok-4.7." (`W/s-misc.json`) |
| EF-05 | Link "Change driver" | Driver panel header | pass | Navigates to /employee/admin (`W/s-misc.json`). The panel heading changed from "How work flows" to "Driver", and "· {label}" became "Running as {label}" (finding F8). The active item has aria-current="true"; the three items, readiness labels and model are correct (`W/s-cmdenter.json`). |
| EF-06 | Current-task link | Roster row, middle column | pass | "In flight when paused {title}" / "Kerrytown Coffee Roasters · WF-2017" links to /employee/workflows/WF-2017 (Document Intelligence paused mid-task, `W/s-inflight.json`). "Working on {title}" on Accounting after reassignment; the click navigates (`W/s-redirect-submit.json`, `S/working-on.png`). Quiet sentences seen: "Waiting for the next handoff.", "1 task waiting in its queue.", "2 tasks waiting in its queue.", "Paused. It keeps its queue and picks nothing up until resumed.", "Held by the emergency pause…" |
| EF-07 | Pause / Resume per bot | Roster row actions | pass | `W/s-pause-one.json`: aria-label "Pause Accounting". With a 2 s delayed request, that button is aria-busy and disabled and the other six are disabled. Toast "Accounting paused"; the label and aria-label become "Resume Accounting"; the server shows Accounting paused. Under the emergency pause all 7 are disabled with the title "The emergency pause is on. Use Resume all first." An injected failure gives "Controller was not paused / …". Space on the focused button toggles it (`W/s-misc.json`). |
| EF-08 | Inspect | Roster row actions | pass | Opens the drawer and writes `#accounting` (`W/s-inspector-close.json`). Enter on the focused button works. The new fleet tiles also open the inspector and write the hash (`W/s-misc.json`). |
| EF-09 | Drawer close: X / Esc / backdrop | Drawer | pass | X ("Close panel"), Escape and backdrop mousedown each close it. The hash goes back to `#tasks` and focus returns to the Inspect button (`W/s-inspector-close.json`). |
| EF-10 | Footer "Pause {name}" / "Resume {name}" | Drawer footer, left | pass | "Resume Accounting" gives the toast "Accounting resumed" and the label becomes "Pause Accounting"; clicking that gives "Accounting paused" (`W/s-pause-drawer.json`). Disabled with the title under the emergency pause (`W/s-failures.json`). |
| EF-11 | Footer "Close" | Drawer footer | pass | Closes and restores the hash (`W/s-inspector-close.json`). |
| EF-12 | Inspector tabs | Drawer body | pass | Template (selected) / Tools 9 / Queue 0 / Recent 15 / Activity 16. Queue shows "Queue is empty / Nothing is queued or running for Accounting right now."; Recent has 15 rows with results and Redirect; Activity has 16 items. Arrow keys and Home work (`W/s-inspector-tabs.json`, `S/inspector-recent.png`, `S/deeplink-accounting.png`). |
| EF-13 | Inspector "Try again" | Drawer body | pass | An injected 500 on GET /bots/controller shows "Something went wrong loading this / Injected failure for the audit / Try again". Try again issues GET /bots/controller and the panel loads (`W/s-inspector-tabs.json`, `S/inspector-error.png`). |
| EF-14 | Copy template | Template tab | pass | The button reads "Copied"; the copied value is the full template, 6,375 chars starting with its front matter (`W/s-inspector-tabs.json`). |
| EF-15 | Coordination tabs | Below the roster | pass | Click, ArrowRight/ArrowLeft (wrapping), Home and End select tabs and write `#tasks` / `#webhooks` / `#tools`, or clear the hash. Roving tabindex. A reload on `#tasks` keeps the tab, and fresh loads of each hash select it (`W/s-tabs.json`, `W/s-inspector-close.json`, `W/s-deeplinks.json`). |
| EF-16 | Feed filter chips | Handoff feed bar | pass | All 60 / Decisions 16 / Status 10 / Payments 10 / Guardrails 6 / Handoffs 6 / Tool calls 6 / Uploads 5 / Approvals 1, sorted by count, with aria-pressed. Decisions shows 16 items. A single-kind feed (override) hides the chips and shows "Updates as bots hand work to each other." A selected kind that disappears falls back to All and comes back when it reappears (`W/s-feed.json`, `W/s-feed-single.json`). |
| EF-17 | Refresh feed | Handoff feed bar, right | pass | Sends 1 GET /handoffs?limit=60; disabled with a spinner during a 2.5 s delay (`W/s-feed.json`, `S/feed-refreshing.png`). The "Live" badge beside it is now the text "Updates live" (F9). |
| EF-18 | Task status chips | Task queue bar | pass | Clean data: All 128 / Queued 0 / Running 0 / Awaiting 0 / Completed 128 / Failed 0. Later Queued 5, Running 1, Awaiting 1. Shows "{n} tasks"; changing the filter resets to 40 rows (`W/s-queue.json`, `S/fleet-waiting.png`). |
| EF-19 | Show all tasks | Empty filtered state | pass | Queued shows "Nothing is waiting in a queue." / "Try another status, or show every task." / Show all tasks, which returns to All (`W/s-queue.json`, `S/queue-empty-queued-crop.png`). |
| EF-20 | Workflow link per row | Task table | pass | "WF-2016" with title "Open workflow" navigates to /employee/workflows/WF-2016 (`W/s-redirect-gated.json`). |
| EF-21 | Redirect per row | Task table, last column | pass | aria-label "Redirect task TSK-00128: …". Ghost on finished tasks, secondary on queued or running ones (was outline). Always opens the modal (`W/s-queue.json`, `W/s-redirect-submit.json`). |
| EF-22 | "Show N more of M" | Task table footer | pass | "Show 40 more of 88" gives 80 rows, "Show 40 more of 48" gives 120, "Show 8 more of 8" gives 128 and the button disappears (`W/s-queue.json`). |
| EF-23 | Instruction textarea | Redirect modal | pass | Autofocused. Label, hint and placeholder are exact; rows 4. Cmd+Enter and Ctrl+Enter submit; Cmd+Enter on an empty form does nothing. Disabled while submitting; hidden when the task is gated (`W/s-inflight.json`, `W/s-cmdenter.json`, `W/s-redirect-busy.json`). |
| EF-24 | "Reassign to" select | Redirect modal | pass | Options "Keep with Document Intelligence", "01 · Chief of Staff" … "06 · Controller (paused)"; the current bot is excluded. A paused target shows "Controller is paused. The task waits in its queue until you resume that bot." (`W/s-inflight.json`, `S/redirect-paused-target.png`). |
| EF-25 | Cancel / Close | Redirect modal footer | pass | Cancel closes. The footer reads "Close" when gated; that button was checked separately from the X (`W/s-awaiting.json`). Cancel, X, Escape and backdrop are all blocked while submitting (`W/s-redirect-busy.json`). |
| EF-26 | Redirect task | Redirect modal footer | pass | Disabled with the title "Add an instruction or pick another bot first" when empty or whitespace. A double-click sends 1 POST. Toasts: "Task sent back to Document Intelligence with your instruction", "Task handed to Accounting", "Task sent back to Controller with your instruction". The server updates the task's instruction and bot. The row shows "Human instruction: …" and the modal "Previous instruction: …". A refused redirect (409) gives "Task was not redirected / Only the current step can be redirected - the workflow is at 'review'", and the modal stays with the text (`W/s-redirect-submit.json`, `W/s-redirect-error.json`, `S/redirect-error.png`). |
| EF-27 | Open workflow (gated) | Redirect modal footer | pass | A finished task shows "This task is finished" with Close and Open workflow; Open workflow navigates to /employee/workflows/WF-2016 and the modal closes. An awaiting task shows "This step is waiting on a human decision" with the exact body (`W/s-redirect-gated.json`, `W/s-awaiting.json`, `S/redirect-gated.png`, `S/redirect-awaiting.png`). The failed-task gate text was checked in code (`redirect-modal.tsx:36`); no failed task can be produced. |
| EF-28 | Webhook chips | Webhooks bar | pass | All 0 on clean data; later All 3 / Outbound 3 / Inbound 0 / Failed 0; with injected failed rows All 9 / Outbound 8 / Inbound 1 / Failed 2 (`W/s-webhooks-empty.json`, `W/s-webhooks-rows.json`, `W/s-wh-failed.json`). |
| EF-29 | Open integrations | Webhooks empty state | pass | "No webhook deliveries yet" with the exact text; the link goes to /employee/admin (`W/s-webhooks-empty.json`). |
| EF-30 | Show all deliveries | Webhooks filtered empty state | pass | "No outbound deliveries" and "No inbound deliveries" with "Nothing in the log matches this filter."; "No failed deliveries" with "Every logged delivery was accepted."; the button returns to All (`W/s-webhooks-empty.json`, `S/webhooks-failed-empty.png`). |
| EF-31 | Workflow link per delivery | Webhooks table | pass | WF-2017 navigates to /employee/workflows/WF-2017. Columns: Time / Direction / Event / Target / Status / Latency / Driver / Workflow / Detail. Failed rows show "No response" or "502", screen-reader text " failed" and the title "Delivery failed"; an unknown driver shows "Custom runner" (`W/s-webhooks-rows.json`, `W/s-wh-failed.json`, `S/webhooks-failed-crop.png`). |
| EF-32 | "Filter tools" input | Tool registry header | pass | aria-label "Filter tools". "payment" leaves 3 rows; "Controller" (a bot name) leaves 12. Group order is fixed (Context & intake, Accounting & reports, Cash & billing, Communications, Workflow & learning) (`W/s-tools.json`). |
| EF-33 | Clear filter | Tool registry empty state | pass | "zzzz" shows "No tool matches that filter" / `Nothing in the registry matches "zzzz".`; Clear filter restores 29 rows (`W/s-tools.json`, `S/tools-nomatch.png`). |
| EF-34 | Parameters toggle | Tool row, last column | pass | aria-expanded goes false to true; aria-controls is `tool-schema-propose_journal_entry`. The panel reads "Arguments: account_code (required), memo, rationale (required), …"; get_client_context shows "This function takes no arguments."; the toggle collapses it. The panel now opens as a full-width row under the tool (`W/s-params.json`, `S/tools-params-open.png`). |
| EF-35 | Copy schema | Parameters panel | pass | Reads "Copied" and reverts after 1.6 s; the copied text equals the JSON shown (`W/s-params.json`). |

## /employee/knowledge (EK)

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EK-01 | Refresh | Page header | pass | Sends 1 GET /knowledge; disabled and aria-busy with a spinner inside the button during a 2 s delay (the spinner used to sit beside it) (`W/s-k-basic.json`). |
| EK-02 | Try again (page error) | Page body | pass | An injected 500 shows "Something went wrong loading this / Injected knowledge failure / Try again", with the learning loop still shown with dashes. Try again sends GET /knowledge and the page recovers (`W/s-k-skills.json`, `S/k-error.png`). |
| EK-03 | Tabs | Below the metrics | pass | Review queue count = proposed + captured (3 = 1 + 2), plus Rules, Policies and Skills with counts. Clicking writes `#rules` / `#policies` / `#skills`; Review clears the hash; arrow keys work. Fresh loads of `#rules`, `#policies`, `#skills`, `#RULE-003` and `#RULE-009` work, and `#rule-002` is upper-cased. `#RULE-999` opens nothing. Opening or closing the drawer leaves the hash alone (`W/s-k-deeplinks.json`, `W/s-k-basic.json`). |
| EK-04 | Approve and publish | Proposed panel footer, drawer footer | pass | RULE-009 (6/6 passing) publishes directly with no dialog. During a 2 s delay Approve is busy and Run tests and Reject are disabled. Toast "RULE-009 approved and published"; server published (`W/s-k-rq7.json`). From the drawer, RULE-007 publishes and the drawer switches to Published with Run tests and Roll back; WF-2017 completes (`W/s-k-drawer-approve.json`). |
| EK-05 | Run tests | Proposed panel: header of the Evaluation block (was the footer action row). Drawer: footer. | **changed** (place in the panel) | Toasts "All 11 test cases passed / RULE-007 · …" from the panel and "All 9 test cases passed / RULE-003 · …" from the drawer; disabled while approving (`W/s-k-rq1.json`, `W/s-k-rollback.json`, `W/s-k-rq7.json`). |
| EK-06 | Reject | Proposed panel footer, drawer footer | pass | Opens "Reject RULE-008?"; disabled while another action on the rule runs. Now a neutral secondary button; it was rose (`W/s-k-rq5.json`, `W/s-k-rq7.json`). |
| EK-07 | Roll back | Drawer footer, published rules only | pass | Present for published rules, absent for proposed, rejected and rolled-back ones. Neutral secondary; it was rose (`W/s-k-rows.json`, `W/s-k-rules2.json`). |
| EK-08 | Approve confirm dialog | Modal | pass | Untested variant (data override; the backend never produces an untested proposal): "Publish without a test run?", the rule sentence, the exact callout, "Sign-off note" marked Optional, and the placeholder. Escape sends 0 POST. Failing variant (override 2 of 11, and the real RULE-008 at 5 of 10): "Publish with failing tests?" with "{n} of {total} test cases fail. Once published, bots apply this rule to matching work." Confirming with a note sends 1 POST and shows "RULE-007 approved and published / {title}". The note is saved in the rule history, the learning approval APR-0032 is approved and WF-2017 completes (`W/s-k-rq2.json`, `W/s-k-rq3.json`, `W/s-k-rq5.json`, `S/k-approve-untested.png`, `S/k-approve-failing.png`). |
| EK-09 | Reject dialog | Modal | pass | Title and description exact; "Reason" marked required (asterisk); placeholder exact; confirm disabled until there is text; Escape closes. An injected 500 gives "Rule was not rejected / Injected reject failure" and the dialog stays with the error. A double-clicked confirm sends 1 POST and shows "RULE-008 rejected / {title}"; the server stores the rejection with the note (`W/s-k-rq5.json`, `S/k-reject-dialog.png`). |
| EK-10 | Roll back dialog | Modal over the drawer | pass | "Roll back RULE-003?" with the exact description; Reason required; placeholder exact. A blank Cmd+Enter sends 0 POST. Cmd+Enter with a reason shows "RULE-003 rolled back / {title}", the drawer shows Rolled back with only Run tests, and the server stores the rollback with the note. An injected 500 gives "Rule was not rolled back" and the dialog stays (`W/s-k-rollback.json`, `W/s-k-rollback-fail.json`, `S/k-rollback-dialog.png`). |
| EK-11 | "Workflow {id}" link | Proposed panel footer, right | pass | "Workflow WF-2017" navigates to /employee/workflows/WF-2017 (`W/s-k-rq1.json`). |
| EK-12 | Details and history | Proposed panel footer, right | pass | Opens the RULE-007 drawer with Close, Run tests, Reject and Approve and publish (`W/s-k-rq1.json`, `S/k-drawer-proposed.png`). |
| EK-13 | Propose a rule | Captured row | pass | An injected 422 gives "No rule was proposed / This decision does not point to one account…". With a 2 s delay this button is busy and every other card's buttons are disabled. Toast "The Learning bot proposed a rule"; RULE-008 appears at once and the feedback moves to Recently handled as "Rule proposed · RULE-008" (`W/s-k-rq4.json`, `W/s-k-rq6.json`). |
| EK-14 | Dismiss | Captured row | pass | An injected 500 gives "Correction was not dismissed / Injected dismiss failure". With a delay, Dismiss is busy and Propose is disabled. Toast "Correction dismissed"; the row moves to Recently handled as "Dismissed"; the server marks it dismissed (`W/s-k-dismiss.json`). |
| EK-15 | "Workflow {id}" link | Captured row | pass | "Workflow WF-2017" navigates to /employee/workflows/WF-2017 (`W/s-k-captured.json`). |
| EK-16 | Rule id button | Recently handled row | pass | RULE-003, RULE-004 and RULE-001 (title "Open the rule") open the drawer, and focus returns on close. Dismissed feedback without a rule shows no button (`W/s-k-basic.json`, `W/s-k-dismiss.json`). |
| EK-17 | Status filter | Rules tab bar, a segmented group of aria-pressed buttons | pass | All / Published / Proposed / Rejected / Rolled back, with counts inside the scope (All 9, Published 7, Rejected 1, Rolled back 1) (`W/s-k-rules.json`, `W/s-k-rules2.json`). |
| EK-18 | "Scope" select | Rules tab bar | pass | Label "Scope"; options All scopes / Firm-wide / Kerrytown Coffee Roasters. Firm-wide leaves only RULE-005, and the counts follow (`W/s-k-rules.json`). |
| EK-19 | Clear filters | Rules empty state | pass | Proposed (0), or Kerrytown with Rejected, shows "No rule matches these filters" / "Try another status or scope."; Clear filters resets both (`W/s-k-rules.json`). |
| EK-20 | Rule row | Rules table | **changed** (columns) | Click, Enter and Space open the drawer. aria-label "Open RULE-002: …"; data-selected marks the open rule; focus returns to the row. The columns are now ID (with version) · Rule (title plus when → then) · Scope · Class · Tests · Applied · Status. They were Rule · Title · Scope · When → then · Version · Status · Applied, and the "Client rule" tag is gone (`W/s-k-rows.json`, `S/k-rules.png`). |
| EK-21 | Drawer close | Drawer | pass | X ("Close panel"), Escape, backdrop and footer Close all close it (`W/s-k-basic.json`, `W/s-k-deeplinks.json`). |
| EK-22 | Workflow link | Drawer, Provenance | pass | "WF-2017" (title "Open the workflow") navigates to /employee/workflows/WF-2017 (`W/s-k-rq1.json`). |
| EK-23 | Threshold input | Policy row | pass | POL-A1: "$" prefix, step 50, min 0. POL-A2: "0-1" suffix, step 0.01, max 1. Messages "Enter a number", "Cannot be negative" and "Must be between 0 and 1" have role=alert and set aria-invalid. "Saved value: $5,000" shows while changed. The screen-reader labels are exact (`W/s-k-policies.json`). |
| EK-24 | Save | Policy row | pass | Enter submits; a double-clicked Save sends 1 PATCH. Toasts "POL-A1 threshold saved" and "POL-A2 threshold saved"; server values 6000 and 0.9. An injected 500 gives "POL-B1 was not changed / Injected policy failure" and keeps the draft (`W/s-k-policies.json`, `W/s-k-switch.json`). |
| EK-25 | "Reset to {saved}" | Policy row | pass | "Reset to $5,000" and "Reset to 85%" discard the draft (`W/s-k-policies.json`). |
| EK-26 | Enabled switch | Policy row | pass | POL-B2: the switch flips and is disabled while the PATCH runs. Toast "POL-B2 disabled", a "Disabled" tag, and the class header reads "4 of 5 enabled". Turning it back on gives "POL-B2 enabled". POL-C1 (protected) returns 422; the toast reads "POL-C1 was not changed / This policy protects client money and cannot be switched off." and the switch snaps back (`W/s-k-switch.json`, `S/k-policies.png`). The accessible name problem is F4. |
| EK-27 | Inspect bot | Skills row | pass | Links to /employee/workforce#{bot} for all seven bots. The Accounting link opens the workforce page with the Accounting inspector open (`W/s-k-skills.json`, `S/k-inspect-bot.png`). |

## Careless-user checks

| check | result |
|---|---|
| Double-click the primary action | One request each: Pause all confirm, Resume all, Redirect task, Reject rule confirm, policy Save. Approve, Run tests, Propose and Dismiss are disabled while busy. |
| Escape in every overlay | Pause-all confirm, Redirect modal (blocked while submitting), Inspector, Rule drawer, Approve, Reject and Roll back dialogs. With overlays stacked (Redirect over Inspector, Roll back over the rule drawer), Escape closes only the top one. |
| Submit forms empty | Redirect is disabled with a title, and whitespace counts as empty. Reject and Roll back need a reason; a blank Cmd+Enter sends nothing. An empty threshold shows "Enter a number" and Save stays disabled. |
| Keyboard | Workforce Tab order: Pause all → Change driver → per row Pause/Resume and Inspect (plus the in-flight link and Redirect when present) → tabs → chips. Enter on Inspect and Space on Pause/Resume work. Arrow keys, Home and End work on the coordination tabs, the inspector tabs and the knowledge tabs. Enter and Space open rule rows. Arrow keys read the weekly chart and Escape clears it (`W/s-grok-docked.json`). |
| Reload or deep link with a hash | Reload on `#tasks`. Fresh loads: `#accounting`, `#webhooks`, `#tools`, `#rules`, `#policies`, `#skills`, `#RULE-003`, `#RULE-009`. Hash-only changes to `#learning`, `#rule-002` and `#RULE-999`. The skills page's Inspect bot reaches the workforce `#accounting` through client-side navigation. |
| Background polling | A threshold draft survives 10 s and a knowledge refetch. A half-filled Redirect form (text plus a chosen bot) survives 10 s and 3 workforce refetches (`W/s-drafts.json`). |
| Data-call failures | All five workforce calls (/bots, /handoffs, /tasks, /webhooks, /tools) failing at once: the page-level and per-tab error states show and each Try again recovers (`W/s-errors.json`, `W/s-errors2.json`, `S/errors-all.png`). Slow /tasks: "Waiting on people" shows "—" and the Task queue count is hidden until it loads (`W/s-stats-loading2.json`). |
| Ask Grok docked at 1440 | The workforce column shrinks to 800 px with no overflow and the fleet becomes a vertical list (`S/wf-grok-docked.png`). |
| Phone width 390 | No overflow on either page; the rule drawer and roster rows stack (`S/wf-390-a.png`, `S/wf-390-b.png`, `S/k-390-rules-b.png`, `S/k-390-drawer-a.png`). |

## Objective audit (`audit-page.mjs`, widths 1440, 1024 and 390)

- **/employee/workforce** (default tab plus `#tasks`, `#webhooks`, `#tools`)
  - Overflow, offscreen, clipped text, type and accessible names: 0 at every width.
  - Contrast:
    - Unpressed filter-chip counts: 2.27:1, `#49504c` on `#0f1211` (F1).
    - Active driver item, the `driver: sim` line and its description: 4.2:1 (F3).
    - The tool also flags "Document Intelligence" at 3.28:1. That text is an `sr-only` span inside a fleet tile, so it is a false positive.
  - Target size at 390: workflow refs `WF-2017` at 50×16 in the activity feed. They sit inline in a sentence, which the WCAG 2.5.8 inline exception covers, so this is not a failure.
  - Console: 0.
- **/employee/knowledge** (all four tabs, plus the review queue holding a proposed rule and a captured correction)
  - Clean at every width.
  - Target size at 390: the policy switch (112×21) and "Show all 11 cases" (126×24) are flagged. Both have spacing around them (2.5.8 spacing exception).
  - Measured directly in the browser, the unpressed rule-filter counts are 2.35:1 (F2); the tool missed this one.
- **Console during the functional runs.** No app errors. The only 4xx responses are ones the tests caused on purpose: 409 for a refused redirect and 422 for the protected POL-C1.

## Findings

**F1 (minor, accessibility, employee-workforce): unpressed filter counts are 2.27:1**
- Where: `components/employee/workforce/filter-chips.tsx:50`, `text-ink-4` (the disabled ink). Affects the handoff, task and webhook filter rows.
- Fix: use `text-ink-3` for unpressed counts.

**F2 (minor, accessibility, employee-knowledge): rule filter counts are 2.35:1**
- Where: `components/employee/knowledge/rules-tab.tsx:61`, same pattern as F1.
- Fix: use `text-ink-3`.

**F3 (minor, accessibility, employee-workforce): active driver panel text is 4.2:1**
- Where: `components/employee/workforce/driver-strip.tsx:87-88`. `text-ink-3` on `bg-accent-soft`.
- Fix: use `text-ink-2` inside the active item.

**F4 (minor, accessibility, kit; pre-existing): every policy switch is named "Enabled" or "Disabled"**
- Where: `components/ui/form.tsx:146` drops `aria-label` when `label` is set, so the per-policy names passed by `policies-tab.tsx:172` are discarded. The old build behaved the same.
- Fix: prefer the explicit `aria-label` when it is given.

**F5 (minor, accessibility, kit; pre-existing): focus is lost after a failed confirmation**
- What happens: the focused note field is disabled while the request runs (`overlay.tsx:467`), so focus falls to `<body>` and is not restored when the error appears. Seen twice: a failed Reject and a failed Roll back. Tab brings focus back into the dialog. The old build behaved the same.
- Fix: refocus the note field or the confirm button after `setError`.

**F6 (minor, layout, employee-workforce; changed, EF-01 and EF-03): the emergency pause moved**
- What changed: Pause all bots and the paused banner now sit in an "Emergency pause" panel below the fleet diagram and stats (`app/employee/workforce/page.tsx:121-126`). They used to be in the header and at the top of the page.
- On a phone the paused banner is about 1,300px down the page. The fleet tiles and the top-bar chip still say the bots are paused.

**F7 (minor, layout, employee-workforce; changed): bot cards became a roster**
- The cards are now a ruled roster. The labelled metrics "Queue", "Done today / total", "Avg time" and "Last activity" became inline text: "0 today · 16 total", "0 queued · avg 20s", "Last: …".
- The bot tagline is no longer shown in the list (it is still in the inspector).
- The four stats moved into the Fleet section.
- New additions: a Redirect button on each row and clickable fleet tiles.
- Files: `bot-roster.tsx`, `fleet.tsx`.

**F8 (minor, copy, employee-workforce; changed): Driver panel wording**
- The heading "How work flows" became "Driver", and "· {label}" became "Running as {label}" (`driver-strip.tsx:53`, `driver-strip.tsx:98`).

**F9 (minor, copy, employee-workforce; changed): live indicator on the handoff feed**
- The "Live" badge became the plain text "Updates live", which is hidden below 640px, so phones show no live indicator (`handoff-panel.tsx:60`).

**F10 (minor, copy, shared; changed): Driver column labels in the webhooks table**
- `DriverBadge` now shows short labels: "Native" (was "Grok Bot routine"), "API" (was "Grok API") and "Simulated". The full name is only in the tooltip and screen-reader text (`components/domain/chips.tsx:360-393`).

**F11 (minor, layout, employee-knowledge; changed, EK-05): Run tests moved in the proposed panel**
- "Run tests" moved out of the panel's action row, next to Approve and Reject, into the Evaluation block header as a ghost button (`review-queue.tsx:68-76`).

**F12 (minor, layout, employee-knowledge; changed, EK-20): rules table columns restructured**
- Old: Rule · Title · Scope · When → then · Version · Status · Applied.
- New: ID (with version) · Rule (title plus when → then) · Scope · Class · Tests · Applied · Status.
- The "Client rule" tag is gone, and on narrow widths the header is hidden and rows become list items (`rules-tab.tsx:177-249`).

**F13 (minor, copy, employee-knowledge; changed): review queue empty states**
- When nothing is proposed or captured, the two empty states collapse into one line: "Nothing is waiting for your review. …" (`review-queue.tsx:297-302`).
- The proposed section's hint is now a B tile followed by "Learning deployment needs an employee sign-off." It was "Class B: learning deployment needs an employee sign-off."

## Out of scope

**Single-bot pause event text (backend, unchanged since HEAD).** `backend/app/runner.py:187` logs "Paused: {bot} may not start new work" with the detail "Emergency pause is on." even when only one bot is paused, and the handoff feed shows that text.

## Style changes outside the checklist

These are restyles, not changes of label, place or flow:
- Reject, Roll back and Propose a rule lost their rose and violet colours.
- The feedback kind is plain text instead of a badge.
- Failed webhook rows have no tint; the status cell carries the failure colour.
- Webhook direction badges became text with an arrow.
- Attempts above 1 are no longer amber.
- The tool registry is one table with group header rows.
- Policies are grouped in sections with class tiles, and protected policies add an "Always on" note.
- Skills are a list instead of a grid.
- The knowledge subtitle changed its hyphen to a comma.
- The weekly chart is 168px tall instead of 212px.

The backend was stopped at the end of the run (`be.sh stop audit-employee-fleet 8044`).
