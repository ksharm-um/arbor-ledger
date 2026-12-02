# Arbor Ledger design system

The visual language for every interface: the landing page, the client portal and the employee portal.
Tokens and kit styles live in `frontend/src/app/globals.css`; a live reference of both themes is at `/design`.

The goal is a **normal, professional product that is obviously functional**: the kind of interface a well-run software
company ships. Conventional patterns, one typeface, a restrained palette, careful spacing, and a small amount of motion
that means something. Nothing quirky, nothing skeuomorphic, nothing that makes a visitor wonder how a control works.

Component references (read the ones you use):

- `docs/FRONTEND_KIT_UI.md` — kit: Button, Card, Badge, Stat, Tabs, Modal, Drawer, Field, Table, …
- `docs/FRONTEND_FX.md` and `docs/FRONTEND_FX_AGENTIC.md` — shared building blocks: Figure, meters, Section, BotFlow, ToolCall, PaymentCard, …
- `docs/FRONTEND_KIT_DOMAIN.md` — domain components: StatusChip, BotAvatar, WorkflowStepper, ActivityFeed, reports, …
- `docs/FRONTEND_SHELL.md` — the two shells and what a page gets from them
- `docs/vendor/*.md` — vendored components from React Bits, Magic UI, the 21st.dev listings and Uiverse

## 1. What this replaces

The first build had the look of a generated dashboard. These are the tells; none of them may come back:

- system font, stock Tailwind slate and blue, a violet "AI" colour, the sparkle icon
- every block a rounded card with a faint shadow; grids of identical stat cards
- pastel pill badges with coloured dots, several per row; ids and metadata rendered as chips
- an icon in a tinted rounded square in front of every heading
- stacked pastel alert banners; a large centred empty state in every card
- seven rainbow colours for seven bots; coloured left bars on every feed item
- a centred hero with a row of pills under it
- no focal point: every block the same weight

Equally unwanted, from the opposite direction: decorative or "clever" design. No serif display type, **no italics**, no
uppercase mono labels, no stamps, perforated slips, split-flap boards, hand-drawn marker strokes, novelty toggles or
press-and-hold buttons. If a control is unusual enough that someone could doubt it works, use the ordinary one.

## 2. Principles

1. **Normal patterns, done properly.** Navigation, tables, forms, dialogs, buttons and menus look and behave the way
   people expect. Every action is a clearly labelled button that works on the first click; consequential actions get an
   ordinary confirmation dialog.
2. **One signal colour, and colour means whose move it is.** Neutral ink does almost everything. Colour appears only to
   say who has to act: `accent` / `ok` the machine is handling it · `warn` the firm's employee · `info` the client ·
   `danger` blocked. Guardrail classes map onto the same four: A = ok, B = warn, C = info, D = danger.
3. **Structure from spacing and hairlines.** Sections are separated by whitespace and 1px rules. A card is for an object
   you can act on or a self-contained panel (a table, a chart, a form), not a default wrapper around every block. Never a
   card inside a card: use a rule or a `bg-well` inset.
4. **One typeface.** Geist for the whole interface, upright, in sentence case. Geist Mono only for data: ids, amounts in
   tables, timestamps, account codes, tool names, keyboard hints.
5. **Numbers are the product.** Headline figures are large, tabular and tight (`ui-figure`); columns of money are mono
   and right-aligned (`ui-num`, `<Td numeric>`). A number that changes animates to its new value.
6. **One focal object per view.** Decide what the page is for and give that thing the size. Everything else is quieter
   and denser. If several sections are empty, they collapse into one quiet line.
7. **Motion is quiet and means something.** A light along a border = a bot is working on this now. A beam between two
   nodes = a handoff. A figure rolling = the value changed. A row sliding in = it just happened. Sections fade in once.
   Nothing else moves inside the portals. The landing page may use more, in the same vocabulary. Everything respects
   `prefers-reduced-motion`.
8. **Two themes.** The client portal is light: off-white canvas, white surfaces, black primary buttons, a green accent.
   The employee portal and the landing page are dark: near-black canvas with one lime signal colour. Both use the same
   tokens and components; only the values differ.

## 3. Themes and tokens

Themes are set with `<ThemeScope theme="paper" | "console">` from `@/lib/theme` ("paper" is the light theme,
"console" the dark one). **The portal layouts already apply them** (PortalProvider wraps the client portal in "paper"
and the employee portal in "console", with `root`), so portal pages never add their own scope. Only the landing page
`/`, which has no provider, wraps itself in `<ThemeScope theme="console" root>`. Scopes nest (a light preview inside the
dark portal gets its own `<ThemeScope theme="paper">`). Overlays read the nearest scope.

| Token utilities | Meaning |
|---|---|
| `bg-canvas` | the page |
| `bg-surface`, `bg-surface-hover` | panels and their hover |
| `bg-raised` | popovers, modals, drawers |
| `bg-well` | inset areas: code, table footers, quiet fills |
| `bg-hover` | translucent hover wash for rows and ghost controls |
| `bg-field` | inputs |
| `text-ink`, `text-ink-2`, `text-ink-3`, `text-ink-4` | primary, secondary, tertiary (labels, meta), disabled |
| `border-line`, `border-line-2` | hairline, stronger hairline |
| `bg-accent`, `text-accent-fg`, `bg-accent-soft`, `bg-accent-muted`, `border-accent-line`, `text-on-accent` | the signal colour |
| `bg-ok`, `text-ok-fg`, `bg-ok-soft`, `border-ok-line` and the same for `warn`, `info`, `danger` | status: solid / text / tint / border |
| `text-on-solid` | text on a solid status fill |
| `bg-invert`, `text-on-invert` | the primary-button pair (black on light, lime on dark) |
| `text-chart-1` … `text-chart-4`, `fill-chart-1` … | chart series: primary, quiet comparison, signal, second signal |
| `shadow-card`, `shadow-pop`, `shadow-float`, `shadow-glow` | elevation (the dark theme uses borders; shadows are for overlays) |
| `rounded-[var(--r-ctl)]`, `rounded-[var(--r-card)]` | control and card radius |
| `paper:` and `console:` variants | a utility for one theme only |

The stock Tailwind palette does not exist in this project: `bg-slate-100`, `text-blue-600`, `bg-violet-50` generate
nothing. `white` and `black` exist for the rare literal case (a document page is white in both themes).

Textures (decorative layers for the landing page and large empty areas; put them on an absolutely positioned element and
fade them with a mask): `tx-dots`, `tx-grid`, `tx-ledger`, `tx-hatch` + `mask-fade-b`, `mask-fade-t`, `mask-fade-r`,
`mask-fade-x`, `mask-fade-y`, `mask-radial`. `rule-fade` is a hairline that fades at both ends.

Animations: `animate-fade-in`, `animate-slide-up`, `animate-slide-in-right`, `animate-rise` (entrance),
`animate-pulse-dot`, `animate-ping-slow`, `animate-scan`, `animate-caret`, `animate-sheen`.

## 4. Type

| Use | How |
|---|---|
| Small label (eyebrows, field names, stat labels, column heads) | `ui-label` — 12px, medium, `text-ink-3`, sentence case |
| Page title | `ui-title` via `PageHeader` / `Masthead` — 24 to 30px, semibold, tight tracking |
| Landing headline | 48 to 72px, semibold, `tracking-[-0.04em]`, `leading-[1.02]` |
| Headline figure | `ui-figure` + a size (`text-3xl` … `text-6xl`) |
| Section title | `text-sm font-semibold tracking-tight text-ink` (or `text-base`) |
| Body | `text-sm text-ink-2`; longer explanatory copy `text-[0.9375rem] leading-relaxed` |
| Meta | `text-xs text-ink-3` |
| Ids, refs, tool names, timestamps, account codes | `font-mono text-xs text-ink-3` (`ui-mono`), no chip around them |
| Money in tables | `<Td numeric>` / `ui-num` (mono, tabular, right-aligned) |
| Keyboard hints | `ui-kbd` |

Sentence case everywhere. No italics, no uppercase text, no serif, no emoji. Emphasis is weight (`font-medium`,
`font-semibold`) and ink level, nothing else.

## 5. Layout

- **Client portal (light):** top navigation, no sidebar. Content column `max-w-6xl`, comfortable: sections 40–56px apart.
- **Employee portal (dark):** navigation sidebar on the left, a search / command bar on top. Content is fluid to about
  100rem and dense: sections 24–32px apart, table rows 36–40px.
- A page starts with a `PageHeader` (or `Masthead` when the header carries a figure), then `Section`s. A `Section` is a
  small title with an optional action, a hairline, then content. It is the default container.
- Stats go in a `StatStrip` (one surface, hairline dividers). A grid of separate stat cards is not used.
- Tables sit edge-to-edge in a `Card padded={false}` or directly in a `Section`. Sentence-case column heads, hairline
  rows, row actions in a trailing column.
- Empty: one quiet line (`EmptyLine`), or the compact `EmptyState` when it is the only thing in the view.
- Responsive: every page works from 360px. Both shells make their content column a query container, so `@md:`,
  `@lg:`, `@4xl:` … variants respond to the space the page really has (it shrinks when the Ask Grok panel docks beside
  it). Prefer them over viewport breakpoints for page layout. Wide tables scroll inside their wrapper. Because the
  column is a query container it is also the containing block for `position: fixed` descendants: never use
  `position: fixed` inside a page; overlays go through the kit's `Modal` / `Drawer`, which render outside the column.
- The shells supply the outer frame: client column `max-w-6xl` with its padding, employee column `max-w-[100rem]` with
  its padding. Pages add no container, background or outer padding of their own, and set their own section spacing.

## 6. Recurring patterns

**Status.** A status is a small square marker plus words, in running text or a table cell (`StatusChip`). A boxed `Badge`
is for the few things that must stand out. One status per row; never a row of chips. Running states pulse.

**Guardrail class.** A 16px letter tile coloured by class (A ok, B warn, C info, D danger), optionally followed by its
label (`GuardrailBadge`).

**Bots.** A bot is a numbered tile, `01`–`07`, neutral (`BotAvatar`). State is shown on the tile (a light on its border
while working, a marker when waiting or blocked), not by giving each bot its own hue. People are initials in a circle.
No sparkle icon and no purple anywhere: Grok is named in words and shown by the tiles.

**Activity.** A timeline: time, a thin rail with a node per event, one sentence, one quiet detail line. Ids are mono text
in the detail line. A tool call is one `ToolCall` chip. No coloured side bars, no chip rows.

**A decision.** The thing a human must decide is the focal object of its page: evidence on one side (the source
document, extraction with source snippets), the proposal on the other (journal entry, reasons, policy), and the actions
together at the bottom: one primary button, the alternatives as secondary buttons, each consequential one confirmed in
the existing dialog.

**A payment.** A `PaymentCard`: payee, the amount as the largest thing on it, the invoice facts in ruled rows, the
status, and the Authorize / Decline buttons.

**Statements.** Profit and loss, balance sheet and cash flow are clean tables in a card: section labels, account rows
with the code in mono, amounts right-aligned in mono, a rule above subtotals and a heavier rule above totals.

**Icons.** lucide, 16px, `strokeWidth={1.75}`, `text-ink-3`, beside text. Never inside a tinted square. Most headings
have no icon.

**Buttons.** One primary per region. Secondary for the alternative, ghost for tertiary and row actions. `danger` only on
the final step of a destructive flow. Every button says what it does.

## 7. Shared building blocks

Built in `frontend/src/components/fx`:

| Component | What it is |
|---|---|
| `Figure` | headline number that animates to its value; formats money, compact money, percent, points, integers |
| `SegmentBar`, `DotMeter`, `SplitBar`, `Ring`, `Sparkbars` | small instruments: discrete progress, one dot per item, proportional parts, a ring gauge, a tiny trend |
| `Masthead`, `Section`, `Panel`, `EmptyLine`, `KeyValueStrip`, `Texture`, `Reveal`, `RevealGroup`, `LiveDot`, `RefText`, `Rule` | page structure and quiet details |
| `WorkingBorder`, `ScanOverlay`, `GlowCard` | a light on the border of what a bot is working on; a scan line over a document being read; a card whose border lights softly near the pointer (landing page, the one card that needs a decision) |
| `BotFlow`, `FleetFlow`, `flowFromWorkflow`, `WORKFLOW_BLUEPRINTS` | diagrams of work moving between people and bots, with a beam on the live edge; the mapper from real workflow steps; the two workflows as static definitions |
| `ToolCall`, `Thinking`, `WorkingRow`, `WhoseMove` | a tool-call chip, a "thinking" line, a "bot is working" row, whose move it is |
| `PaymentCard` | the payment summary a client authorizes |

## 8. Where the four libraries are used

| Source | Used for |
|---|---|
| **React Bits** (primary) | Counter / CountUp (figures), StatusMark (step status), LatticeLoader and ThoughtLine (bots at work, assistant thinking), CallChip (tool calls), AnimatedList (lists with keyboard selection), PromptBar (assistant composer), SwipeToast (toast look), WarmTooltip, GlideSelect, Stepper, SpotlightCard, BorderGlow, StarBorder, GradualBlur, MagicBento, BlurText, ShinyText, ScrollReveal / AnimatedContent, and one WebGL background in the landing hero |
| **Magic UI** | AnimatedBeam (every handoff diagram), BorderBeam (working now), NumberTicker, AnimatedList (live feed), Marquee, Terminal, BlurFade (section entrances), dot / grid patterns, Safari frame, circular progress, ShineBorder |
| **21st.dev listings** | command palette (cmdk), text shimmer, gliding tab background, sliding numbers, loaders, file drop area, timeline, glowing effect |
| **Uiverse** | arrow button (calls to action), drawn checkbox, segmented choice, hint tooltip, loaders, notice card, background patterns |

Not used inside the product, even though some are vendored for reference: split-flap text, masked / gradient headings,
fold and scramble text, tear-off tickets, hold or slide to confirm, fuse buttons, jelly / squish / rubber controls,
folders, the master switch, marker highlights, confetti.

Budget: at most one WebGL background per page, and only on the landing page. Inside the portals, at most a few things
may be moving at once in a resting view.

## 9. Page direction

Every page keeps all of its current behaviour (see section 10). What changes is composition and look.

### Landing `/` (dark)

A conventional product landing page, done well.

1. Top bar: mark and name left; the two portal links and the AI mode right.
2. Hero: a small label, a large bold headline (two lines at most), one paragraph, and the two ways in as buttons.
   Beside or below it a product preview: a framed, composed miniature of the employee Command Center with a light
   travelling its border. Behind the hero one React Bits background at low intensity, masked to fade out.
3. Two portals: the client portal as a light card and the employee portal as a dark card, side by side, each with a
   short description, a small preview, the persona picker and its enter button.
4. How it works: Bill to Pay and Month-end Close as `BotFlow` diagrams with a segmented switch, each step naming its
   actor and guardrail class; beside them a terminal playing the loop (webhook, brief, tool calls, wait for the human).
5. Guardrails: the four classes as one ruled four-column strip with their letter tiles.
6. The seven bots: a simple roster (number, name, role, scoped tools) and a marquee of the work they handle.
7. Footer: AI mode, "fictional data, no real money moves", "not a CPA firm".

### Client portal (light)

**Home.** Page header with the greeting, upload and Ask Grok on the right. The focal object is cash in the bank: a large
figure with its change and a fine sparkline, and the other five numbers in a ruled strip. "Needs you" follows: each
to-do a clear row with its action button; overdue invoices and broken connections are quieter rows in the same list, not
banners. "In plain English": the six sentences as a simple list with the key figure in each in `font-medium text-ink`.
Then work in progress, the six-month chart, and "work completed for you" as a stat strip over a timeline. A side column
carries the controller (message, next meeting, add to calendar) and the setup checklist.

**To-do.** Master and detail. The detail of a payment authorization is a `PaymentCard` with Authorize and Decline; a
transaction explanation shows the bank line and the answer form; a missing document shows the bank line and the drop
area. "Done" is a ruled list with the outcome as a status.

**Finances.** Header with the period picker; underline tabs. Overview: a stat strip, the chart, the plain-English panel,
and the month-end close status. Statements follow the statement pattern in section 6 and stay clickable down to the
ledger drawer. Receivables and payables: aging as a `SplitBar` over the table.

**Documents.** The drop area is the focal object: a large dashed area that reacts to a dragged file and shows progress
while a document is being read. "What happens after you upload" is a three-step row. Samples are four simple cards. Then
the documents table with filters; the drawer keeps preview, extraction and steps.

**Connect.** Underline tabs. Connections as ruled rows with a status and one action; messages as a transcript; meetings
as a slot grid; team, billing and business changes as settings lists and forms.

### Employee portal (dark)

**Command Center.** A status strip at the top (decisions waiting, blocked, waiting on clients, active workflows,
auto-completed today, hours saved, automation rate) where a non-zero "needs you" figure takes its status colour. The
Chief of Staff briefing as a plain panel: a header line, one headline sentence, short rows. Then a three-lane board,
"Needs you", "Running", "Waiting on client / blocked", each lane a list of compact workflow cards (a running card has a
light on its border and names its current bot); an empty lane is a single dim line. The live handoff feed runs down the
right as a timeline. The client portfolio closes the page as a dense table.

**Clients.** A dense list: one row per client with health, cash, revenue, margin, open work and close status; search.

**Client 360.** Header with name, health and close status; identity as a ruled key-value strip; ten tabs. Overview uses
a stat strip, open approvals as decision rows, the chart with the plain-English panel, then connections, close periods,
meetings and business changes in ruled sections. "Preview client view" renders the client's page in the light theme.

**Workflows.** Filter tabs over a table: id, title, client, stage as a `SegmentBar` with its label, status, whose move,
driver, updated.

**Workflow detail.** The most important page. A header (id, title, client, driver, progress), then the steps across the
top as a rail with a status mark and actor each; the current step says what is happening or who it is waiting on.
Below, two columns: the decision package (evidence and proposal, actions together at the bottom) and the timeline for
this workflow with its tool calls. A bank-detail change is a danger panel with the two account endings set large in
mono side by side.

**AI Workforce.** The fleet diagram first: seven numbered tiles with live state and a beam on handoffs. Then the driver
(native, API, simulated) as a three-part indicator, the emergency pause as a clearly labelled danger control with its
confirmation, the fleet as a ruled roster (state, work done, last action, pause / resume / redirect; click for the
inspector), the task queue, the tool registry as a table with class tiles, the webhook log, and the feed.

**Knowledge & Learning.** The loop as a six-step row with counts. Metrics as a strip beside the weekly trend. Tabs:
review queue, rules, policies, skills. A rule reads as a sentence ("When … then …") with its test run as a `SegmentBar`.

**Messages.** Two panes: client threads and a transcript.

**Firm admin.** Settings as ruled rows (label and description left, control right); secrets in mono; test results shown
inline; the audit log as a table; demo reset behind its confirmation dialog.

## 10. Rules for whoever changes a page

1. **Behaviour is frozen.** Keep every data call, option, handler, toast, dialog, keyboard shortcut, hash or query
   behaviour, key, timer and conditional branch. Restructure markup and styling; do not change what a control does or
   when it appears. If a control moves, it must still exist with the same accessible name.
2. **Tokens only.** No stock palette utilities, no hex colours in components (charts use `var(--chart-n)`, canvas code
   uses `useTokenColors()`).
   Check: `grep -rnE "(bg|text|border|ring|from|to|via|fill|stroke|divide|outline|decoration|placeholder|caret|accent|shadow)-(slate|gray|zinc|neutral|stone|blue|indigo|violet|purple|teal|emerald|green|amber|yellow|orange|rose|red|sky|cyan|pink|fuchsia|lime)-[0-9]" <files>` prints nothing.
3. **Plain type.** No `italic`, no `uppercase`, no `font-serif` / `font-display` in product pages.
4. **Accessible.** Real buttons and links, visible focus, labels on icon-only controls, contrast that passes in both
   themes, nothing conveyed by colour alone.
5. **Look at it.** Capture the page at 1440 and 390 wide and read the image before calling it done.
