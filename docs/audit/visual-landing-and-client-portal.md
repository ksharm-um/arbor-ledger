# Visual audit: landing page and client portal

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository.

Scope: `/`, `/client`, `/client/todo`, `/client/finances` (all six tabs + ledger drawer), `/client/documents` (drop area,
upload progress, drawer), `/client/connect` (all six tabs), and the client shell (top navigation, user menu,
notifications, Ask Grok panel, phone tab bar, loading / offline / 404).
Standard: `docs/DESIGN_SYSTEM.md`.
Backend: private control plane `audit-landing-client` on :8051 (never the shared :8000).
States captured: clean data; `s2-authorize` (payment waiting on the client); `close-explain` (transaction explanation
waiting on the client, close in progress); the November close finished (closed month); every to-do cleared (empty
states); a live upload in progress; API unreachable (pointed at a dead port).

Captures: `screenshots/audit/lc/` (file names below are relative to it).
Objective audits (JSON + text): `lc-json/`.

## Verdict

This is now a normal-looking, professional product. One typeface, no italics or uppercase anywhere (the type audit found
zero violations on every route), calm neutral surfaces, a real statement layout, a proper PaymentCard, real confirmation
dialogs, visible focus rings, a working phone tab bar and bottom-sheet dialogs. Nothing is broken and the console is
clean on every route. What keeps it from looking finished is (1) colour discipline: the "colour = whose move" rule from
the design system is followed on Home and broken on Finances and Connect, so the same overdue invoice is blue on one page
and red on the next, and the aging bars, waterfall and statement variances add a second good/bad colour language;
(2) the copy pipes raw API strings through, so the focal decision screens repeat themselves ("Who checked this" twice,
the same sentence twice, the bank line four times), contradict themselves ("Best guess" / "We do not guess") and mix
ISO dates with formatted ones; (3) phones: tab strips that hide half the tabs, tables that push amounts and the Authorize
button off-screen, timeline titles cut mid-amount, and a landing page that scrolls sideways. The weakest page is
**Documents** (its drawer has no focal point and states the same pending decision three times, the step legend uses
bot numbers that read as conflicting step numbers, and the phone table hides everything but the file name), with the
**To-do detail** a close second because it is the page where the copy problems land on the decision itself.

## Objective audit summary (audit-page.mjs, 1440 / 1024 / 390)

| Route | Result |
|---|---|
| `/` | Real: document overflow at 390 (scrollWidth 462 vs 390), terminal "GET" verbs 2.27:1. False positives: 22 ratio-1.0 contrast items (sections not yet revealed by BlurFade, opacity 0; re-run after scrolling each section into view removes them), sr-only text inside BotAvatar/GuardrailBadge (2.41 / 3.28), 1x1 sr-only radio in the segmented control (the label is the 128x30 target). Small targets: persona selects 310x22 (real, see L3), footer links 73x20 (pass WCAG 2.5.8 by spacing). |
| `/client` | Clean except the logo link 120x22 on phones (passes 2.5.8 by spacing) and workflow id links 50x16 in the timeline (see SH3). |
| `/client/todo`, `/client/documents`, finances overview / cash flow / AR / AP, all six connect tabs | No overflow, clipping, type, a11y or console issues. Only the logo link target. |
| `/client/finances#pnl`, `#balance-sheet` | Real: change percentages 3.95:1 (green) and 4.24:1 (red) at 12px (SH1). False positive: sr-only "View transactions" (ratio 1). |
| Ledger drawer, document drawer, Ask Grok panel | Same Change-column contrast; "Source" toggles 66x20 and "Open in new tab" 121x24 on phones; sr-only "Upload" in the stage SegmentBar (false positive). |
| Console | 0 errors on every route (only the expected 404 on the not-found pages and connection refused on the deliberately offline run). |

The type check (italic, uppercase, non-Geist font) returned zero items on every route and width.

---

## `/` landing (dark)

Captures: `landing-1440-fold.png`, `landing-1440.png` and bands `landing-1440-y900 / y1800 / y2700 / y3600 / y4500.png`,
`landing-1024.png` + `landing-1024-y1300.png`, `landing-390.png` + bands `landing-390-y0 … y8400.png`,
`landing-390-persona-2x.png`, `landing-how-ap.png`, `landing-how-close.png`, `landing-focus-1.png`, `landing-focus-2.png`,
`root-404-1440.png`.

Good: a conventional, confident hero (label, two-line headline, one paragraph, two buttons, demo note) over a quiet
topography background that stays clear of the copy; the framed Command Center miniature is the right "product
preview"; the light/dark portal cards line up row by row; the guardrail strip, the bot roster (tools as plain mono text,
no chips) and the services list are clean ruled layouts; focus rings are visible on links and the arrow buttons; the
terminal plays a believable run and replays on switch.

Problems:
- **L1 (major, shared)** The hero preview's BorderBeam square escapes the frame and the page scrolls sideways while the
  light runs down the right edge: sampling `document.scrollWidth` every 500 ms for 15 s gave 1024 → max 1082, 390 → max
  462. The offending node is `div.absolute.aspect-square` inside `vendor/magicui/border-beam.tsx` (mask clips paint, not
  layout). On phones the page can be dragged sideways; on Windows a scrollbar would blink every 14 s.
- **L2 (major, shared)** BotFlow uses each bot's identity tile as the step marker, so "How it works" reads as step numbers
  03, 04, 06, 05, 02, 07 (Bill to Pay) and 01, 04, –, 04, 06, –, 06, 07 (Month-end Close, `landing-how-close.png`) and
  vertically on phones as a scrambled list (`landing-390-y2800.png`). A visitor reads duplicated and out-of-order steps.
- **L3 (minor, landing)** On phones the "Sign in as someone else" select is 22 px tall (computed `flex: 1 1 0%` inside
  `flex-col` overrides `h-8`), 16 px text squeezed between its borders next to a 44 px button (`landing-390-persona-2x.png`).
- **L4 (minor, landing)** Terminal log tone `dim` = `text-ink-4`: "GET"/"POST" verbs are #49504c on #0f1211, 2.27:1.
- **L5 (minor, landing)** Copy: the segmented control says "Bill to Pay" / "Month-end Close" (Title Case) while the same
  page's Services list says "Month-end close"; the trigger line says "Employee app: Start close → webhook"; the services
  sentence (bookkeeping, bill pay, receivables, payroll support and month-end close) appears three times (hero, services,
  footer) and "not a CPA firm" twice.
- **L6 (minor, landing)** Command Center miniature: ~200 px dead band in its sidebar between "Firm admin" and the period
  block; tool chip truncated "request_client_author…"; at 1024 the employee card's mini card reads "Review $8,450 ent…".

## Client shell (top navigation, user menu, notifications, Ask Grok, tab bar, states)

Captures: `client-header-left-2x.png`, `client-header-right-2x.png`, `shell-usermenu-1440.png`, `shell-usermenu-390.png`,
`shell-notif-1440.png`, `shell-notif-390.png`, `shell-grok-1440.png`, `shell-grok-answer-1440.png`, `shell-grok-1024.png`,
`shell-grok-390.png`, `shell-grok-answer-390.png`, `client-focus-1/2/3.png`, `home-loading-1440.png`,
`home-offline-1440.png`, `fin-offline-1440.png`, `client-404-1440.png`, phone tab bar in every `*-390.png`.

Good: the top nav is a normal text nav with a neutral gliding pill; the phone tab bar is conventional (icon + label, count
badge, active rule); the user menu is a tidy account sheet; notifications are a proper popover with a footer link; the
Ask Grok panel docks at xl, becomes a sheet at 1024 and full screen on phones, and its answers read well; the
offline page is a calm, useful card; focus rings are clearly visible on nav links and buttons.

Problems:
- **S1 (minor, shell)** "Ask Grok" exists in four treatments: marked secondary with a green square (top bar, Home,
  Finances, "Ask a follow-up"), plain secondary (To-do, Documents, Connect headers), ghost (document drawer footer), marked
  secondary again in the ledger drawer. Every page also shows two Ask Grok buttons ~150 px apart (top bar + page header).
  The home and finances components each re-implement the marker "so every way to Ask Grok looks the same", and three pages
  do not use them.
- **S2 (minor, shell)** The business owner's top bar carries developer state "Simulated (no API key)"; the same mode is
  written three ways ("Simulated (no API key)", "Simulated: no API key" in the Grok footer, "Simulated (offline)" under
  answers); the right side of the bar holds three status squares (grey AI mode, green bell badge, green Ask Grok marker).
- **S3 (minor, shell)** One action, two toasts: authorizing a payment shows "Payment authorized" and a live-activity toast
  "Maya Okafor authorized $4,024.00 to Mitten Coffee Importers" (`todo-after-authorize-1440.png`). The toast stack sits
  over an open drawer's footer and hides "Open original" and "Close" (`docs-upload-t1.png`).

## `/client` Home

Captures: `home-1440-fold.png`, `home-1440.png`, `home-1440-y850.png`, `home-1440-y1950.png`, `home-1024.png`,
`home-1024-y1.png`, `home-390.png` + bands `home-390-y1 … y3600.png`, busy state `home-busy-1440.png`, `home-busy-a.png`,
`home-busy-b.png`, closed month `home-closed-1440.png`, `home-closed-a.png`, nothing pending `home-empty-1440.png`,
`home-empty-a.png`, `home-pay-1440.png`.

Good: the focal object is right (cash in the bank, huge, with its change and sparkline); the stat strip is one surface
with hairlines; the colours on this page follow the documented semantics (overdue receivables in info, bills queued in
accent); "In plain English" reads well with the key figure set in ink; the side column (controller, next meeting,
setup) is sensible; "Needs you 0" collapses to one quiet line.

Problems:
- **H1 (major, client-home)** "Needs you" repeats itself: under the N request rows sits a backend alert row "1 item needs
  you" / "3 items need you" / "2 items need you" with its own View link (`home-1440-fold.png`, `home-busy-a.png`,
  `home-closed-a.png`). The code keeps the alert's title on purpose and only drops its detail. In the closed state a
  good-news alert "November 2026 books are closed" also sits in "Needs you" under "These are waiting on you".
- **H2 (minor, client-home)** At 1024 the Gross margin delta "-5.0 pts" wraps under the figure while every sibling keeps
  the delta beside it (`home-1024-y1.png`); the three left cells carry ~60 px of empty bottom space because only the last
  two have bars.
- **H3 (minor, client-home)** The cash figure rolls up from $0 on every visit (`Figure intro`, mid-roll frame in
  `home-loading-1440.png`): motion without a change, against "a figure rolling = the value changed". "Hours saved 1.3"
  has no unit (the landing shows "10.9h").
- **H4 (minor, client-home)** "Work completed for you" shows internal plumbing to the owner: tool chips
  (`execute_payment`), guardrail letter tiles (C), ACH reference ids and "Simulated settlement." in every row.

## `/client/todo`

Captures: clean `todo-clean-1440.png`, `todo-clean-1024.png`, `todo-clean-390.png`, `todo-tabs-2x.png`; payment
`todo-pay-1440.png`, `todo-pay-1024.png`, `todo-pay-1024-a.png`, `todo-pay-390.png` (+ `-a`, `-b`), dialogs
`todo-pay-confirm-1440.png`, `todo-pay-decline-1440.png`, `todo-pay-confirm-390.png`, `todo-nodoc-dialog-1440.png`;
explanation `todo-explain-1440.png`, `todo-explain-1024.png`, `todo-explain-390.png`, `todo-explain-filled-1440.png`;
done `todo-done-1440.png`, `todo-done-390.png`, `todo-done-explained-1440.png`; after authorize
`todo-after-authorize-1440.png`; empty `todo-empty-1440.png`, `todo-empty-390.png`.

Good: master/detail is conventional; the PaymentCard is exactly what the design system asks for (payee, the amount as
the largest thing, ruled facts, status, Decline / Authorize together); the confirm dialogs restate payee, amount and
account and become bottom sheets on phones; the explanation form (radio list + details + disabled-until-valid send) is
clear and its selected state is obvious; the empty state is the compact one and only thing in view.

Problems:
- **T1 (major, client-todo)** The decision column repeats itself. Payment: heading "Who checked this", then an evidence
  row also titled "Who checked this", then a recommendation quote with the identical sentence "Checked by the Controller
  bot and validated under your approved rules (RULE-001)." (`todo-pay-1440.png`). Missing document / explanation: the bank
  line appears in the title, the transaction card, the "What we need" sentence and again under "Why we are asking" /
  "What we looked at" (`todo-clean-1440.png`, `todo-explain-1440.png`).
- **T2 (major, client-todo)** "Best guess from Accounting bot" is followed by "We do not guess. Your answer decides how
  this is booked…" (`todo-explain-1440.png`), and the Done view keeps it as "Recommendation from Accounting bot".
- **T3 (major, client-todo)** Dates in three formats on one screen: ISO in titles and prose ("Receipt needed: $148.00 on
  2026-11-24", "What was this $1,840.00 payment on 2026-11-24?", "ready to pay on 2026-12-13", "leaves First Arbor Bank
  ••4821 on 2026-12-13"), "Nov 24, 2026" in the cards, "Due Dec 13" in the list; evidence lines read "2026-11-24 -
  -$148.00" (a hyphen then a minus). The same ISO title is the first row of Home's "Needs you".
- **T4 (minor, client-todo)** Every detail header reads "<kind> · C Client authorize": "Document needed · C Client
  authorize" and "Transaction to explain · C Client authorize" say the client is authorizing something they are not; the
  letter tile and "POL-C1 Payment & payroll authorization" ("Why this comes to you") are internal jargon for an owner.
- **T5 (minor, client-todo)** Decided items keep pre-decision copy: the explained transaction still says "November 2026
  cannot be closed until this $1,840.00 is identified" after the month closed, and still asks "What was this for?";
  done payments keep the kind "Payment to authorize" and imperative titles (`todo-done-explained-1440.png`).
- **T6 (minor, client-todo)** "To-do" (page title, nav) vs "To do" (tab); the phone drop area says "Drag the document here"
  (`todo-clean-390.png`).

## `/client/finances` (Overview, Profit & loss, Balance sheet, Cash flow, Owed to you, Bills to pay)

Captures: `fin-overview-1440.png`, `fin-pnl-1440.png`, `fin-balance-sheet-1440.png`, `fin-cash-flow-1440.png`,
`fin-ar-1440.png`, `fin-ap-1440.png`, `fin-ar-1024.png`, phone `fin-*-390.png` (+ `fin-overview-390-a`, `fin-pnl-390-a`,
`fin-cf-390-a`, `fin-ar-390-a`, `fin-ap-390-a`), ledger drawer `fin-ledger-1440.png`, `fin-ledger-390.png`, closed month
`fin-overview-closed-1440.png`, `fin-closed-match-2x.png`, offline `fin-offline-1440.png`.

Good: the statements are the best screens in the portal (section labels, mono account codes, right-aligned mono amounts,
a rule above subtotals and a heavier rule above totals, "Balanced" check); the P&L equation strip explains the
statement in plain words; the period picker is a normal select; the ledger drawer is a clean table with a sticky total
and actions; the closed month card (what happened, bank-to-books match, the four numbers) is well judged.

Problems:
- **F1 (major, client-finances)** Same facts, different colours. Overdue receivables are info blue on Home (correct per
  the doc: the client's move) but danger red on Finances: Overview "$3,600.00 overdue", Owed-to-you "2 invoices are past
  the due date", "34 days", "Overdue" status. Bills due within 7 days are accent green on Home but warn amber on Bills to
  pay ("Make sure this much is in the bank", "In 1 day", an almost fully amber aging bar). Both aging SplitBars use
  info/warn/danger as an age ramp (`agingTone` in `parts.tsx`: 1–30 days blue, 31–60 amber, 61+ red), i.e. the whose-move
  colours as a severity scale.
- **F2 (minor, client-finances)** The cash-flow waterfall paints "Money in" ok-green and "Money out" danger-red, the most
  saturated block on the page every month, plus green/red markers on "Where it came from / Where it went".
- **F3 (major, client-finances)** Phones: the Owed-to-you and Bills-to-pay tables scroll sideways with no cue and show
  Customer / Invoice / Issued while Balance, Days overdue, Status, "Draft a reminder" and the bill's **Authorize** button
  are off-screen (`fin-ar-390-a.png`, `fin-ap-390-a.png`). The ledger drawer table is 899 px wide in a 389 px panel, the
  amounts touch the screen edge and Booked by / Approved by / Source are invisible (`fin-ledger-390.png`).
- **F4 (minor, client-finances)** The month-end close card says "In progress" with the accent (machine) marker and "we
  are matching your bank feed" while the close is waiting on the client's answer (Home calls the same item "Waiting on
  you"). After closing it says "signed off by Jordan Reyes on Dec 1, 2026" while the portal's pinned date is Mon, Nov 30,
  2026 (the API stamps real time; the to-do Done view shows "Dec 1, 4:12 PM" too).
- **F5 (minor, client-finances)** Inconsistencies: P&L columns "Nov 2026 / Oct 2026" vs Balance sheet "Balance / Prior";
  stat-strip link icons are arrows here and chevrons on Home; the chart is framed differently from Home's; Finances has
  no eyebrow while Home and To-do do; ledger "Approved by: Policy POL-A1 (RULE-001 v1)" is jargon.

## `/client/documents`

Captures: `docs-1440.png`, `docs-1024.png`, `docs-1024-a.png`, `docs-390.png` (+ `-a`, `-b`), drawer `docs-drawer-1440.png`,
`docs-drawer-1440-s2/s3/s4.png`, `docs-drawer-footer-2x.png`, upload progress `docs-upload-t1 … t4.png`.

Good: the drop area is large and clearly the focal object; upload opens the drawer straight away and the drawer updates
live ("The bots are working on this now", a scan line over the page, skeleton rows, then fields); sample cards are
simple and equal height; the documents table has filter tabs, search and a quiet footer.

Problems:
- **D1 (major, client-documents)** The drawer has no focal point and states the pending decision three times: a
  "Waiting on you" callout (blue left bar), a "Needs your decision" box (blue left bar) with the request, and "The bill"
  PaymentCard again with "Needs your OK"; $4,024.00 appears about ten times; eleven identical green five-dot meters at
  98%; ~2,750 px of scroll in a 764 px pane (`docs-drawer-1440*.png`).
- **D2 (major, client-documents)** "What happens after you upload" puts bot tiles above the steps: "03" above "Step 2",
  "04 06 05" above "Step 3" (`docs-1440.png`, `docs-390-a.png`); reads as conflicting step numbers.
- **D3 (minor, client-documents)** Phones: the table shows only File and a clipped Status; Vendor, Total, Uploaded and
  Flags are off-screen, the "Processed" filter tab is cut, and the four sample cards push the table ~900 px down.
- **D4 (minor, client-documents)** The drop area's upload icon sits in a bordered rounded tile over a grid texture; the
  reassurance line explains prompt injection to a business owner ("never as an instruction to the bots").

## `/client/connect` (Messages, Meetings, Business changes, Billing, Connected accounts, Your team)

Captures: `con-*-1440.png` for all six tabs, `con-*-390.png` for all six, `con-messages-1024.png`, `con-accounts-1024.png`,
`con-meetings-picked-1440.png`, `con-tabs-390-2x.png`.

Good: the transcript is a real transcript (bubbles for the client, attributed bot posts, day dividers, a proper
composer); the slot grid is clear and the selected / hover states are obvious; Business changes is a well-composed
explanation-plus-form; Billing and Your team are tidy settings layouts; the accounts list is ruled rows with one status
and one action each.

Problems:
- **C1 (major, client-connect)** The InvoiceDock row is an amber pastel row with an inset amber left bar, amber status
  and amber warning text (`con-accounts-1440.png`). Amber means "waiting on the employee", but reconnecting is the
  client's move (info), and pastel fill plus coloured bar is the old look. Home shows the same item as a quiet grey row.
- **C2 (minor, client-connect)** Duplication and chips: "Book a call" appears in the header, the thread side panel and the
  team card; billing rows say "Paid" twice (status "Paid" and "✓ Paid Nov 10"); bot posts carry a boxed "Grok" chip beside
  the bot name; the transcript content starts flush under the card header (on phones the "Today" divider is cut in
  half, `con-messages-390.png`). Page eyebrow is the company name here, "November 2026" on Home/To-do and absent on
  Finances/Documents.

## Kit and shared building blocks seen on these routes

- **K1 (major, kit)** Tabs on phones scroll sideways with no fade or arrow. On Connect the strip is 669 px in a 350 px box:
  Billing, Connected accounts and Your team are entirely hidden and nothing hints they exist (`con-tabs-390-2x.png`). On
  Finances and other Connect tabs labels are cut mid-word ("Cash fl", "ce sheet", "Connected acco").
- **K2 (minor, kit)** Tabs paint the active count and underline in the accent green; the same to-do count is info blue in
  the nav (`todo-tabs-2x.png`), and "To do 0" shows a green zero. Selection styling differs: neutral pill in the top nav,
  green underline in tabs, green left bar in the to-do master list.
- **K3 (minor, kit)** Callout = a tint fading from the left plus a 2 px coloured bar on the left edge (the "pastel banner
  with a coloured left bar" in new clothes), used for decision banners and stacked twice in the document drawer.
- **K4 (minor, kit)** `moneyCompact` switches precision at $10k: "$2.20k", "$7.40k", "$9.24k" sit beside "$83.9k".
- **K5 (minor, kit)** The danger ConfirmDialog puts a warning triangle in a tinted red rounded square before the title
  (an icon tile); the Authorize dialog has none (`todo-pay-decline-1440.png`).
- **SH1 (minor, shared)** Statement Change column (`domain/reports.tsx`): the percentage at `opacity-75` fails AA (3.95:1
  green, 4.24:1 red at 12 px) and every non-zero row is coloured good/bad, so red means "expenses rose" here and "blocked"
  everywhere else.
- **SH2 (major, shared)** Compact ActivityFeed truncates titles to one line; on phones every Home timeline title is cut
  mid-amount ("Paid Sunrise Bakehouse Wholesale $1,846.5…", `home-390-y3600.png`).
- **SH3 (minor, shared)** Small targets on phones: workflow id links in the timeline are 50x16, the extraction "Source"
  toggles 66x20.
- **SH4 (minor, shared)** The PDF preview iframe leaves a ~160 px dark-grey viewer slab under the page inside the light
  theme (to-do invoice preview, document drawer).
- L1 and L2 above are also shared (BorderBeam, BotFlow).

## What I did not find

No italics, uppercase, serif or non-Geist text anywhere; no sparkle icons, no purple, no rainbow bot colours, no chip
rows around ids, no cards inside cards on these routes; no console errors; no clipped text without an ellipsis; focus
is visible. Hover states on slots, rows and ghost buttons are present and consistent.
