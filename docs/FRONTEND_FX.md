# Shared building blocks: figure, meters, layout, effects

API reference for `frontend/src/components/fx/figure.tsx`, `meters.tsx`, `layout.tsx` and `effects.tsx`.
The agentic blocks (BotFlow, FleetFlow, ToolCall, Thinking, WorkingRow, WhoseMove, PaymentCard) are in
`docs/FRONTEND_FX_AGENTIC.md`. What each block is for, and when not to use it: `docs/DESIGN_SYSTEM.md` sections 5 to 7.
Every example here is taken from, or checked against, the live reference at `/design/fx-core`
(`frontend/src/app/design/fx-core/page.tsx`).

```tsx
import {
  Figure, type FigureFormat,
  SegmentBar, DotMeter, SplitBar, Ring, Sparkbars, type MeterTone,
  Masthead, Section, Panel, EmptyLine, KeyValueStrip, Texture, Reveal, RevealGroup, LiveDot, RefText, Rule,
  WorkingBorder, ScanOverlay, GlowCard,
} from "@/components/fx";
```

## Things to know first

- All files are `"use client"`. Every page is a Client Component, so import them anywhere.
- `className` is merged with tailwind-merge (`cn`): a utility you pass replaces the default for the same property
  (`<Panel className="p-3.5">` replaces the card padding).
- **Tones** (`MeterTone`) say whose move it is, never a hue: `accent` / `ok` the machine has it · `warn` the firm's
  employee · `info` the client · `danger` blocked · `muted` nobody's move (done, neutral, not started).
- **Reduced motion.** `globals.css` cuts every CSS animation and transition to 0.01ms under
  `prefers-reduced-motion: reduce`; the JS-driven pieces (Figure, WorkingBorder, ScanOverlay, GlowCard) check the
  media query themselves. Nothing here hides content behind an animation when motion is reduced, and every moving
  state keeps a still sign (a resting light, a "Reading…" label).
- **Empty values** never render blank: Figure, DotMeter and Sparkbars print a dim `—` plus screen-reader text;
  KeyValueStrip prints `—` for an empty value and nothing at all for an empty list.
- No wrapper in `layout.tsx` creates a stacking context or clips while at rest, except `KeyValueStrip` (a size
  container that clips sideways). In `effects.tsx`, `GlowCard` clips and isolates; `WorkingBorder` only clips its light.

---

## Figure (`figure.tsx`)

### `Figure`

The headline number: cash in the bank, decisions waiting, automation rate. Prints the real value on the first paint and
rolls only the digits that changed when the value changes (vendored React Bits `Counter`).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `value` | `number \| null \| undefined` | required | The number. `null`, `undefined`, `NaN` or `±Infinity` render a dim `—` with "No value" for screen readers. |
| `format` | `FigureFormat \| (n: number) => string` | `"money"` | Named format (below) or any formatter. |
| `className` | `string` | | Size, weight, colour. Without it the figure takes the surrounding type (works inside `<Stat value>` or a sentence). |
| `animate` | `boolean` | `true` | `false` prints plain text that never moves. Use it in dense lists and tables. |
| `dimCents` | `boolean` | `false` | Only with `format="money"`: the decimal point and cents are set at 0.56em in `text-ink-3`. |
| `title` | `string` | | Native tooltip. With `format="compact"` it defaults to the full amount (`money(value)`). |
| `intro` | `boolean` | `false` | Also roll the digits once when the figure is first 50% in view. Only for the one focal figure of a page. |

`FigureFormat` (all built on `@/lib/format`, so a Figure reads like the same number elsewhere):

| Format | Input → output |
|---|---|
| `"money"` | `74783.03` → `$74,783.03` (negative: `-$1,204.50`) |
| `"money0"` | `74783.03` → `$74,783` |
| `"compact"` | `74783.03` → `$74.8k`; `1500` → `$1.50k`; `2400000` → `$2.4M` |
| `"percent"` | ratio, one decimal: `0.57` → `57.0%` |
| `"points"` | difference of two ratios: `-0.05` → `-5.0 pts`, `0.031` → `+3.1 pts`, near zero → `0.0 pts` |
| `"int"` | rounded, grouped: `1284.4` → `1,284` |

Behaviour:
- Renders a `span` with `role="img"` and `aria-label` set to the formatted text, `tabular-nums`, `whitespace-nowrap`.
- Roll: 0.55s per digit, 0.03s stagger, no bounce. Same value on a refresh = no movement. Reduced motion: digits jump.
- A custom `format` animates only if the odometer can reproduce its text exactly (prefix + one number + suffix, e.g.
  `` (n) => `${n.toFixed(1)}h` ``); otherwise it is shown as static text, never altered.
- `intro` does nothing when `animate={false}`, when the text cannot roll, or with reduced motion.

```tsx
<p className="ui-label">Cash in the bank</p>
<Figure value={overview.cash} dimCents intro className="ui-figure mt-3 text-5xl sm:text-6xl" />

<Stat bare label="Gross margin" value={<Figure value={overview.gross_margin} format="percent" />} />
<Figure value={stats.hours_saved_30d} format={(n) => `${n.toFixed(1)}h`} className="ui-figure text-2xl" />
<Figure value={row.cash} animate={false} className="font-mono text-[0.8125rem] text-ink" />  {/* in a table */}
```

---

## Meters (`meters.tsx`)

Small, non-interactive instruments that sit under a number or in a table cell. Each carries its reading as text
(`role="img"` + `aria-label`, plus a native tooltip), so colour is never the only carrier.

### `MeterTone` (type)

`"accent" | "ok" | "warn" | "info" | "danger" | "muted"`. Fills map to `bg-accent`, `bg-ok`, … and `muted` to
`bg-ink-4` (`text-ink-3` for SVG marks). Also used by `Panel`, `LiveDot`, `WorkingBorder`.

### `SegmentBar`

Discrete progress: workflow steps (3 of 8), a test run (11 / 11), extraction confidence in fifths.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `total` | `number` | required | Number of cells. Floored, minimum 1. |
| `value` | `number` | required | Finished cells (the first `value` are filled). Clamped to `0..total`. |
| `tone` | `MeterTone` | `"accent"` | Fill colour of finished cells. |
| `activeIndex` | `number \| null` | | 0-based cell in progress: drawn at 35% of the tone with a slow breathing pulse. `null` / out of range = none. |
| `size` | `"xs" \| "sm" \| "md"` | `"sm"` | Bar height 4 / 6 / 8 px. |
| `label` | `string` | | What is counted, prefixed to the reading: `"Bill to Pay: 3 of 8, step 4 in progress"`. |
| `className` | `string` | | |

Behaviour: the bar is `w-full`; constrain it with `max-w-*` / `w-*`. More than 24 cells are drawn as 24 at the same
proportion (the reading keeps the real numbers). Pass `activeIndex={value}` (the cell after the last finished one);
a lower index draws that finished cell as in progress. Reduced motion: the active cell is lighter but still.
Nothing to count (`total` 0, negative or not finite): one empty track, read as "0 of 0".

```tsx
<SegmentBar size="xs" total={8} value={card.done} activeIndex={card.done < 8 ? card.done : null} label="Bill to Pay" />
<SegmentBar className="max-w-56" total={11} value={11} tone="ok" label="Test run" />
```

### `DotMeter`

One dot per item (a bill, an invoice, a document) coloured by its state; the open-invoices or bills-to-pay line under a
stat.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `items` | `{ tone: MeterTone; label?: string }[]` | required | One entry per dot; `label` is that dot's tooltip. |
| `max` | `number` | `24` | Dots shown; the rest collapse into a mono `+N` whose tooltip lists up to 12 of their labels. |
| `size` | `"sm" \| "md"` | `"sm"` | 6px or 8px squares. |
| `label` | `string` | `"N items"` | Screen-reader reading. Write it: `"8 open invoices, 3 of them late"`. |
| `className` | `string` | | |

Empty `items`: a dim `—`, with `label ?? "None"` for screen readers. Wraps onto several lines when narrow.

```tsx
<DotMeter
  size="md"
  label="8 open invoices, 3 of them late"
  items={invoices.map((inv) => ({ tone: inv.days_overdue > 0 ? "warn" : "muted", label: `${inv.number} · ${money(inv.amount)}` }))}
/>
```

### `SplitBar`

One bar split in proportion to its parts, with a legend of exact values. Receivables and payables aging.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `parts` | `{ value: number; tone: MeterTone; label: string }[]` | required | Negative / non-finite values count as 0. |
| `format` | `(n: number) => string` | grouped number (`toLocaleString`) | How values are written in the legend and tooltips, e.g. `money`. |
| `legend` | `boolean` | `true` | The labelled values under the bar. Without it the bar itself carries the reading as `aria-label`. |
| `className` | `string` | | |

Behaviour: zero parts are left out of the bar but still listed (in `text-ink-3`); all zero = one empty grey track.
Parts animate their widths (500ms) when values change. With the legend it is an `@container` and the legend grid picks
its columns from its own width (all parts in one row when they fit), so it **needs a width from its parent** (a block,
a grid cell or `w-*`); inside an inline-flex row it collapses.

```tsx
<SplitBar
  format={money}
  parts={aging.map((bucket, i) => ({ value: bucket.amount, tone: (["muted", "info", "warn", "danger"] as const)[i], label: bucket.label }))}
/>
<SplitBar legend={false} format={money} className="max-w-72" parts={parts} />
```

### `Ring`

A ring gauge for a 0..1 share with a short reading in the middle: close progress, extraction confidence.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `value` | `number` | required | 0..1, clamped. |
| `size` | `number` | `48` | Outer diameter in px (minimum 8). |
| `stroke` | `number` | `4` | Ring thickness in px. |
| `tone` | `MeterTone` | `"accent"` | |
| `children` | `ReactNode` | | Centred inside (12px, medium). Keep it to a few characters ("6/9", "87%"). |
| `label` | `string` | `"Progress"` | Reading for screen readers and tooltip: `"November close: 67%"`. |
| `className` | `string` | | |

Behaviour: the arc animates (700ms) when `value` changes; no animation on mount.

```tsx
<Ring value={6 / 9} size={56} stroke={5} label="November close">6/9</Ring>
```

### `Sparkbars`

A tiny trend for a table cell or next to a headline figure; the latest value is full strength, the earlier ones quieter.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `values` | `number[]` | required | Oldest first. Negative values hang below the baseline. |
| `tone` | `MeterTone` | `"muted"` | |
| `height` | `number` | `20` | px (minimum 4). Width is fixed by the count: 3px bars, 2px gaps. |
| `label` | `string` | `"Trend over N periods: rising \| falling \| flat"` | Screen-reader reading and SVG `<title>`. |
| `className` | `string` | | |

Behaviour: shows shape, not exact proportion. When every value has the same sign and the smallest is above 30% of the
largest, differences are stretched so the trend stays visible; equal values draw at 60% height. Empty array: a dim `—`
(`label ?? "No trend yet"` for screen readers). No animation.

```tsx
<Sparkbars values={row.revenue} label={`Revenue over 6 months, latest ${money(row.revenue[5], { cents: false })}`} />
<Sparkbars values={cashByMonth} height={36} tone="accent" label="Cash at month end over 12 months: rising" />
```

---

## Layout (`layout.tsx`)

### `Masthead`

The top of a top-level page when the header carries more than a title: a hero figure, a stat strip. (A header with
only a title and actions is `PageHeader` from `@/components/ui`.)

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `eyebrow` | `ReactNode` | | Small `ui-label` above the title (plain words: no coloured square, which would read as a live status). |
| `title` | `ReactNode` | required | The page `<h1>` (`ui-title`, 22px, 28px from `sm`, scaled per theme by `--title-scale`). |
| `subtitle` | `ReactNode` | | One line under the title, `max-w-2xl`, `text-ink-3`. |
| `actions` | `ReactNode` | | Right of the title; drops under it on its own when the two no longer fit. |
| `texture` | `"dots" \| "grid" \| "none"` | `"none"` | A very faint pattern behind the right of the header, radially masked. |
| `children` | `ReactNode` | | Under the title row (24px gap, 32px from `sm`). |
| `className` | `string` | | |

No outer margin: the page stack (`space-y-*`) sets the distance to what follows. Empty `eyebrow` / `subtitle` /
`actions` / `children` render nothing.

```tsx
const assistant = useAssistant(); // from "@/components/providers/portal"
<Masthead
  eyebrow={overview.period_label}
  title={`Good afternoon, ${firstName}`}
  subtitle={`Here is where ${client.name} stands today.`}
  actions={<Button onClick={() => assistant.open()}>Ask Grok</Button>}
>
  <Figure value={overview.cash} dimCents intro className="ui-figure text-5xl sm:text-6xl" />
</Masthead>
```

### `Section`

The default page container: small title, optional count and description, an action on the right, a hairline, then the
content. No surface, no padding box.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `label` | `string` | | Small `ui-label` above the title. Becomes the `aria-label` when there is no title. |
| `title` | `ReactNode` | | The heading (14px semibold); labels the `<section>`. |
| `level` | `2 \| 3 \| 4` | `2` | Heading element of the title: `3` inside a `Drawer`, a dialog or a detail pane whose own title is the `h2`, `4` one level further down. Same look at every level. |
| `description` | `ReactNode` | | 13px `text-ink-3` line directly under the title (`max-w-2xl`). |
| `action` | `ReactNode` | | Right of the title: usually one small ghost or secondary button. |
| `count` | `number \| null` | | Shown after the title, grouped. `0` is shown; `null` / `undefined` hide it. |
| `children` | `ReactNode` | required | |
| `rule` | `boolean` | `true` | The hairline under the header. Content starts 16px below it (4px when `false`). |
| `id` | `string` | | For hash links; `scroll-mt-6` keeps the title clear of the top. |
| `className` | `string` | | |
| `contentClassName` | `string` | | On the content wrapper. `pt-0` for a ruled list or table that should start on the hairline; `pt-1.5` for an `EmptyLine`. |

The title row is at least 32px tall with or without a button, so headers line up across a page. The description
belongs to the title: the action sits right of the title while the title line and the action fit side by side (the
description then wraps in the title's column), and otherwise drops under the description, so a narrow screen reads
title, description, action and never puts the action between the two. With no
`label`/`title`/`count`/`action`/`description` it renders only the content (no padding).

```tsx
<Drawer title="Rule RULE-007">        {/* the drawer title is the h2 */}
  <Section level={3} title="History">…</Section>
</Drawer>
```

```tsx
<Section
  title="Needs you"
  count={todos.length}
  contentClassName="pt-0"
  action={<Button size="sm" variant="ghost" className="-mr-2.5" iconRight={<ArrowRight />} onClick={openTodos}>All to-dos</Button>}
>
  <ul className="divide-y divide-line">{/* rows */}</ul>
</Section>
```

### `Panel`

A surface for an object you act on (a decision, a payment, a form, a workflow card). Wraps `ui-card`.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | |
| `padded` | `boolean` | `true` | `ui-card-pad` (16px, 20px from `sm`). `false` for edge-to-edge content such as a table. |
| `tone` | `MeterTone` | | The card's hairline takes the tone's line colour (`border-warn-line`, …): the quiet frame a `PaymentCard` uses for its status. No side bar. Say it in words with a status marker inside too. Use it on focal objects, not on every item of a list. Renders `data-tone`. |
| `className` | `string` | | |
| …rest | `HTMLAttributes<HTMLDivElement>` | | Spread on the `div` (`id`, `aria-*`, `onClick`, …). |

```tsx
<Panel tone="warn">
  <p className="text-sm font-medium text-ink">Approve a $4,024.00 bill from Lakeview Creamery</p>
  <p className="mt-1 text-xs text-ink-3">Waiting on you · Class B</p>
</Panel>
<Panel padded={false}><Table>{/* … */}</Table></Panel>
```

### `EmptyLine`

The one-line quiet empty state for a section (DESIGN_SYSTEM: "one quiet line"). For a view where it is the only
content, use the kit's `EmptyState`.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | The sentence. |
| `icon` | `ReactNode` | | lucide icon (or a `Marker`) in front; an svg is sized to 14px, stroke 1.75, `text-ink-4`, `aria-hidden`. |
| `action` | `ReactNode` | | One small button after the sentence. |
| `className` | `string` | | |

Behaviour: the icon sits in a 14px glyph column on the first line of the sentence (top-aligned when the sentence
wraps), the same column as rows led by a status `Marker` (`flex h-5 w-3.5` + 10px gap), so the sentence starts where
their text starts. The action follows the sentence while the whole sentence fits beside it on one line; otherwise it
drops under the sentence, aligned with the text (not the icon). The sentence wraps with `text-wrap: pretty`.

```tsx
<Section title="Work in progress" count={0} contentClassName="pt-1.5">
  <EmptyLine icon={<Inbox />}>Nothing is in progress. Upload a bill and you can follow it here, step by step.</EmptyLine>
</Section>
```

### `KeyValueStrip`

A ruled horizontal strip of label / value pairs: who a client is, what a workflow is about.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `items` | `{ label: string; value: ReactNode }[]` | required | Empty `value` (`null`, `undefined`, `false`, `""`) prints a dim `—`. |
| `className` | `string` | | |

Behaviour: one row when there is room; folds into a ruled 2-, 3- or 4-column grid as **its own width** shrinks
(container queries, columns chosen to avoid a single orphan), so it works beside the assistant panel. It is a size
container and clips sideways: portal any popover inside a value. Empty `items` renders `null`.

```tsx
<KeyValueStrip
  items={[
    { label: "Owner", value: client.owner_name },
    { label: "Controller", value: client.controller_name },
    { label: "Monthly fee", value: <span className="ui-num">{money(client.monthly_fee)}</span> },
    { label: "Workflow", value: <RefText href={`/employee/workflows/${wf.id}`}>{wf.id}</RefText> },
  ]}
/>
```

### `Texture`

A decorative ground (dots, grid, ledger rules, hatch) for the landing page and large empty areas; rare inside portals.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `kind` | `"dots" \| "grid" \| "ledger" \| "hatch"` | required | `tx-dots`, `tx-grid`, `tx-ledger`, `tx-hatch`. |
| `fade` | `"b" \| "t" \| "r" \| "x" \| "y" \| "radial" \| "none"` | `"none"` | Mask: fade to bottom, top, right, both sides, top and bottom, or outward from the centre. |
| `className` | `string` | | |

Absolutely positioned `inset-0`, `aria-hidden`, `pointer-events-none`, inherits the radius: the parent must be
`relative` (and `overflow-hidden` if it is rounded). Put it before the content.

```tsx
<div className="relative overflow-hidden rounded-[var(--r-card)] border border-line p-8">
  <Texture kind="grid" fade="radial" />
  <p className="relative text-sm text-ink-3">Drop a bill or receipt</p>
</div>
```

### `Reveal`

A one-time entrance for a page section: fade and 10px lift (`animate-rise`), 320ms, on mount.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | |
| `delay` | `number` | `0` | ms before it starts; clamped to 0..600. Fixed at mount (a later change is ignored). |
| `className` | `string` | | On the wrapping `div` (layout classes such as `col-span-2`). |

Behaviour: a data refresh re-renders without replaying; change the `key` to replay. Nothing stays on the element
afterwards (no transform, no stacking context). Reduced motion: no entrance at all (`motion-safe:`). It adds a `div`,
so in a grid the `Reveal` is the grid item.

```tsx
<Reveal delay={250} className="mt-3"><Panel>…</Panel></Reveal>
```

### `RevealGroup`

Staggers the entrance of its direct children; the usual root of a page body.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | Each direct child is wrapped in a `Reveal`. A child that already is a `<Reveal>` is kept (with its classes) and its own `delay` is added to its turn. |
| `stagger` | `number` | `50` | ms between children; clamped to 0..200. Children after the 9th arrive with the 9th. |
| `className` | `string` | | On the wrapping `div`: the page stack (`space-y-*`) or a grid. |

```tsx
<RevealGroup className="space-y-10 sm:space-y-12">
  <Masthead title="Finances" />
  <Section title="Overview">…</Section>
  <Section title="Statements">…</Section>
</RevealGroup>
```

### `LiveDot`

The small "live" marker: a dot with a slow ping and a label (feed headers, "7 bots online", "Waiting on Maya").

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `tone` | `MeterTone` | `"accent"` | |
| `label` | `string` | | Visible text (12px, `text-ink-3`). Without it the dot is announced as "Live". |
| `pulse` | `boolean` | `true` | The ping ring. Turn off for still states (paused, offline). |
| `className` | `string` | | |

Reduced motion: the ping stops; the dot stays.

```tsx
<LiveDot label="Live" />
<LiveDot tone="danger" label="Paused" pulse={false} />
```

### `RefText`

A mono id or reference in running text or a table cell (WF-2016, JE-00411). Never a chip.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | The id. |
| `href` | `string` | | Renders a link: Next `Link` for app paths, a plain `<a>` for `scheme:`, `//` and `#` hrefs (same tab). |
| `onClick` | `() => void` | | Without `href`: renders a `<button type="button">`. With `href`: also called on click. |
| `title` | `string` | | Tooltip / accessible description. |
| `className` | `string` | | |

Plain: `text-ink-3`. Link or button: `text-ink-2`, underlined, and a 28px hit area made with padding plus equal
negative margin, so the surrounding text does not move. `ActivityFeed` draws its workflow ids with it, so those links
are 28px targets on a phone too.

```tsx
<p className="text-xs text-ink-3">Due Dec 4 · <RefText href={`/client/todo?wf=${wf.id}`}>{wf.id}</RefText></p>
<RefText onClick={() => openEntry(je.id)} title="Open the journal entry">{je.id}</RefText>
```

### `Rule`

A hairline.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `fade` | `boolean` | `false` | Horizontal rule that fades out at both ends (`rule-fade`, `line-2`). |
| `vertical` | `boolean` | `false` | A 1px `role="separator"` between items of a flex row; stretches to the row height (`fade` is ignored). |
| `className` | `string` | | |

```tsx
<div className="flex items-center gap-3 text-xs text-ink-3">
  <span>Nov 30</span><Rule vertical className="h-3 self-center" /><LiveDot label="7 bots online" />
</div>
<Rule />
```

---

## Effects (`effects.tsx`)

The three places where the interface moves by itself or answers the pointer. None carries meaning alone: say it in
words next to it.

### `WorkingBorder`

Wraps one card or tile; while `active`, a light travels its border = a bot is working on this now.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `active` | `boolean` | required | Light on or off. It fades in and out (300ms) as an overlay, so toggling never moves layout. |
| `children` | `ReactNode` | required | The card or tile. |
| `tone` | `MeterTone` | `"accent"` | `accent` = a bot has it. Other tones only where the light says whose move it is. |
| `className` | `string` | | The wrapper must have the radius of what it wraps: card radius by default, `rounded-[var(--r-ctl)]` for a tile. |
| `label` | `string` | | Screen-reader text while active, when the content does not say it ("Accounting bot is working on this"). |
| `size` | `number` | `72` | Length of the light in px; about 20 for a small tile. |
| `duration` | `number` | `6` | Seconds per lap (minimum 1). |

Behaviour: several active borders start at different points of the lap (phase from `useId`) instead of moving in step.
The light is clipped to the wrapper (no page overflow); the children are not. Reduced motion: the light stands still
where its lap would have put it, a short static highlight on the border (several borders rest at different points).
The wrapper carries `data-working` while active.

```tsx
<WorkingBorder active={wf.status === "running"}>
  <Panel>…</Panel>
</WorkingBorder>

<WorkingBorder active={working} size={20} duration={3} className="rounded-[var(--r-ctl)]" label="Accounting bot is working">
  <span className="flex h-9 w-9 items-center justify-center rounded-[var(--r-ctl)] border border-line bg-surface font-mono text-xs">04</span>
</WorkingBorder>
```

### `ScanOverlay`

A slow scan line and a small label over a document or drop area while it is being read.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `active` | `boolean` | required | Fades in and out (250ms). |
| `label` | `string` | | A small raised chip bottom-left with a pulsing accent dot. Without it: the line only, and "Reading the document" for screen readers (with reduced motion the chip shows "Reading…"). |
| `className` | `string` | | |

Behaviour: absolutely fills its **positioned parent** (give the parent `relative`, a radius and usually
`overflow-hidden`); lets clicks through; `role="status"`. The line walks top to bottom and back every 2.8s. Reduced
motion: no line; the label chip is always shown, "Reading…" when no `label` is given, so the state stays visible. A
document page is white in both themes, so wrap the page in `<ThemeScope theme="paper">` and the overlay takes paper
tokens.

```tsx
<ThemeScope theme="paper" className="relative overflow-hidden rounded-[6px] border border-line-2 bg-white p-4">
  <InvoicePage />
  <ScanOverlay active={reading} label="Reading the invoice" />
</ThemeScope>
```

### `GlowCard`

A card whose hairline softly lights near the pointer and around a focused control inside it (React Bits
`SpotlightCard`). For the landing page and the single card on a view that needs a decision; one or two per view.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `children` | `ReactNode` | required | |
| `className` | `string` | | |
| `padded` | `boolean` | `true` | `p-4 sm:p-5`; `false` = `p-0`. |
| …rest | `HTMLAttributes<HTMLDivElement>` | | Spread on the card (`id`, `aria-*`, `style`, …). |

Behaviour: it draws its own surface, border and radius (`--r-card`), is `overflow-hidden` and `isolate`: menus and
tooltips inside must be portaled. Fixed tuning (intensity 0.06, border glow 0.55, 220px spotlight, 56px proximity,
no press flare). Reduced motion: no glow at all (a light that follows the pointer is motion); it rests as a plain card
with the same surface, hairline and radius.

```tsx
<GlowCard>
  <p className="text-sm font-semibold text-ink">Authorize a $9,480.00 payment</p>
  {/* … */}
</GlowCard>
```

---

## Known issues

1. **ScanOverlay's announcement is unreliable.** The `role="status"` region is mounted together with its text; many
   screen readers only announce changes inside a live region that already existed, so "announced once when it
   appears" (source comment) may not happen. Put the reading state in page text too.
2. **SegmentBar with `activeIndex < value`** draws that finished cell as in progress (lighter), which looks like a step
   went backwards. Nothing guards against it; pass `activeIndex={value}`.
3. **Figure `intro` silently no-ops** with `animate={false}`, with a custom format the odometer cannot reproduce, or
   under reduced motion; there is no warning.
4. **`Masthead` `texture` accepts only `"dots" | "grid"`** while `Texture` offers four kinds; minor API asymmetry.
5. **Inside the shared components, import the fx sub-files** (`@/components/fx/agent`, `@/components/fx/layout`) and
   the domain sub-files (`@/components/domain/actors`): the two barrels import each other's files (ActivityFeed draws
   `ToolCall` and `RefText`; BotFlow / FleetFlow / WorkingRow draw `BotAvatar`), so a barrel import there would be a
   cycle. Product pages import `@/components/fx` and `@/components/domain` as usual.
