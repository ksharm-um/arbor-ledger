# Domain components: API reference

```tsx
import { StatusChip, WorkflowStepper, ActivityFeed, PnLTable /* … */ } from "@/components/domain";
```

Source: `frontend/src/components/domain/*` (one file per family; `index.ts` is the barrel and the list of public
exports). Showcases with real usage: `/design/domain-a` (status, actors, money, workflow rail, activity) and
`/design/domain-b` (charts, statements, journal, close, rules, documents, messages), both rendered in the paper and
console themes.

Conventions for every component here:

- Client Components. They take plain API shapes from `@/lib/types`, fetch nothing, and render their own empty
  state. Loading and error states belong to the page (`LoadingBlock` / `ErrorState` from `@/components/ui`).
- Every component accepts an optional `className` (merged onto the root element). It is not repeated in the tables.
- Colours are tokens only and follow DESIGN_SYSTEM.md section 2: colour says whose move it is.
- Dates in API prose. The API writes dates inside its sentences as ISO ("2026-11-24 - ACH DEBIT …", "due 2026-12-13").
  Every component here that shows API prose (event titles and details, step and extraction summaries, line
  descriptions, journal memos, close checks, exceptions and their resolutions, variance comments, test-case
  descriptions, bot and status messages) passes it through `readableText()` from `@/lib/format`, so those dates read
  "Nov 24" like every other date in the interface. Ids, references, links and quoted source text (extraction
  snippets, a rule's match phrase, what a person typed into a message) are shown exactly as they are.
- Reduced motion: the global `prefers-reduced-motion` rule in `globals.css` shortens every CSS animation to one
  near-instant iteration, so pulsing markers (`animate-pulse-dot`) and fades stop. Per-component exceptions are
  listed under each component.

## What changed in the redesign (read before reusing old page code)

| Component | Old footprint | Now |
|---|---|---|
| `StatusChip` | pastel pill with a dot | 6px square marker plus words, no box. `variant="tag"` gives the boxed `Badge` |
| `BotAvatar` | coloured tile per bot | neutral numbered tile `01`–`07`; new `state` prop shows work on the tile |
| `BotChip` | rounded pill with border | tile + name, no box |
| `actorColor` | returned hex | returns a `var(--token)` string |
| `ActivityFeed` | icon squares, tinted rows | time gutter, hairline rail with a node per event, arrival animation |
| `ExtractionFields` | field list and line items in bordered boxes | ruled lists, no box; sits on whatever surface the page gives it |
| `TestResults` | dashed box when empty, every case in a bordered table | quiet line when empty; one cell per case, failing cases listed, full table behind a toggle |
| `RuleSummary` | arrow + badge row | one sentence; meta (scope, class, usage, version) as a dotted line |
| `ExceptionsList` | one bordered card per exception, green banner when empty | ruled list with an "n open · n resolved" line; one quiet line when empty |
| `MessageThread` | coloured bubbles | own messages in a `bg-well` block on the right, others plain text on the left, status / summary as ruled lines |
| Report tables, `VarianceTable` | rows padded `px-3` | no surface of their own, edge padding `pl-5 / pr-5`: put them in `Card padded={false}` with `CardHeader inset` |
| `Sparkline` | default `var(--accent)` | default `currentColor` (set the colour with a `text-*` class) |
| `BarChart` | `color` required per series | `color` optional (series take `var(--chart-1…4)`), new `pattern: "hatch"` |

Components that still bring their own surface (do not wrap them in a `Card`; that would be a card in a card):
`JournalEntryTable` (bordered, control radius), `DocumentPreview` (bordered frame), `ReconciliationCard` (a full
`ui-card`; pass `bare` to drop it). Everything else has no surface: place it in a `Section`, a `Card` or a `Panel`.

---

## Status — `chips.tsx`

The status grammar: a 6px square marker plus words. Marker colour = whose move it is:
teal pulsing (a bot is working now) · emerald (the machine has it) · amber (the firm's employee) · blue (the client) ·
rose (blocked / failed) · slate (nobody: finished, inactive, not started).

The `tone` type used below (`Tone`, internal, not exported from the barrel) is
`"slate" | "blue" | "teal" | "emerald" | "amber" | "rose" | "violet"`; `violet` renders the same as `teal`.

### StatusChip

A workflow, document, bill … status from the API, in words the reader understands.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `kind` | `StatusKind` | required | vocabulary to read `status` in |
| `status` | `string` | required | raw API status, e.g. `"awaiting_client"` |
| `viewer` | `"client" \| "employee"` | — | rewords reader-specific labels (below) |
| `variant` | `"quiet" \| "tag"` | `"quiet"` | **new.** `quiet` = marker + words (`StatusText`); `tag` = boxed kit `Badge` with the marker as its icon |
| `wrap` | `boolean` | `false` | **new.** let a long label wrap onto more lines (marker on the first line) instead of being cut with an ellipsis |

- Kinds: `workflow step task doc bill invoice approval close rule connection entry txn feedback bot exception check
  meeting firm_invoice change client risk`. The full status → label/tone table is `STATUS` in `chips.tsx`.
- Unknown status: slate marker and `titleCase(status)` (`"on_hold_by_vendor"` → "On hold by vendor"), or "Unknown".
- Pulsing (work in flight): workflow `running` ("Bots working"), step `running`, task `running`, doc `extracting`
  ("Reading"), bill `processing`, close `in_progress`, bot `working`.
- `viewer="employee"`: bill `awaiting_authorization` → "Awaiting client OK"; workflow / task `awaiting_employee` →
  "Needs you" (the employee's own queue has one name everywhere). `viewer="client"`: workflow / task
  `awaiting_client` → "Needs your OK", `awaiting_employee` → "With your accountant"; workflow `running` → "We're on
  it". Without `viewer` the binding labels apply (bill `awaiting_authorization` = "Needs your OK", workflow
  `awaiting_employee` = "Needs accountant"): pass `viewer` in both portals.
- `kind="risk"` is an attribute, not whose move it is: plain words with no marker, "Low risk" / "Medium risk" in
  `text-ink-3`, "High risk" in `font-medium text-ink-2`. Never amber or rose.
- Single line, `whitespace-nowrap`, truncates inside a narrow cell, unless `wrap`.

```tsx
import { StatusChip } from "@/components/domain";
<StatusChip kind="workflow" status={wf.status} viewer="employee" />
<StatusChip kind="workflow" status="blocked" variant="tag" />   {/* only where it must stand out */}
```

### StatusText (new)

Marker plus free words, for a status that is not in the `StatusChip` vocabulary ("3 need review").

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | the words |
| `tone` | `Tone` | `"slate"` | marker colour |
| `pulse` | `boolean` | `false` | marker pulses: work is in flight now |
| `wrap` | `boolean` | `false` | **new.** words wrap onto more lines (marker on the first line); default one line with an ellipsis |
| `title` | `string` | — | native tooltip |

```tsx
import { StatusText } from "@/components/domain";
<StatusText tone="amber">3 need review</StatusText>
```

### Marker (new)

The 6px square marker alone (`aria-hidden`), for building your own status line. Always pair it with words.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `tone` | `Tone` | `"slate"` | solid tone colour (`slate` draws `bg-ink-4`) |
| `pulse` | `boolean` | `false` | pulses |

```tsx
import { Marker } from "@/components/domain";
<span className="inline-flex items-center gap-1.5"><Marker tone="blue" /> Waiting on client</span>
```

### PulseDot

A pulsing 6px square in the current text colour (`bg-current`), `aria-hidden`. No props besides `className`.

```tsx
import { PulseDot } from "@/components/domain";
<span className="inline-flex items-center gap-1.5 text-accent-fg"><PulseDot /> Live</span>
```

### statusInfo

`statusInfo(kind: StatusKind, status: string, viewer?: "client" | "employee") => { tone: Tone; label: string; pulse?: boolean }`.
The same lookup `StatusChip` uses, for filters, legends and CSV exports.

```tsx
import { statusInfo } from "@/components/domain";
const label = statusInfo("bill", bill.status, "employee").label;
```

### StatusKind (type)

The union of `kind` values listed under `StatusChip`. `import type { StatusKind } from "@/components/domain";`

### GuardrailBadge

A guardrail class: a 16px letter tile in the class colour (A ok, B warn, C info, D danger), then its label.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `klass` | `GuardrailClass` (`"A" \| "B" \| "C" \| "D"`) | required | the class |
| `compact` | `boolean` | `false` | tile only; the label stays for screen readers and in the tooltip |

- Labels: A "Automate", B "Employee review", C "Client authorize", D "Block / escalate". Tooltip:
  "Class B · Employee review: <description>". Screen readers hear "Class B · Employee review".
- Renders `null` for an unknown class.

```tsx
import { GuardrailBadge } from "@/components/domain";
<GuardrailBadge klass={approval.guardrail_class} />
<GuardrailBadge klass="C" compact />
```

### GUARDRAIL_TONE

`Record<GuardrailClass, Tone>` = `{ A: "emerald", B: "amber", C: "blue", D: "rose" }`. Use it to colour a
`Marker` or `StatusText` by class.

```tsx
import { GUARDRAIL_TONE, StatusText } from "@/components/domain";
<StatusText tone={GUARDRAIL_TONE[klass]}>Class {klass}</StatusText>
```

### HealthChip

Client health as a status line: `good` → "Healthy" (emerald), `watch` → "Watch" (amber), `at_risk` → "At risk" (rose);
anything else slate with `titleCase`.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `health` | `Health` (`"good" \| "watch" \| "at_risk"`) | required | |

```tsx
import { HealthChip } from "@/components/domain";
<HealthChip health={client.health} />
```

### DriverBadge

Who drives a workflow, in the interface's one driver vocabulary (`DRIVERS` in `@/lib/drivers`, the same names as the
backend's `DRIVER_LABELS`). Metadata that repeats on every row, so by default it is plain quiet words (`text-ink-3`,
no box): the driver's short name, "Grok Bot", "Grok API" or "Simulation". The tooltip is the full name and what the
driver does ("Grok Bot routines. A Grok Bot routine runs the workflow, …"); screen readers hear "Driver: <full name>"
("Driver: Grok Bot routines", "Driver: Grok API", "Driver: Simulation").

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `driver` | `Driver` (`"native" \| "api" \| "sim"`) | required | the words, tooltip and accessible name all come from `DRIVERS[driver]` |
| `label` | `string` | — | the API's wording (`wf.driver_label`). Used only for a driver value the interface does not know (then it is the words, tooltip and accessible name); for the three known drivers `DRIVERS` wins, so no page can bring back an old name |
| `short` | `boolean` | — | no effect any more (the badge always shows the short name); kept so existing callers compile |
| `variant` | `"text" \| "tag"` | `"text"` | `tag` = the small boxed tag, only where the driver must stand out, e.g. a workflow run by a different driver than the firm's |

```tsx
import { DriverBadge } from "@/components/domain";
<DriverBadge driver={wf.driver} label={wf.driver_label} />              {/* Simulation */}
<DriverBadge driver={wf.driver} variant="tag" />                         {/* boxed, only where it differs */}
```

### AiModeBadge

The product-wide AI mode: an emerald marker when a live Grok driver is on, slate for the offline simulation, then the
API's own line, `ai.label` ("Simulation (no API key)", "Grok API", "Grok Bot routines"; `driverName(ai.driver)` if
it is empty). On `sm` and wider a live mode also shows `ai.model` in mono. The tooltip is the driver's full name and
what it does from `DRIVERS`, plus "Model: …" for a live driver (the simulation calls no model, so it names none).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `ai` | `AiMode` | required | from `meta.ai` |

```tsx
import { AiModeBadge } from "@/components/domain";
<AiModeBadge ai={meta.ai} />
```

---

## Actors — `actors.tsx`

`bot` / `actor` strings may be a bot id (`"accounting"`), a bot display name (`"Accounting"`, `"Accounting bot"`,
`"Learning & Optimization bot"`), a person's name, or `"employee"` / `"client"` / `"system"` (also `"System"`,
`"Arbor Ledger"`, empty).

### BotAvatar

Who did something. A bot is a neutral numbered square tile (`01`–`07`); a named person is initials in a circle;
`"employee"` / `"client"` are a person glyph in a circle; the system is a cog on a tile.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `bot` | `string` | required | actor string (see above) |
| `size` | `AvatarSize` (`"xs" \| "sm" \| "md" \| "lg"`) | `"sm"` | 16 / 20 / 28 / 40 px |
| `actorType` | `ActorType` | — | only matters when the string cannot say it: `"system"` forces the cog tile. `"employee"` / `"client"` on a named person draw the same initials circle |
| `state` | `BotState` | — | **new.** what the actor is doing, shown on the tile |

`state` rendering:

| State | Visual | Screen reader / tooltip |
|---|---|---|
| `idle` | nothing extra | ", idle" / "· Idle" |
| `working` | bots only: a Magic UI `BorderBeam` light travels the tile border, number in `text-accent-fg` | "working" |
| `waiting` | warn square in the bottom-right corner (the firm's employee has the move) | "waiting on a person" |
| `waiting-client` | **new.** info square in the corner (the client has the move) | "waiting on the client" |
| `blocked` | danger square in the corner | "blocked" |
| `paused` | two small bars in the corner, number / initials dimmed to `ink-4` | "paused" |

- Reduced motion: the `BorderBeam` light stands still as a short highlight on the border, so a working tile stays
  marked.
- The corner marker is cut out with a ring in `var(--avatar-ring, var(--surface))`; on a non-surface background set
  `--avatar-ring` to that background.
- Tooltip for bots: "Accounting bot · Categorize & reconcile · Working". The number is `aria-hidden`; the name is
  read out.

```tsx
import { BotAvatar } from "@/components/domain";
<BotAvatar bot="accounting" size="md" state="working" />
<BotAvatar bot="Jordan Reyes" actorType="employee" size="md" state="waiting" />
```

### BotChip

Bot tile + name (+ role). For a non-bot it shows the actor label ("Accountant", "Client", "Arbor Ledger", or the
person's name). No box.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `bot` | `string` | required | actor string |
| `size` | `AvatarSize` | `"xs"` | tile size; text size and gap follow |
| `showRole` | `boolean` | `false` | appends "· Categorize & reconcile" (bots only, `sm` and wider) |
| `state` | `BotState` | — | **new.** passed to the tile; also read out after the name |

```tsx
import { BotChip } from "@/components/domain";
<BotChip bot={task.bot} showRole state="waiting" />
```

### ActorChip

Tile or initials + label for any actor. Bots read "Accounting bot"; others use `actorLabel`.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `actor` | `string` | required | actor string |
| `actorType` | `ActorType` | — | passed to the avatar for non-bots |
| `label` | `string` | derived | replaces the text |
| `size` | `AvatarSize` | `"xs"` | |
| `state` | `BotState` | — | **new.** passed to the tile |

```tsx
import { ActorChip } from "@/components/domain";
<ActorChip actor={e.actor} actorType={e.actor_type} label={e.actor_label} />
```

### resolveBot

`resolveBot(value: string | null | undefined) => BotMeta | null`. Bot id or display name → bot metadata
(`id, number, name, short, role, color`); `null` for people and the system.

```tsx
import { resolveBot } from "@/components/domain";
const bot = resolveBot(message.from_name); // bot?.number === "04"
```

### actorColor

`actorColor(actor, actorType?) => string`: a CSS colour **as a `var(--token)` string** (no longer hex). Bots
`var(--accent)`, employee `var(--warn)`, client `var(--info)`, system `var(--ink-3)`, any other person `var(--ink-2)`.
Use it as a CSS value as is; do not append alpha or parse it.

```tsx
import { actorColor } from "@/components/domain";
<span className="h-3 w-0.5" style={{ backgroundColor: actorColor(e.actor, e.actor_type) }} />
```

### Types

```tsx
import type { ActorType, AvatarSize, BotState } from "@/components/domain";
// ActorType  = "bot" | "employee" | "client" | "system"
// AvatarSize = "xs" | "sm" | "md" | "lg"
// BotState   = "idle" | "working" | "waiting" | "waiting-client" | "paused" | "blocked"   (new)
```

---

## Workflow rail — `workflow-stepper.tsx`

### WorkflowStepper

The steps of a workflow with status, actor and summary (full), or one line of cells plus "Step 4 of 8 · Review"
(compact, for table rows and cards).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `steps` | `WorkflowStep[]` | required | `workflow.steps` |
| `compact` | `boolean` | `false` | one-line form |
| `viewer` | `"client" \| "employee"` | — | the reader's own steps read "You" / "Waiting on you" |

- Empty `steps`: one quiet line, "No steps planned yet."
- Current step = first `running` / `waiting` / `blocked` / `failed`, else first `pending`. It is bold and gets
  `aria-current="step"`. If everything is finished, compact shows "✓ n of n · Complete".
- Full mode is a container query: horizontal when **its own container** is at least 48rem (`@3xl`), a vertical list
  otherwise, so it stays vertical in drawers and narrow columns. Each step: a React Bits `StatusMark` glyph, label, a
  status word coloured by whose move it is ("Working now", "Waiting on client", "Blocked", "Failed", "Skipped"; done
  and pending say nothing), the actor tile and name, then the summary (clamped to 4 lines when horizontal; its ISO
  dates made readable with `readableText`).
- Connectors are solid after a done step, dashed otherwise. The connector into a `running` step carries a travelling
  accent light (hidden under reduced motion). Compact: the running cell uses `animate-pulse`.
- Label tooltip: "Started / Finished <date time>".

```tsx
import { WorkflowStepper } from "@/components/domain";
<WorkflowStepper steps={workflow.steps} viewer="employee" />
<WorkflowStepper steps={workflow.steps} compact />
```

---

## Activity — `activity-feed.tsx`

### ActivityFeed

The audit trail / bot handoff timeline, newest first: a time gutter, a hairline rail with a node per event, who acted
(→ who it was handed to), the guardrail class when a person decided or work was blocked, one sentence, and one quiet
line with client, detail, tool, workflow id and evidence refs.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `events` | `ActivityEvent[]` | required | sorted newest first inside the component |
| `showClient` | `boolean` | `false` | prefixes the detail line with `client_name` |
| `compact` | `boolean` | `false` | narrower gutter, title up to two lines (so a payee and an amount at the end survive a phone column; full text in tooltip), one-line detail, compact guardrail tile, no evidence refs |
| `emptyText` | `string` | `"No activity yet."` | the empty line |
| `limit` | `number` | — | keep the newest n |
| `linkWorkflows` | `"employee" \| "client" \| null` | `null` | workflow id becomes a link: employee → `/employee/workflows/{id}`, client → `/client/documents#{id}` (the Documents page opens it from the hash) |
| `onWorkflowClick` | `(workflowId: string) => void` | — | workflow id becomes a button (open in a drawer); wins over `linkWorkflows` |

- Node: a dot, or a coloured square for verdict B (warn), C (info), D (danger).
- Times: "just now", "12m ago", "4d ago", then a date (compact drops the year); full timestamp in the tooltip.
- Tool calls render as the fx `ToolCall` chip (`e.tool`), the same chip as everywhere else. Up to 4 evidence refs,
  then "+n more". A workflow id that links or opens a drawer is a fx `RefText` (a 28px hit area around the id).
- Arrivals: rows that appear while the feed is on screen (at most 3 at once, each newer than everything seen) grow in
  with a spring (Magic UI animated list). The first list, and a list swapped for another, never animate. Reduced
  motion: no animation.
- Each title is prefixed for screen readers with the event kind ("Tool call: …").
- Titles and details (and their tooltips) go through `readableText`: "2026-11-24 - ACH DEBIT LAKESHORE EQUIP
  LEASING" reads "Nov 24 - ACH DEBIT LAKESHORE EQUIP LEASING", "…due 2026-12-13" reads "…due Dec 13". The client
  name, tool, workflow id and evidence refs are shown exactly as the API sends them.

```tsx
import { ActivityFeed } from "@/components/domain";
<ActivityFeed events={detail.events} linkWorkflows="employee" showClient />
<ActivityFeed events={home.work_completed} compact limit={6} emptyText="Nothing yet this week." />
```

---

## Documents — `documents.tsx`

### DocumentPreview

The source document in a bordered frame with a slim title bar (file name, size on `sm`+, "Open in new tab"). The page
area is always paper-white (a nested `ThemeScope theme="paper"`), in both themes.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `portal` | `Portal` (`"client" \| "employee"`) | required | which API serves the file (`fileUrl(portal, doc.id)`) |
| `doc` | `Doc` | required | uses `id`, `filename`, `mime`, `size` |
| `scanning` | `boolean` | `false` | **new.** a bot is reading it: a slow accent scan line sweeps the page and a "Reading…" label (`role="status"`) sits bottom-left |

- PDF → iframe (toolbar hidden, fit width) on a page box at letter proportions (8.5 by 11), at most as tall as the
  frame; the iframe is a little larger than the box so the browser viewer's own dark margin falls outside it. No grey
  viewer chrome shows: a frame taller than the page shows the quiet `bg-well` under it; a shorter one shows the top
  of the page, scrollable inside the viewer. Image → `<img>` contained; anything else → "No inline preview for this
  file type" with "Open the original".
- A PDF that cannot be served (missing, no access, server down: checked with a one-byte ranged GET, since an iframe
  reports no error) or an image that fails → "This file could not be displayed here" with "Open the original".
- Skeleton lines until the PDF / image loads. Handed another document, the frame starts over.
- Brings its own frame. Give it a height with `className`; without one it is as tall as the page (PDF) or 12rem.
- "Open in new tab" and "Open the original" are 28px tall targets.
- Reduced motion: the scan line is hidden; the "Reading…" label stays.

```tsx
import { DocumentPreview } from "@/components/domain";
<DocumentPreview portal="client" doc={doc} scanning={doc.status === "extracting"} className="h-[36rem]" />
```

### ExtractionFields

What Document Intelligence read off the page: each field with its confidence and the exact source text, then the line
items. No box of its own (ruled lists).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `extraction` | `Extraction` | required | `doc.extracted` |

- Header: "Extracted fields" and overall confidence as five cells + percent (≥ 90% ok; below that warn, "Medium" ≥ 70%,
  else "Low"). `summary` follows when present. The summary and the line-item descriptions go through `readableText`;
  the source snippets stay verbatim (they are the exact text on the page).
- Fields: Vendor, Invoice number, Invoice date, Due date, Terms, Subtotal, Tax, Total (bold), Remit-to bank
  ("Account ending ••1234"). Missing value → "Not on the document". Money gets the currency code when it is not USD.
- Per-field confidence and source are looked up in `field_confidence` / `source_snippets` by field name, then
  aliases: `vendor`, `number`, `date`, `due`, `terms`, `total_due`, `amount`, `remit_to`, `remit_to_bank`,
  `bank_last4`, `bank`. No confidence → no cells; no snippet → no "Source" toggle. "Source" is a button with
  `aria-expanded` (28px tall) that opens the snippet in mono.
- `injection_detected` → danger `Callout` at the top that quotes the instruction once, from
  `source_snippets.injection` ("The page says “…”. It was treated as data and ignored."). `duplicate_of` → a warn
  line naming the original (`role="alert"`). `vendor_known === false` → "New vendor" as marker plus words (warn) after
  the vendor name, and a warn note below.
- Container query: the label column sits beside the value from `@md` (28rem) up, above it when narrower.
- Line items: their own size container. From 32rem (`@lg`) a table (Description, Qty, Unit price, Amount, Total
  footer). Narrower (a phone, a narrow evidence column) a ruled list instead, as the client's document view writes it:
  the description with "1 × $7,950.00" under it in mono and the amount right-aligned beside it, then a Total row, so
  no amount sits past the edge. The form not in use is `display: none`. None → "No line items were read from this
  document."

```tsx
import { ExtractionFields } from "@/components/domain";
{doc.extracted ? <ExtractionFields extraction={doc.extracted} /> : null}
```

---

## Journal — `journal.tsx`

### JournalEntryTable

A journal entry as one bordered block: id, date and source in mono with the memo and status; debit / credit lines
(credits indented, account code in mono); totals with "Balanced" or "Out of balance by $x"; footer with created by,
approved by (or "Not yet approved" for `proposed`), rule, policy version and posted / created time.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `entry` | `JournalEntry` | required | |
| `highlightAccount` | `string \| null` | `null` | account code whose line gets an accent tint and left rule (the line under review; its code and memo in `ink-2` for contrast on the tint) |

- Brings its own border and surface (control radius): do not wrap in a `Card`.
- The entry is its own size container (`@container`), so every width rule below follows the box it sits in (a phone,
  a narrow decision panel on a wide screen, an expanded ledger row), not the viewport.
- Memo column only when a line has a memo and the entry itself is at least 36rem wide (`@xl`); narrower, the memo
  sits under the account.
- From 28rem (`@md`) the account name keeps an 11rem floor beside its code. Below 28rem Debit and Credit must stay in
  view on a phone (an expanded ledger row is about 314px there), so: no floor, the name moves under its code when the
  two do not fit on one line, credits indent 12px instead of 20px, the gaps between columns tighten, and a word
  longer than the column is hyphenated rather than pushing Credit out of the box. From 28rem the look is unchanged.
- The memo and the line memos go through `readableText` ("biweekly payroll of 2026-11-20" reads "… of Nov 20").
- No lines: one row "This entry has no lines." and no footer totals.

```tsx
import { JournalEntryTable } from "@/components/domain";
<JournalEntryTable entry={detail.entry} highlightAccount={approval.action.payload.account_code as string} />
```

---

## Money — `money.tsx`

### Money

An amount with tabular digits. It keeps the surrounding typeface (mono inside `<Td numeric>`, text elsewhere).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `value` | `number \| null \| undefined` | required | null / undefined / NaN → "—" in `ink-4` |
| `compact` | `boolean` | `false` | "$84.2k" / "$8.45k" / "$1.3M"; full value as the tooltip |
| `colored` | `boolean` | `false` | positive `ok`, negative `danger`, zero `ink-3` |

```tsx
import { Money } from "@/components/domain";
<Money value={bill.amount} />                 {/* $8,450.00 */}
<Money value={overview.cash} compact />       {/* $84.2k */}
```

### Delta

Change against a prior value: arrow + mono value, coloured only by whether it is good news.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `current` | `number` | required | |
| `prior` | `number \| null \| undefined` | required | null / undefined / NaN → "—" |
| `kind` | `"pct" \| "money" \| "points"` | `"pct"` | relative "+12.4%" · absolute "+$1,234.56" · ratios shown as "-4.8 pts" |
| `invert` | `boolean` | `false` | an increase is bad (costs, overdue) |
| `label` | `string` | — | trailing text in the body face, e.g. "vs Oct"; also shown after the dash when there is no prior |
| `format` | `(n: number) => string` | per kind | **new.** how `prior` and `current` are written in the tooltip, e.g. `money` for a relative change in revenue |

- Flat (below 0.05 % / pt, or zero to the cent) → neutral with a minus glyph. `kind="pct"` with `prior === 0` → "new"
  (or "0.0%" when current is 0), neutral. No prior → a dim "—" plus the label ("No prior value" for screen readers).
  Screen readers hear "Up" / "Down" / "No change".
- Tooltip "prior → current" in the unit of the kind: money for `money` ("$67,186.90 → $74,783.03"), percentages
  for `points` ("62.0% → 57.0%"), plain numbers for `pct` ("79,400 → 81,600") unless `format` says otherwise.

```tsx
import { Delta } from "@/components/domain";
<Delta current={o.revenue_mtd} prior={o.revenue_prior} label="vs Oct" />
<Delta current={o.gross_margin} prior={o.gross_margin_prior} kind="points" />
```

---

## Charts — `charts.tsx`

Hand-written SVG; no surface of their own. Put them in a `Card` (with `CardHeader`).

### BarChart

Grouped bars, one group per item, one bar per series; negative values hang below a zero line.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `data` | `BarGroup[]` | required | |
| `height` | `number` | `240` | px |
| `format` | `(n: number) => string` | `moneyCompact` | ticks, tooltip, screen-reader table |
| `ariaLabel` | `string` | "Bar chart of <series>" | accessible name and table caption |

`BarGroup` = `{ label: string; values: BarSeriesValue[] }`.
`BarSeriesValue` = `{ key: string; label: string; value: number; color?: string; pattern?: "solid" | "hatch" }`.
`color` is any CSS colour; left out, series take `var(--chart-1)` … `var(--chart-4)` in order of first appearance.
`pattern: "hatch"` draws diagonal lines with an outline, for the quiet comparison series.

- Width follows the container (ResizeObserver, minimum 220px); text stays 11px.
- Keyboard: the chart is focusable; Left / Right walk the groups, Escape or blur clears. Hover, tap and focus show a
  tooltip with every series; the other groups fade to 32%. On touch the tooltip stays until the next tap elsewhere.
- Legend only for two or more series. A visually hidden table carries every value.
- Empty (no groups or no series): a dashed box at `height` saying "No data to chart yet".

```tsx
import { BarChart, type BarGroup } from "@/components/domain";
const data: BarGroup[] = months.map((m) => ({
  label: m.label,
  values: [
    { key: "revenue", label: "Revenue", value: m.revenue },
    { key: "costs", label: "Costs", value: m.cogs + m.expenses, pattern: "hatch" },
    { key: "net", label: "Net income", value: m.net_income },
  ],
}));
<BarChart data={data} height={240} ariaLabel="Revenue, costs and net income by month" />
```

### Sparkline

A small trend line with a soft area fade and an end dot.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `values` | `number[]` | required | non-finite values are dropped |
| `color` | `string` | `"currentColor"` | any CSS colour; by default it takes the text colour (`className="text-accent-fg"`) |
| `width` | `number` | `120` | px (`max-w-full`) |
| `height` | `number` | `32` | px |
| `ariaLabel` | `string` | "Trend over n points, trending up/down/flat" | `role="img"` label |

- No values: a dashed flat line, label "No trend data". One value: a flat line ending in the dot.

```tsx
import { Sparkline } from "@/components/domain";
<Sparkline values={overview.monthly.map((m) => m.cash_end)} className="text-accent-fg" ariaLabel="Cash at month end" />
```

### AgingBars

One proportional bar split by aging bucket over a legend with each bucket's amount, count and share.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `buckets` | `AgingBucket[]` (`{ label, amount, count }`) | required | in display order |
| `noun` | `string` | `"item"` | what is counted: "3 invoices" |
| `tones` | `AgingTone[]` | read from labels | tone per bucket, in order: `"ok" \| "neutral" \| "warn" \| "danger" \| "quiet"` |

- Tone from the label: "current" / "not due" ok, "1-30" neutral, "31-60" / "within 7" warn, "overdue" / "61+" / "90+"
  danger, "31+" quiet; otherwise by position (ok, neutral, warn, danger).
- Empty `buckets`: "No aging data yet." All zero: an empty bar and "Nothing outstanding."

```tsx
import { AgingBars } from "@/components/domain";
<AgingBars buckets={ar.aging} noun="invoice" />
```

### Types

```tsx
import type { BarGroup, BarSeriesValue } from "@/components/domain";
```

---

## Statements — `reports.tsx`

The statement pattern (DESIGN_SYSTEM.md section 6): section labels, account rows with the code in mono, amounts
right-aligned in mono, a hairline above subtotals, an ink rule above totals. The tables have **no surface**: put them
in `Card padded={false}` with `CardHeader inset` (edge padding matches). Comparison tables get `min-w-[34rem]` and
scroll horizontally inside their wrapper.

### PnLTable

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `pnl` | `PnL` | required | |
| `onLineClick` | `(line: ReportLine) => void` | — | account rows become buttons ("View transactions"); the whole row is clickable |

- The amount columns are headed by their periods ("Nov 2026", "Oct 2026").
- `pnl.prior` set → Prior and Change columns. Change is signed money in `ink-2` with "+4.2%" in `ink-3` beside it
  from `md` up (full ink-3, no opacity: 4.5:1 or better in both themes): colour in this product says whose move it
  is, so a cost that rose is not drawn in the "blocked" red. Screen readers hear ", favourable" / ", unfavourable"
  (cost rows inverted). Gross profit carries "57.3% margin" and the change in points. Account rows are 28px tall
  targets at every width (the button's padding is taken back with a negative margin, so rows stay as dense).
- No activity at all → "No posted activity in this period."; an empty section → "No revenue recorded" etc.

```tsx
import { PnLTable } from "@/components/domain";
<Card padded={false}>
  <CardHeader inset title="Profit & loss" />
  <PnLTable pnl={pnl} onLineClick={(line) => setLedgerAccount(line.code)} />
</Card>
```

### BalanceSheetTable

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `bs` | `BalanceSheet` | required | |
| `onLineClick` | `(line: ReportLine) => void` | — | as above; computed line `3900` (current year earnings) is never clickable |

- Starts with an "As of <date>" row and "Balanced" / "Out of balance by $x" (has its own `px-5`; the showcase adds
  `className="pt-3"` under a `CardHeader`). Prior / Change columns appear when any line has a `prior`.
- A balance sheet is a point in time, so its amount columns are headed by dates, as the P&L's are by periods: the
  current column by `bs.as_of` ("Nov 30, 2026"), the prior column by the end of the month before it ("Oct 31,
  2026"; as of Dec 1 that is Nov 30), which is the date the API's `prior` values stand for
  (`backend/app/accounting.py` `balance_sheet`). Without a valid `as_of` they fall back to "Balance" / "Prior". The
  table's caption reads "Balance sheet as of Nov 30, 2026, compared with Oct 31, 2026".

```tsx
import { BalanceSheetTable } from "@/components/domain";
<BalanceSheetTable bs={bs} className="pt-3" onLineClick={(line) => setLedgerAccount(line.code)} />
```

### CashFlowTable

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `cf` | `CashFlow` | required | |

Opening cash, Cash in, Cash out (always shown negative, whatever sign the API sends), net change (signed, ok / danger),
closing cash. No click-through.

```tsx
import { CashFlowTable } from "@/components/domain";
<CashFlowTable cf={cf} />
```

### TrialBalanceTable

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `tb` | `TrialBalance` | required | |

"As of" row with "Debits equal credits" / "Out of balance by $x"; Code, Account, Type (`sm`+), Debit, Credit; totals
footer. Empty → "No posted balances as of this date."

```tsx
import { TrialBalanceTable } from "@/components/domain";
<TrialBalanceTable tb={tb} className="pt-3" />
```

---

## Rules — `rules.tsx`

### RuleSummary

A learned rule as one sentence; what the rule sets (vendor, text, threshold, account) is in `font-medium text-ink`, the
account code in mono. Then a dotted meta line: scope · guardrail tile (A when `auto_validate`, else B) · "Applied n
times" / "Not applied yet" · version.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `rule` | `Rule` | required | |
| `showMeta` | `boolean` | `true` | `false` drops the meta line and appends scope and version to the sentence |

Sentence: "When a bill from Great Lakes Restaurant Supply is $2,500.00 or more, book it to 1500 Equipment (capitalize)."
Amounts are written as everywhere else (with cents), so the sentence matches the rule's title and amount range.

```tsx
import { RuleSummary } from "@/components/domain";
<RuleSummary rule={rule} />
```

### ruleSentence / ruleParts

`ruleSentence(rule) => string`: "When …, book it to … (treatment). Applies to <client> only. v1."
`ruleParts(rule) => { when: string; then: string; scope: string; version: string }`: the same pieces, for lists and
exports. Scope reads "Applies to all clients (firm-wide)." for firm rules.

```tsx
import { ruleSentence } from "@/components/domain";
<p className="text-xs text-ink-3">{ruleSentence(rule)}</p>
```

### TestResults

A rule's evaluation run: one small cell per case (passed neutral `ink-4`, as in the Rules table, because passing is
nobody's move; failed `danger`), "n of m passed · k failed", "Ran 2h ago", the failing cases listed in words, and
every case in a table behind a toggle (passed cases have a neutral check).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `run` | `TestRun \| null` | required | `null` → "Not tested yet" with a flask icon |
| `defaultOpen` | `boolean` | `false` | **new.** start with the full case table open (the separate failing list is then hidden) |

- Toggle: "Show all n cases" / "Hide cases", `aria-expanded`, 28px tall.
- A run with totals but no `cases`: cells drawn from `passed` / `total` (at most 80) and "This run recorded no
  individual cases."
- Case descriptions (in the list, the table and each cell's tooltip) go through `readableText`: a bank line
  "2026-06-01 TILLPOINT *KERRYTOWN COFFEE DEPOSIT $8,772.90" reads "Jun 1 TILLPOINT …". Expected and actual (an
  account such as "6300 Software & Subscriptions") are mono, as sent, and wrap at their spaces (7rem floor), so the
  full table fits a drawer (about 600px) with the Actual column in view.

```tsx
import { TestResults } from "@/components/domain";
<TestResults run={rule.test_results} />
```

---

## Month-end close — `close.tsx`

### CloseChecklist

"n of m checks passed · k failing · j warnings", then a ruled list: `StatusMark` glyph, label, detail, and the status
word for anything that is not a pass. No surface. Label and detail go through `readableText`.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `checks` | `CloseCheck[]` | required | empty → "Close checks have not run yet." |

```tsx
import { CloseChecklist } from "@/components/domain";
<CloseChecklist checks={close.checklist} />
```

### VarianceTable

Month-over-month movement per P&L account: Account, Current, Prior, Change, %. Change is signed money in ink (flagged
rows in `ink`, medium); whether it is favourable (4xxx income up is good; 5xxx–9xxx costs up is bad) is read out
to screen readers, not drawn in green or red, so the only colour on the table is the employee's: flagged rows get a
warn tint, a left rule, a "Flagged" marker and the comment (the comment through `readableText`). No surface (edge
padding `pl-5` / `px-5`): put it in `Card padded={false}`.

The five columns need about 38rem, so the component is its own size container (`@container`) with two forms:

- **From 42rem of its own width (`@2xl`)**: the table, as above (`min-w-[30rem]`, scrolls if it ever has to).
- **Narrower** (a phone, a column beside the Ask Grok panel): a ruled list with one two-line row per account. Top
  line: code, name (and "Flagged") on the left, this month's amount right-aligned in mono. Second line, quiet:
  "Prior $15,240.00 · Change +$8,734.00 · +57.3%" (amounts in mono; an unchanged account says "No change"). The
  controller's comment follows underneath. Flagged rows keep the warn tint and left rule. Nothing is hidden past the
  edge and nothing scrolls sideways.

The form not in use is `display: none`, so only one copy is focusable or announced. The breakpoint follows the
component's own box, not the viewport, so a narrow column on a wide screen gets the list too.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `rows` | `VarianceRow[]` | required | empty → "No variances to review for this period." |

```tsx
import { VarianceTable } from "@/components/domain";
<VarianceTable rows={close.variances} />
```

### ExceptionsList

"n open · n resolved", then a ruled list, open first: compact guardrail tile by kind (unmatched transaction B,
duplicate D, variance B, missing document C, client explanation C), title, amount, detail, a meta line (status · kind ·
ref id) and the resolution. Resolved items are dimmed. No surface. Title, detail and resolution go through
`readableText` ("TXN-00261 on Nov 20 matches TXN-00255 on Nov 19 …"); the ref id is shown as sent.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `exceptions` | `CloseException[]` | required | empty → "No exceptions. Everything in this period is matched and explained." with a check |

```tsx
import { ExceptionsList } from "@/components/domain";
<ExceptionsList exceptions={close.exceptions} />
```

### ReconciliationCard

Bank feed against ledger: title and "Reconciled" / "Unreconciled difference", then bank balance · difference · book
balance (three columns from container `@md`, stacked below), then matched / unmatched / auto-categorized counts.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `rec` | `Reconciliation \| null` | required | `null` → "Not reconciled yet. The Accounting bot matches …" |
| `bare` | `boolean` | `false` | drop the card surface and padding (for nesting in a `Card`) |

Brings its own card (`ui-card ui-card-pad`) unless `bare`.

```tsx
import { ReconciliationCard } from "@/components/domain";
<ReconciliationCard rec={close.reconciliation} />
<Card><CardHeader title="Bank" /><ReconciliationCard rec={close.reconciliation} bare /></Card>
```

---

## Messages — `message-thread.tsx`

### MessageThread

A transcript and its composer. The reader's own messages sit on the right in a quiet `bg-well` block; everyone else
on the left under an avatar and name. After the name comes one quiet word in `ink-3`, no box: "Client" /
"Accountant" for people, "Grok" for bots (the system lines set the bot's name in `ink-2` so "Grok" stays the
quieter word there too). Bot messages and summaries render Markdown. `kind: "request"` adds a "Request" tag (warn
when the client asks, info when the firm asks). `kind: "status" | "summary"` render as ruled system lines. Day
separators ("Today", "Yesterday", date). A `workflow_id` becomes a mono link (employee → workflow page, client →
`/client/documents#id`). What the system and the bots write (bot messages, status lines, summaries) goes through
`readableText`; what a person typed is shown exactly as typed.

Who is "own": with `viewerName`, only messages whose `from_type` is `viewer` **and** whose `from_name` is that name; a
colleague on the same side (another accountant) sits on the left with their name and "Accountant". Without
`viewerName`, the reader's whole side sits on the right but each run is signed with the sender's name (and screen
readers hear the name, not "You"), so a colleague's message never reads as the reader's own. Pass it.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `messages` | `Message[]` | required | sorted oldest first inside |
| `viewer` | `"client" \| "employee"` | required | the reader's side of the conversation |
| `viewerName` | `string` | — | **new.** the signed-in person, `usePortal().user.name`; compared with each message's `from_name` |
| `onSend` | `(body: string) => Promise<void> \| void` | required | resolve = sent (composer clears); throw = keep the draft |
| `sending` | `boolean` | `false` | external busy state |
| `placeholder` | `string` | per viewer | composer placeholder and its label |
| `className` | `string` | — | include a height utility (`h-[32rem]`, `h-full`, `flex-1`, …); with none it is `h-[30rem]` |

- Enter sends, Shift+Enter adds a line (IME composition respected). The composer grows to about six lines. Its
  placeholder ("Message Maya at Kerrytown Coffee Roasters") is `ink-3`, 4.5:1 or better on `bg-field` in both themes.
- While busy the composer is read-only and "Sending…" shows at the end. The view follows the newest message; once
  the transcript is scrolled away from its top, the top 2rem fades out, so the first visible line is not cut through.
- Messages that arrive after mount fade in once (`animate-fade-in`).
- Empty: the kit `EmptyState` ("No messages yet").
- No card of its own: the showcase puts it in a `Card`.

```tsx
import { MessageThread } from "@/components/domain";
const { busy, run } = useAction();
const { user } = usePortal();
<MessageThread
  className="h-[32rem]"
  viewer="client"
  viewerName={user.name}
  messages={messages}
  sending={busy}
  onSend={async (body) => {
    const sent = await run(() => clientApi.sendMessage(body)); // run() toasts the error, returns undefined
    if (!sent) throw new Error("not sent");                    // throwing keeps the draft
    await refresh();
  }}
/>
```

---

## Known issues

1. **Types not in the barrel.** `AgingTone` (charts.tsx, the type of `AgingBars` `tones`), `Tone` (the `tone` of
   `Marker` / `StatusText` / `statusInfo`) and the constant `ACTOR_COLORS` (actors.tsx) are exported from their files
   but not from `index.ts`. Pass string literals, or import from the file path until the barrel is fixed.
2. **`BalanceMark`** is exported from `reports.tsx` (and used by `JournalEntryTable`) but not from the barrel, while
   `shared.tsx` still holds a near-identical `BalancedIndicator` that nothing uses. `shared.tsx` also exports unused
   `Muted`, `tableWrap`, `tableBase`, `thBase`, `tdBase`, `numCell` (dead code from the first build).
3. **`violet` tone** is still accepted by `Marker` / `StatusText` and renders as the accent (same as `teal`).
   DESIGN_SYSTEM forbids a violet "AI" colour; do not use it.
4. **`BotAvatar state="working"` on a person or the system shows nothing visible** (the border light is bots only);
   only the tooltip and screen-reader text change.
5. **`BotAvatar actorType="employee" | "client"` on a named person has no visual effect** (same initials circle); the
   old "tints initials" behaviour is gone. Only `"system"` changes the drawing.
6. **`BotAvatar` tooltips use the built-in role** from `@/lib/bots`, which can differ from the API's (bot 03).
7. **`ExtractionFields` currency**: field rows append a non-USD currency code, but the line-item amounts and the
   Total footer are formatted as plain dollars.
8. **`MessageThread` height detection** is a regex on `className`: `max-h-*` or `min-h-*` alone counts as "a height"
   and suppresses the `h-[30rem]` default, so the thread can grow without bound.
9. **`DocumentPreview` PDF frame** is cropped for Chrome's PDF viewer (its margin is about 10px a side); another
   browser's viewer with no margin loses those few pixels at the page edge, which are blank on an invoice.
10. **Name clash**: `@/lib/types` exports an interface `MessageThread` (thread + client) with the same name as the
    component. Alias one when a file needs both.
11. `statusInfo` client override for `doc.needs_review` ("In review") equals the default label: a no-op entry.
12. **Shared components import each other's files, not barrels**: `ActivityFeed` imports `@/components/fx/agent` and
    `@/components/fx/layout`, and fx imports `@/components/domain/actors` / `chips`, so neither barrel imports the
    other (that would be a cycle).
