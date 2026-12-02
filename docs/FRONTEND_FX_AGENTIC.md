# fx: bots, decisions, money

API reference for the parts that show bots working, people deciding and money moving:
`frontend/src/components/fx/flow.tsx`, `agent.tsx` and `payment.tsx`. Live specimens in both themes:
`/design/fx-agentic` (`frontend/src/app/design/fx-agentic/page.tsx`).

```tsx
import { BotFlow, FleetFlow, ToolCall, Thinking, WorkingRow, WhoseMove, PaymentCard } from "@/components/fx";
```

Always import from `@/components/fx` (the showcase imports the sub-files directly; product pages should not).
What each block is for and when to use it: `docs/DESIGN_SYSTEM.md` sections 6 and 7. The structural blocks
(`Figure`, meters, `Section`, `WorkingBorder`, …) are in `docs/FRONTEND_FX.md`.

All of these are Client Components and theme-neutral: they read tokens, so they work in `paper` and `console`
without props. Colour follows the design-system rule: accent = the machine has it, warn = the firm's employee
("accountant"), info = the client, danger = blocked.

| Export | Kind | File |
|---|---|---|
| [`BotFlow`](#botflow) | component | flow.tsx |
| [`flowFromWorkflow`](#flowfromworkflow) | helper | flow.tsx |
| [`WORKFLOW_BLUEPRINTS`](#workflow_blueprints) | constant | flow.tsx |
| [`FleetFlow`](#fleetflow) | component | flow.tsx |
| [`ToolCall`](#toolcall) | component | agent.tsx |
| [`Thinking`](#thinking) | component | agent.tsx |
| [`WorkingRow`](#workingrow) | component | agent.tsx |
| [`WhoseMove`](#whosemove) | component | agent.tsx |
| [`PaymentCard`](#paymentcard) | component | payment.tsx |
| `FlowActor`, `FlowNode`, `BotFlowProps`, `FleetBotState`, `FleetBot`, `FleetFlowProps` | types | flow.tsx |
| `ToolCallProps`, `ThinkingProps`, `WorkingRowProps`, `WhoseMoveProps` | types | agent.tsx |
| `PaymentStatus`, `PaymentRow`, `PaymentCardProps` | types | payment.tsx |

---

## BotFlow

```tsx
import { BotFlow, type FlowNode, type FlowActor, type BotFlowProps } from "@/components/fx";
```

One workflow as a chain of steps: who does each step, where the work is now, and who it waits on (workflow detail,
the landing "How it works", the client's "What happens next").

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `nodes` | `FlowNode[]` | required | The steps, in order. |
| `activeId` | `string \| null` | first node whose `status` is `active`, `waiting` or `blocked` | The current step. `null` = no current step. |
| `orientation` | `"horizontal" \| "vertical" \| "auto"` | `"auto"` | See layout below. |
| `size` | `"sm" \| "md"` | `"md"` | Step marker size (`sm` = 20px, `md` = 28px) and text size. |
| `showLabels` | `boolean` | `true` | `false` = markers and connectors only, always one row; the text moves to a `title` tooltip and screen-reader text. |
| `animate` | `boolean` | `true` | `false` = no travelling light; the connector into the current step is drawn still, solid, in its tone. |
| `onNodeClick` | `(id: string) => void` | none | Makes every node a `<button>` (hover wash, keyboard focus). |
| `className` | `string` | none | On the outer wrapper. |
| `label` | `string` | `"Workflow steps"` | Accessible name of the `<ol>`. |
| `viewer` | `"employee" \| "client"` | none | Who is reading: their own steps say "You" and "Waiting on you". |

`FlowNode`:

| Field | Type | Meaning |
|---|---|---|
| `id` | `string` | Unique within the flow (used as key and for `activeId`). |
| `label` | `string` | The step, e.g. "Review". |
| `actor` | `FlowActor` | `{ kind: "bot"; bot: BotId }` \| `{ kind: "client" }` \| `{ kind: "employee" }` \| `{ kind: "system" }`. |
| `status?` | `"pending" \| "active" \| "waiting" \| "done" \| "blocked" \| "skipped"` | Left out, it is derived from the node's place relative to `activeId` (before = done, at = active, after = pending); with no current step it stays neutral. |
| `klass?` | `GuardrailClass \| null` | Draws a compact `GuardrailBadge`; with no note, the class label (e.g. "Employee review") is the note. |
| `note?` | `string` | One line under the actor (clamped to 3 lines, full text in `title`). On the current step it takes the step's tone. |
| `waitsOn?` | `"employee" \| "client" \| null` | Who the step hands to. Sets a waiting step's tone (employee = warn, client = info) and, on a bot step that is not waiting / blocked, extends the actor line: "Controller, then accountant". Left out, a waiting step reads it from its actor, then its class (C = client), else employee. |

Behaviour:

- **Node:** a step marker, then the label, the actor line in words ("Accounting bot", "System", "Client",
  "Accountant", or "You" for the `viewer`; "Controller bot, then accountant" when a bot hands to a person), then the
  guardrail badge and note. With no `note`, the current step says "Working now", "Waiting on client / accountant /
  you" or "Blocked". The marker is a ring with the step's number (1, 2, 3 … in order), a check once the step is
  `done`, dashed while it is `pending` / `skipped`, and tinted on the current step by tone: `active` accent,
  `waiting` warn or info, `blocked` danger. It is deliberately not the bot's numbered tile: in a sequence, tiles
  01–07 read as step numbers (03, 04, 06, 05 …). Long actor names wrap and break rather than spill into the next step.
- **Connectors:** solid into a step that has started or finished, dashed into a `pending` / `skipped` step, plain
  hairline when the next node has no status.
- **Beam** (Magic UI AnimatedBeam) on the connector into the current step, only when that step is not the first and
  its status is `active` / `pending` (accent) or `waiting` (warn / info, slower: 4s pass, 3s pause). A `blocked` or
  `done` current step gets no beam. Under `prefers-reduced-motion` the beam is a still line in the tone at 55% opacity.
- **Layout (`auto`)** uses container queries on its own width: one row when each node gets at least 6.75rem (`md`)
  / 5.75rem (`sm`); with six or more nodes that do not fit, two rows of `ceil(n/2)` (the first row's last connector
  fades out); narrower still, a vertical list. `horizontal` forces one row and scrolls horizontally inside its wrapper
  only below 5.5rem per node (`md`; 4.75rem `sm`), so eight steps fit beside the docked Ask Grok panel at 1440px
  (the beam stays attached while scrolling). `vertical` (or fewer than two nodes) is always the list.
  `showLabels={false}` is always a row.
- **Accessibility:** `<ol aria-label={label}>`; the current item has `aria-current="step"`; each node has
  screen-reader text "Step 2 of 8, working now" ("waiting on you" for the `viewer`'s own step).
- **Empty:** `nodes=[]` renders the line "No steps yet." (`text-xs text-ink-3`).

```tsx
const flow = flowFromWorkflow(workflow, { viewer: "employee" });
<BotFlow nodes={flow.nodes} activeId={flow.activeId} onNodeClick={openStep} label="Bill to Pay steps" />
```

---

## flowFromWorkflow

```tsx
import { flowFromWorkflow } from "@/components/fx";
```

Turns real `workflow.steps` from the API into `BotFlow` nodes, read the way `WorkflowStepper` reads them.

`flowFromWorkflow(workflow: Pick<Workflow, "steps">, options?: { viewer?: "employee" | "client" }): { nodes: FlowNode[]; activeId: string | null }`

- Status map: `running` → `active`, `failed` → `blocked`, the rest unchanged (unknown → `pending`).
- Actor: a bot id → bot; `"client"` / `"employee"` → person; anything else → system.
- Note: running "Working now"; waiting "Waiting on client / accountant / you" (from `waiting_on` and `viewer`;
  "Waiting" when `waiting_on` is null); blocked "Blocked"; failed "Failed"; skipped `summary ?? "Skipped"`;
  otherwise `summary`. The summary is API prose, so it goes through `readableText` from `@/lib/format` (an ISO date
  in it reads "Nov 24" like every other date).
- `waitsOn` = `step.waiting_on`. Node id = `step.key` (or `step-N`), de-duplicated.
- `activeId`: the first running / waiting / blocked / failed step, else the first pending step, else `null`
  (everything finished). A pending current step gets an accent beam in `BotFlow` (work is moving into it).
- `workflow.steps` missing → `{ nodes: [], activeId: null }`.

```tsx
const { nodes, activeId } = flowFromWorkflow({ steps: workflow.steps }, { viewer: "client" });
```

---

## WORKFLOW_BLUEPRINTS

```tsx
import { WORKFLOW_BLUEPRINTS } from "@/components/fx";
```

The two workflows as static node lists (ids are the backend step keys), for explaining the process where there is
no live run: landing, onboarding, empty states.

`WORKFLOW_BLUEPRINTS: { ap_invoice: FlowNode[]; month_end_close: FlowNode[] }`

- `ap_invoice`: upload, extract, classify, review (B), authorize (C), execute, sync, learn (B).
- `month_end_close`: kickoff, reconcile, explain (C), adjust, review, signoff (B), publish, learn (B).

No node has a status: render as a neutral map, or pass `activeId` to walk through it.

```tsx
<BotFlow nodes={WORKFLOW_BLUEPRINTS.ap_invoice} activeId="review" />
```

---

## FleetFlow

```tsx
import { FleetFlow, type FleetBot, type FleetBotState, type FleetFlowProps } from "@/components/fx";
```

The seven bots as one standing picture with live state and the current handoff (AI Workforce, landing).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `bots` | `FleetBot[]` | required | State per bot. A bot missing from the array renders `idle` with its role as the detail line; ids outside the seven are ignored. |
| `handoff` | `{ from: BotId; to: BotId } \| null` | none | Work passing between two bots now: a beam between their tiles. `from === to` and unknown ids are ignored. |
| `onBotClick` | `(id: BotId) => void` | none | Makes every tile a `<button>`. |
| `className` | `string` | none | On the outer wrapper. |
| `viewer` | `"employee" \| "client" \| null` | `"employee"` | Who is reading. The AI Workforce reader is the firm's employee, so work parked at the firm reads "Waiting on you"; `null` is a reader outside the firm ("Waiting on accountant"). |

`FleetBot`: `{ id: BotId; state: FleetBotState; detail?: string; waitsOn?: "employee" | "client"; role?: string; name?: string }`.
`FleetBotState`: `"idle" | "working" | "waiting" | "paused" | "blocked"`. `detail` is one line (clamped to two
lines, full text in `title`); `waitsOn` applies to `waiting` only (default employee). `role` and `name` are the
bot's own wording from the API (`bot.role`, `bot.name`) and win over the built-in ones from `@/lib/bots`, which are
used only when they are left out (and can differ: bot 03 is "Intake & extraction" in the API, "Extraction &
evidence" built in). Pass them from the roster: the AI Workforce page does (`FleetSection` in
`components/employee/workforce/fleet.tsx` maps each API bot to `{ id, name, role, state, waitsOn, detail }`), so an
idle tile's role line reads the same as the roster under the diagram.

Behaviour:

- **Order:** by number. Chief of Staff (01) above; the working line 02, 03, 04, 05, 06, with Learning (07) at the
  end. The roster, the inspector and the line read the same.
- **Tile, stacked (narrow):** number tile | name over `detail ?? role ?? built-in role` | state words on the right
  (wrapping to a second line when long).
- **Tile, wide:** the number tile, then the name (up to two lines, never cut), the state (marker + words, wrapping),
  then the detail (two lines). Every tile's name starts on the same line, whatever its state says.
- **State on the tile itself** (DESIGN_SYSTEM section 6), through `BotAvatar state`: working = a light on the number
  tile's border and an accent number (the words' marker pulses); waiting on the firm = warn corner marker; waiting on
  the client = info corner marker (`waiting-client`); blocked = danger marker; paused = dimmed number with two bars.
  The words: Idle, Working, Waiting on you / accountant (warn), Waiting on client (info), Paused, Blocked (danger).
  The number tile is `aria-hidden` and has no tooltip of its own: the name and state are real text.
- **Layout** by container query on its own width (`@container/fleet`): from 56rem, the Chief of Staff centred on
  top with a straight faint line from its bottom edge to the top of each bot, the working line of six below (dashed
  link to Learning), and a dashed curve from Learning back to the start captioned "Published rules feed back into the
  line". Below 56rem: a single list on one rail down the number tiles.
- **Handoff beam** (accent, 2.6s pass, 0.9s pause), always in view: with the Chief of Staff at one end it runs along
  that bot's fan line (from the orchestrator's edge to the top of the bot, in whichever direction the work goes);
  between two bots of the line it is an arc over the row, from the top of one tile to the top of the other; stacked,
  it runs down the rail across the tiles' surfaces and under their number tiles. Reduced motion: a still accent line.
- **Accessibility:** `role="list"` named "The seven bots"; tiles are list items; the name, state and detail are
  real text (the button's name reads "Accounting, Working, Coding GL-20418").

```tsx
<FleetFlow
  bots={roster.map((bot) => ({ id: bot.id, name: bot.name, role: bot.role, state: live(bot).state, waitsOn: live(bot).waitsOn, detail: live(bot).detail }))}
  handoff={{ from: "document_intelligence", to: "accounting" }}
  onBotClick={openInspector}
/>
```

---

## ToolCall

```tsx
import { ToolCall, type ToolCallProps } from "@/components/fx";
```

One bot tool call as a 24px mono chip, for activity timelines and workflow detail.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `name` | `string` | required | Tool name, e.g. `"review_proposal"`. Truncates. |
| `state` | `"running" \| "ok" \| "failed"` | `"ok"` | `running` animates; `ok` and `failed` are settled. |
| `durationMs` | `number \| null` | none | Reported duration of a settled call ("842 ms", "12.4 s" from 10s). Left out, a chip that ran on screen keeps the time it measured (also when it fails); one that mounts settled shows no time. |
| `className` | `string` | none | On the chip. |

Behaviour:

- `running`: React Bits CallChip with an accent wipe and a live timer; it is a `role="status"` live region.
- A chip that was `running` while mounted settles in place when it turns `ok` (the check rolls in; shows
  `durationMs` if given, else the measured time) and stays a CallChip from then on.
- A chip that mounts `ok` or `failed` is plain markup (no timers or live region), so a feed can hold dozens (the
  `ActivityFeed` draws every tool call with it): `ok` = check icon in ink-3; `failed` = danger hairline and a danger
  X. The time is `text-ink-3` (not a faded ink-2, which fell below 4.5:1 on the well). Screen-reader text: ", done in
  842 ms" / ", failed after 842 ms" / ", failed".
- A chip that was `running` on screen and turns `failed` becomes the plain failed chip and keeps the time it ran for
  when no `durationMs` is given.
- Reduced motion: the wipe and glyph roll are cut; the running timer updates every 100ms.

```tsx
<ToolCall name="propose_journal_entry" durationMs={1204} />
<ToolCall name="draft_message" state="running" />
```

---

## Thinking

```tsx
import { Thinking, type ThinkingProps } from "@/components/fx";
```

The one-line "thinking" indicator for the Ask Grok panel and a bot's reasoning, folding to a result line when done.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `label` | `string` | required | What is happening, e.g. "Checking the vendor file". Keep it short: the line does not wrap. |
| `working` | `boolean` | required | `true` while the bot is at it; set `false` and the line settles to `doneLabel` + time. |
| `steps` | `string[]` | none | A trace shown under the line while working (last step pulses); it collapses when done and the line becomes a toggle (`aria-expanded`, chevron). |
| `doneLabel` | `string` | "Thought for" (with a clock), else "Done thinking" | Settled text; the time follows it, e.g. "Checked 3 rules in" + "4.1s". |
| `elapsed` | `number` | none | Seconds, for a stored trace that never ran on screen. Fixes the clock to this value (it also stops a live clock). |
| `className` | `string` | none | On the line. |

Behaviour: React Bits ThoughtLine, 13px, accent dot glyph. While working the label shimmers and the clock runs
(0.1s steps, "1m 2.3s" past a minute). A line that mounts already finished shows no clock unless `elapsed` is given.
Settling is announced through a `role="status"` region. Reduced motion: no shimmer, the breathing is shallower and
slower, no blur on the label swap.

```tsx
<Thinking label="Asking Grok about November margin" working={pending} doneLabel="Answered in" />
```

---

## WorkingRow

```tsx
import { WorkingRow, type WorkingRowProps } from "@/components/fx";
```

"A bot is working on this right now": its tile, what it is doing and a live stopwatch, for lists of running work.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `bot` | `BotId \| string` | none | Bot id or display name ("Controller bot"); draws its `md` tile (a person's name draws initials). Left out, the loader stands in for the tile. |
| `label` | `string` | required | What the bot is doing. Truncates. |
| `detail` | `string` | none | One quiet line under it (subject, id, count). Truncates. |
| `since` | `string \| null` | none | ISO start time: shows a mono stopwatch "0:42", "12:05", "1:02:45". Missing or unparseable = no stopwatch. |
| `className` | `string` | none | On the row (rows carry no padding or rules: add `py-3` and use `divide-y` on the list). |

Behaviour: `role="status"` with ", in progress" for screen readers (inside the truncated label line, which is
`relative` so the truncation clips that text too: a long label no longer widens the page on a phone). With a `bot`,
the React Bits LatticeLoader sits
at the right before the stopwatch. All rows on a page share one clock that ticks once a second; the stopwatch is
empty during server render and hydration. Reduced motion: the loader keeps a slow synchronised pulse.

```tsx
<div className="divide-y divide-line border-y border-line">
  <WorkingRow className="py-3" bot="accounting" label="Reconciling the bank feed" detail="214 bank lines · WF-2040" since={step.started_at} />
</div>
```

---

## WhoseMove

```tsx
import { WhoseMove, type WhoseMoveProps } from "@/components/fx";
```

Whose move it is, as a small square marker plus words: page headers, table cells, lane headings.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `who` | `"bot" \| "employee" \| "client" \| "blocked" \| "done"` | required | Sets marker, colour and default words. |
| `label` | `string` | "Bots working" / "Needs accountant" / "Waiting on client" / "Blocked" / "Completed" | Your own words. |
| `live` | `boolean` | `false` | `who="bot"` only: pulse the marker. One or two per view. |
| `className` | `string` | none | On the span. |

Behaviour: inline, 13px medium, one line, truncates. Words take the colour of the person who has to act (employee
warn, client info, blocked danger); `bot` stays `text-ink-2` with an accent marker; `done` is a check icon in
`text-ink-3`. Under reduced motion the global reset stops the pulse.

```tsx
<WhoseMove who="employee" label="Needs you" />
```

---

## PaymentCard

```tsx
import { PaymentCard, type PaymentCardProps, type PaymentRow, type PaymentStatus } from "@/components/fx";
```

The payment summary a client authorizes (client To-do, workflow detail): payee, the amount as the largest thing,
ruled invoice facts, status and the Authorize / Decline buttons.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `payee` | `ReactNode` | required | Who gets paid. |
| `amount` | `number` | required | USD. Always two decimals, cents set back in `text-ink-3`; negative as "-$1,284,036.50"; a non-finite value shows $0.00. |
| `memo` | `ReactNode` | none | One line under the amount: what it is for. Hidden when empty. |
| `rows` | `PaymentRow[]` | none | Ruled label / value facts. Section omitted when empty. |
| `status` | `PaymentStatus` | none | Marker + words top right and a quiet frame. No status = no status line. |
| `statusLabel` | `string` | per status | Replaces the default words, e.g. "Needs your OK". |
| `footer` | `ReactNode` | none | Action buttons (kit `Button`s), primary last so it sits at the right. Hidden when empty. |
| `className` | `string` | none | On the card; wins over its defaults. |

`PaymentRow`: `{ label: string; value: ReactNode; mono?: boolean }`. `mono` sets the value in Geist Mono (invoice
numbers, references, account endings). An empty value (`null`, `undefined`, `""`, `false`) renders an em dash in
`text-ink-4`.

`PaymentStatus` and its look:

| Status | Default words | Look |
|---|---|---|
| `draft` | Draft | grey marker |
| `awaiting` | Awaiting authorization | info marker and words, `border-info-line` frame |
| `authorized` | Authorized | accent marker and words |
| `paid` | Paid | check icon, ok words |
| `blocked` | Blocked | danger marker and words, `border-danger-line` frame |
| `declined` | Declined | grey marker; payee and amount muted (the whole amount, cents included, in `text-ink-3`: ink-4 cents would fall below 3:1) |

Behaviour: an ordinary `ui-card` that fills its width; place it in a column of about 26 to 30rem. It is its own
container: from 28rem wide the padding grows and the amount goes from 2.5rem to `text-5xl`; below 20rem the footer
buttons stretch to equal widths. Renders `data-status`. It has no confirmation of its own: put the decline (and any
consequential action) behind the kit `ConfirmDialog`.

```tsx
<PaymentCard
  payee={bill.vendor_name}
  amount={bill.amount}
  memo={bill.description}
  status="awaiting"
  statusLabel="Needs your OK"
  rows={[{ label: "Invoice", value: bill.invoice_number, mono: true }, { label: "Due", value: dateLong(bill.due_date) }]}
  footer={<><Button variant="secondary" onClick={askDecline}>Decline</Button><Button onClick={authorize}>Authorize</Button></>}
/>
```

---

## Known issues

1. **`FleetBotState` is its own type.** It has the five fleet states; a fleet tile waiting on the client is
   `state: "waiting", waitsOn: "client"`, which FleetFlow draws as `BotAvatar state="waiting-client"`. `BotState`
   (domain) has the six tile states.
2. **ToolCall: chips that ran stay heavy.** Once a chip has been `running` and settled `ok` it stays an animated
   CallChip with a `role="status"` live region for the rest of its life.
3. **Thinking `doneLabel` default.** The source comment says the default is "Thought for"; a line that mounts already
   finished without `elapsed` actually says "Done thinking".
4. **WorkingRow is a live region per row.** Every row has `role="status"`, so a list of several running rows is
   several polite live regions.
5. **BotFlow `activeId` that matches no node** is silently treated as no current step (no warning, no beam).
