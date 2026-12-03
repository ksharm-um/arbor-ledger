# Visual audit: employee portal, rest (Workforce, Knowledge, Messages, Firm admin, 404)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Reviewer: independent design audit against `docs/DESIGN_SYSTEM.md`. No repository file was edited.
Private backend `audit-employee-rest` on :8053 (clean data, then `s1-learning`, `message`, `s1-authorize`, a slow
`s2-authorize` run with 2.5 s steps to catch bots mid-work, emergency pause on/off, one bot paused, driver fallback,
a fake routine connected and disconnected, a locked and an unlocked policy switch). The shared API on :8000 was not touched.

Captures: `screenshots/audit/er/` (below: `er/…`). Long pages were also cut into
`*-t0.png`, `*-t1.png` … tiles. Note: in `--expand` captures of Workforce the empty band below the feed is an artifact of
the inner scroll area, not the page.

Objective audit: `audit-page.mjs` output in `…/tmp/audit/er-tools/a-*.txt`. That script skips text nodes shorter than two
characters, and React splits `v{n}`, counts and single digits into separate nodes, so it reported 0 contrast problems on
Knowledge while the Rules tab plainly has 2.27:1 text. I re-ran every route and tab with an element-based variant
(`…/tmp/audit/er-tools/audit2.mjs`, results `b-*.txt`); the numbers below come from it. Placeholder text is not measured
by either script; I computed it from the tokens.

Overall: these pages now read as a normal, restrained dark product (one typeface, sentence case, hairlines, conventional
tabs, tables, drawers and dialogs, clearly visible lime focus rings, no horizontal page scroll at 390). What lets them down
is inconsistency between siblings and controls that look live but are not. Weakest page: AI Workforce.

---

## 1. AI Workforce `/employee/workforce`

Captured: `er/wf-1440.png` (+tiles), `er/wf-fleet-zoom.png` (2x), `er/wf-1280.png`, `er/wf-1024.png` (+tiles),
`er/wf-390.png` (+tiles), tabs `er/wf-tasks-1440.png`, `er/wf-tasks-queued.png`, `er/wf-webhooks-1440.png` (empty),
`er/wf-webhooks-rows.png`, `er/wf-tools-1440.png`, `er/wf-tools-params.png`, `er/wf-tools-nomatch.png`; states
`er/wf-s1l-1440.png`, `er/wf-s1l-roster.png` (waiting on employee), `er/wf-working-top.png`, `er/wf-working-roster.png`
(bot working, handoff beam), `er/wf-paused-top.png`, `er/wf-paused-roster.png` (emergency pause), `er/wf-onepaused-roster.png`,
`er/wf-askgrok-1440.png`, `er/wf-askgrok-roster.png` (assistant docked), `er/wf-fellback-top.png`, `er/wf-loading.png`;
overlays `er/wf-pauseall-confirm.png`, inspector `er/wf-insp-template.png`, `-tools`, `-queue`, `-recent`, `-activity`,
`er/wf-insp-390.png`, `er/wf-insp-queue-390.png`, redirect `er/wf-redirect-form.png`, `er/wf-redirect-filled.png`,
`er/wf-redirect-gate.png`, `er/wf-redirect-390.png`; focus `er/focus-chip.png`, `er/focus-pause.png`.
Audit: `b-wf*.txt`.

Good: at 1440 the fleet diagram is a calm, legible focal object; the working state is right (lime number tile, pulsing
"Working", light on the tile border, "Handing off now" line); waiting states use warn / info correctly and the tile gets a
corner marker; the emergency pause uses an ordinary danger-ink button and a real confirmation, and the paused state is an
unmistakable danger panel with a single "Resume all"; the inspector drawer is well organised (template, tools with class
tiles, queue, recent, activity) with a sensible footer; the redirect modal is a conventional form; focus rings are clear.

Problems:
- **Redirect on every row, including finished work (major).** Task queue and the inspector's Queue / Recent tables put a
  "Redirect" button on all 128+ rows; on completed or awaiting tasks it is a ghost button that opens a modal titled
  "Redirect task / Send this step back…" only to say "This task is finished" (`er/wf-tasks-1440.png`,
  `er/wf-insp-recent.png`, `er/wf-redirect-gate.png`; `task-table.tsx` 108–119).
- **The focal diagram collapses into a duplicate list (major).** FleetFlow needs a 56rem container. At 1024, at 390 and at
  1440 with Ask Grok docked it becomes seven stacked bordered cards, immediately followed by the seven-row roster: the
  page lists the same bots twice back to back (`er/wf-1024-t0.png`, `er/wf-390-t0.png`, `er/wf-askgrok-1440.png`).
- **Tile numbers out of order (major, shared FleetFlow).** 02 03 04 **06 05** 07 on the diagram and the stacked list,
  while the roster below sorts 01–07 (`er/wf-fleet-zoom.png`).
- **Truncated bot names on the focal object at 1280 (major, shared).** "Document Intellige…", "Learning & Optimiz…", and a
  two-line "Waiting on client" pushes the Cash Operations title out of line with its neighbours (`er/wf-1280.png`).
- **"Waiting on accountant" said to the accountant (major).** Roster, tile and inspector header say "Waiting on
  accountant"; the inspector's Queue table says "Needs your review" for the same task (`er/wf-s1l-roster.png`,
  `er/wf-insp-queue.png`).
- **Driver names differ from Firm admin (major).** Here: "Grok Bot routines / Grok API function calling / Deterministic
  offline", "Active", "No API key set", "No routine webhook set". Firm admin: "Grok API orchestration / Simulation",
  "In use", "No API key saved", "0 of 2 routines connected"; preference list "Grok API / Simulation"; shell "Simulated".
- **Filter counts fail contrast (major).** Inactive FilterChips counts are ink-4, #49504c on #0f1211 = 2.27:1 (audit:
  8 counts on the feed bar, 5 on the task bar, 3 on webhooks). `filter-chips.tsx:50`.
- Active driver cell: ink-3 on accent-soft, "driver: sim" and its description at 4.2:1 (minor). `driver-strip.tsx:87-88`.
- Roster columns (minor): a 19rem action column is reserved for a Redirect that is usually absent, so ~110px sits empty
  between the stats and "Pause" while "Last: …" / "Working on Verify the proposal and flag any…" is truncated. Every row
  carries an outlined secondary "Pause" (seven bordered buttons); the system says row actions are ghost.
- Feed filters (minor): one chip per event kind, up to 11, overflowing under a fade at 1440 — a pill row. The audit log
  filters the same kinds with a select, and Workflows / Knowledge > Rules use a segmented control: three patterns.
- Tool registry (minor): descriptions show raw Markdown backticks ("pass \`ref\` … \`vendor_name\` …").
- Stat strip (minor): borderless KeyValueStrip with 22px figures; Command Center and Knowledge use a surfaced strip with
  ~28px figures.
- Static blocks (minor): "Driver" is a card containing a bordered three-column box (a box in a card) with three
  paragraphs repeated from Firm admin; with the full-width emergency card above it, the roster starts ~1080px down at 1440.
  Subtitle "Application-owned task records coordinate them" is engineering jargon.
- Paused state (minor): every roster row and tile repeats "Held by the emergency pause. Use Resume all…", under a banner
  that already says it.
- "Attempts 0" on completed tasks (and "Attempts so far 0" in the modal) reads as never attempted (minor).
- Phone inspector (minor): Queue / Recent tables scroll sideways inside the drawer; status and Redirect are off-screen.

## 2. Knowledge & Learning `/employee/knowledge` (review queue, rules, policies, skills)

Captured: `er/kn-1440.png`, `er/kn-1024.png` (+tiles), `er/kn-390.png` (+tiles), `er/kn-rules-1440.png`,
`er/kn-policies-1440.png`, `er/kn-skills-1440.png` (+tiles); proposed rule `er/kn-s1l-1440.png` (+tiles),
`er/kn-s1l-390.png`; captured correction `er/kn-captured-1440.png`, `er/kn-captured-390.png` (+tiles); drawer
`er/kn-drawer-007.png`, `er/kn-drawer-007-bottom.png`, `er/kn-drawer-007-390.png`, `er/kn-drawer-003.png`; dialogs
`er/kn-reject-dialog.png`, `er/kn-rollback-dialog.png`; `er/kn-locked-click.png`, `er/kn-policy-disabled.png`,
`er/kn-askgrok-1440.png`, `er/kn-loading.png`. Audit: `b-kn*.txt`.

Good: the loop turns warn exactly where work waits on the employee ("1 awaiting you", "1 correction to review") and
says so in words; metrics are one ruled surface beside the chart; two empty sections collapse into one quiet line; the
proposed-rule panel is a proper decision (learned-from diff, evaluation, one primary "Approve and publish", Reject
secondary, links quiet); the rule drawer is clean (sentence, ruled key-value blocks, history timeline, sticky footer that
stacks well on a phone); reject / roll back require a reason; skills read as a tidy roster.

Problems:
- **Disabled-ink text (major).** Rules: "v1" under every id (2.27:1), segmented filter counts (2.35:1), "Not tested" /
  "No cases"; Policies: "Disabled"; Skills: "This skill calls no tools." — all `text-ink-4`.
- **Locked policies look switchable and error (major).** POL-C1, D1–D3 show a bright lime "Enabled" switch beside
  "Always on…"; clicking flips it, PATCH returns 422, an error toast appears and it flips back (`er/kn-locked-click.png`).
- **Switch accessible names (major, kit).** All twelve switches are announced as "Enabled" (the kit drops the page's
  aria-label "POL-A1 Routine categorization…: enabled" whenever a visible label is passed).
- Focal point (minor): the review queue starts at y≈830 (1440) / ≈1280 (1024) under a large explanatory loop with three
  lines of static copy per step and the metrics.
- Empty proposed section does not collapse when only captured corrections exist: title, 0, B tile, description, rule and
  an empty line (minor).
- Header action (minor): a lone outlined refresh icon; on a phone it drops to its own row, orphaned (`er/kn-390-t0.png`).
- Switching off a guardrail (e.g. POL-B2, new-vendor review) takes effect instantly with a success toast, no
  confirmation (minor; consequential).
- Skills (minor): versions read "vf26cbbe", "va76ef2c"; "Chief of Staff playbook" repeats the bot name beside it.
- Same test run drawn lime here (review panel, drawer) but neutral grey in the Rules table (minor, shared TestResults).
- "$2,500.00 or more" in the title and amount range, "$2,500 or more" in the sentence (minor, shared RuleSummary).
- Proposed-rule panel carries a 2px amber bar down its left edge (minor, shared Panel tone).
- The selected tab's count is a lime pill even when the number is the employee's move (kit Tabs, below).

## 3. Messages `/employee/messages`

Captured: `er/msg-1440.png`, `er/msg-unread-1440.png`, `er/msg-unread2-1440.png`, `er/msg-1024.png`,
`er/msg-390-listonly.png`, `er/msg-390-thread.png`, `er/msg-390-kerry.png`, `er/msg-nomatch.png`, `er/msg-typing.png`,
`er/msg-as-priya.png` (signed in as Priya Shah), `er/msg-askgrok-1440.png`, `er/persona-menu.png`. Audit: `b-msg.txt`
(clean at all widths). The unread state could not be captured: listing threads marks them read on the server, and the
dev build fetches twice, so the page always shows "All caught up"; colour judged from code.

Good: the best page in this group — a conventional two-pane inbox, quiet day separators, bot updates as ruled system
lines, client vs firm clearly separated, a composer with a clear disabled / enabled Send, a phone layout that switches
between list and thread with a back arrow, a sensible no-match state.

Problems:
- **Messages attributed to the wrong person (major, shared MessageThread).** Signed in as Priya Shah, Jordan Reyes's
  message is drawn as Priya's own right-hand bubble with no author (screen readers hear "You,"), while the thread list
  says "Jordan: …" (`er/msg-as-priya.png`).
- Dates (minor): one column mixes "just now" / "4d ago" with "Nov 17, 2026" / "Nov 6, 2026" (with the current year), in
  mono; at 1024 that pushes the client names to "Kerrytown Coffee Roaste…", "Northside Dental Stud…".
- Unread markers and "N unread" use the accent (teal = a bot is working) for a client message that waits on the employee
  (warn) (minor, from code).
- Responsive (minor): at 1024 the thread header wraps to four lines (~130px); at 390 page header + thread header leave
  ~300px of transcript and the placeholder wraps; the list view on a phone highlights a "selected" thread that is not open.
- "Draft with Grok" is a ghost button whose icon is a lime status square, so it reads as a status next to "● Healthy"
  (minor).

## 4. Firm admin `/employee/admin` (Integrations, Demo controls, Audit log, Team)

Captured: `er/adm-1440.png` (+tiles), `er/adm-1024.png` (+tiles), `er/adm-390.png` (+tiles), `er/adm-demo-1440.png`,
`er/adm-demo-390.png`, `er/adm-demo-paused.png`, `er/adm-audit-1440.png` (+tiles), `er/adm-audit-1024.png`,
`er/adm-audit-390.png`, `er/adm-team-1440.png`, `er/adm-team-390.png`, `er/adm-test-grok.png`,
`er/adm-test-webhook.png`, `er/adm-url-error.png`, `er/adm-fellback.png`, `er/adm-fellback-top.png`,
`er/adm-reset-confirm.png`, `er/adm-routine-connected.png`, `er/adm-routine-connected-top.png`,
`er/adm-disconnect-dialog.png`, `er/adm-loading.png`. Audit: `b-adm*.txt` (no contrast failures in text; placeholders not
measured).

Good: settings are ruled rows (label and description left, control right) as specified; secrets masked in mono with
reveal and copy; test results inline under the button with status code and latency; validation errors in place; the
driver fallback is explained in words; reset and disconnect sit behind ordinary confirmations; Team is a clean table.

Problems:
- **Emergency pause is a switch here (major).** Demo controls pauses every bot the moment the switch is flipped, no
  confirmation, while AI Workforce asks first; when on, the switch is lime (the "all good" colour) while shell, header and
  Workforce show the paused fleet in danger red (`er/adm-demo-paused.png`).
- **Webhook test toast contradicts the result (major).** With no routine connected the inline line says "The in-app runner
  accepted the test webhook"; the toast says "Bill to Pay (invoice → human decision → payment → learning): Grok Bot accepted
  the test webhook" — wrong actor, raw label with its flow in parentheses (also on "…routine saved")
  (`er/adm-test-webhook.png`, `er/adm-routine-connected-top.png`).
- **Audit log hides or cuts its key columns (major).** table-fixed at 64rem: at 1440 every Target reads "Kerrytown Coffee
  Roa…" and actors "Document Intelligence b…" while Time takes 140px of mono; at 1024 Target and Guardrail are
  off-screen; at 390 only Time and Actor show.
- Save buttons (minor): four on Integrations in three styles (primary md, primary sm ×2, secondary md ×2); disabled
  primaries are olive slabs that read as a different button rather than disabled.
- Driver naming inside admin (minor): "Grok API orchestration" (status strip) vs "Grok API" (preference); at 1024 the strip
  truncates it to "Grok API orchestr…".
- Eyebrow (minor): only this page in the group has one — "■ Arbor Ledger", the firm name repeated from the logo, with a
  decorative lime square; the title sits 26px lower than its siblings (Command Center / Workflows use the period).
- Demo controls shows "Workbook path on the server" with the absolute path including the macOS user name, wrapping over
  two lines (minor).
- Tab content widths jump: Integrations ends at ~1095px with a guide, Demo controls caps at 1024px, Audit and Team run to
  1408px (minor).
- Driver preference is a single choice built from `aria-pressed` toggle buttons that save on click, not a radio group
  (minor).
- Copy (minor): "single source of truth - open it…", "Nothing is lost - start the backend" use a spaced hyphen as a dash;
  straight and curly quotes mixed around "POST to". The audit trail shows backend titles such as "EMERGENCY PAUSE: …" in
  capitals (backend copy, outside these files).

## 5. 404 (`/employee/<unknown>`, `/<unknown>`, `/client/<unknown>`)

Captured: `er/404e-1440.png`, `er/404-1024.png`, `er/404-390.png`, `er/404c-1440.png` (light theme). Audit: `b-404*.txt`
(the two console errors are the expected 404 response: false positive).

Good: plain, correct, picks the theme by portal, offers both portals as ruled rows and one primary button.
Problems (minor): an unknown employee URL renders outside the employee shell (navigation gone); the list says
"Knowledge" where the nav says "Knowledge & Learning"; "Error 404" is a mono eyebrow; the dark primary button glows; the
logo link is a 22px-tall tap target; the browser tab title is the generic site title on every route.

## 6. Error state (API unreachable)

Captured: `er/err-workforce.png` (same for the other three routes). The provider shows a whole-portal "We can't reach the
Arbor Ledger API" card. Fine overall; it tells you to start the backend on port 8000 while showing the configured
address :8099 (minor).

## 7. Kit and shared issues seen on these pages (reported once, to their owners)

- Kit Switch: when a visible `label` is passed, the explicit `aria-label` is discarded (12 policy switches all "Enabled");
  hit area is 21px tall on a phone.
- Kit inputs: placeholder colour is ink-4, 2.35:1 dark / 2.41:1 light ("xai-…", "https://…", "Routine key", "Find a
  client", "Message Maya at…").
- Kit Tabs: the selected tab's count is a lime pill ("0", "1", "128"), so a zero or an employee-owned count is painted in
  the machine colour.
- Kit icon tiles: ConfirmDialog (danger) puts its warning icon in a tinted rounded square; EmptyState and ErrorState put
  icons in bordered squares; Callout adds a left bar and a gradient wash.
- Kit primary button (dark theme): lime glow shadow on every enabled primary; disabled = 45% opacity olive slab.
- Kit PageHeader eyebrow: decorative accent square that means nothing about whose move it is.
- Kit dates: `timeAgo` falls back to "Nov 17, 2026" (with year), `dateTime` prints "Nov 27, 5:24 PM" (no year); mono in
  some places, sans in others.
- Kit search fields: the native WebKit cancel "×" (bold white) appears in every `type="search"` input.
- Shared: FleetFlow order and truncation; "Waiting on accountant" / StatusChip "Needs accountant" for the viewer;
  MessageThread own-message logic; TestResults lime vs neutral; RuleSummary money format; Panel tone left bar; RefText
  links 16px tall on phones.
- Shell: identical document title on every route.
