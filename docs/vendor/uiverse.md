# Vendor set: Uiverse

Twelve small parts adapted from [Uiverse](https://uiverse.io) (MIT, mirror `uiverse-io/galaxy`). Uiverse elements are
HTML + CSS snippets with global class names and hard-coded colours, so none was copied: each was re-implemented as a
React component on the Arbor Ledger tokens, keeping the idea and the motion of the original.

| | |
|---|---|
| Components | `frontend/src/components/vendor/uiverse/` (one file each, barrel `index.ts`) |
| Styles | `frontend/src/styles/vendor-uiverse.css` (already imported by `globals.css`; classes `uv-<component>-*` in `@layer components`) |
| Specimens | `/design/vendor/uiverse` (both themes, interactive) |
| Import | `import { ArrowButton, BarsLoader, ... } from "@/components/vendor/uiverse";` |

All of them are CSS-driven: no canvas, no JS animation loop, no network, no extra packages. Colours follow the nearest
`<ThemeScope>` automatically because every value is a `var(--token)`. Kit defaults sit in `@layer components`, so any
Tailwind utility passed through `className` wins.

Rules that apply to every component here:

- Colour means whose move it is. Do not pass a tone for decoration.
- Infinite animations only run under `prefers-reduced-motion: no-preference`; otherwise you get a still frame.
  One-shot transitions are cut to 0 by the global reduced-motion rule.
- Form controls are real inputs hidden with `sr-only`; the focus ring is drawn on the visual sibling.

---

## BarsLoader

`BarsLoader.tsx` · from aryamitra06 / silent-lion-21

**Use for** "a bot is working" in a tight space: bot rows in AI Workforce, a workflow step that is running, inline
before a status sentence. It is the small, ambient one.

| Prop | Values | Notes |
|---|---|---|
| `size` | `"sm"` 12px · `"md"` 16px (default) · `"lg"` 24px | height of the box; the swell never overflows it |
| `label` | string, default `"Working"` | screen-reader only. Say who is doing what |
| `tone` | `"accent"` (default) · `"ink"` · `"current"` | accent = the machine is on it. `current` follows the text colour |
| `bars` | `3` (default) · `4` · `5` | |

```tsx
<BarsLoader label="Accounting is matching bank lines" />
<p className="text-xs text-ink-3"><BarsLoader size="sm" tone="current" label="Posting" /> Posting 6 journal entries</p>
```

Notes: renders `role="status"`, so do not mount dozens at once in one view with distinct labels (each is a live
region). Animates `transform` and `background-color` on 3 to 5 tiny spans; negligible cost. Other colours: set
`--uv-bars-color` through `className="[--uv-bars-color:var(--warn)]"`.

## ScanLoader

`ScanLoader.tsx` · from G4b413l / hot-crab-48

**Use for** "a bot is reading / building something": Document Intelligence extracting an invoice, Cash Operations
building a payment run, the evidence panel while a file is parsed. A scan edge sweeps, holds, blinks, retreats.

| Prop | Values | Notes |
|---|---|---|
| `size` | `"sm"` · `"md"` (default) · `"lg"` | strip 48 / 80 / 144 px wide |
| `label` | string, default `"Working"` | screen-reader only |
| `text` | string | visible mono text the scan passes over (a file name, an id). Hidden from screen readers: repeat it in `label` |
| `tone` | `"accent"` (default) · `"ink"` | |
| `block` | boolean | strip fills the parent width (use above a skeleton or under a card header) |

```tsx
<ScanLoader label="Cash Operations is building the payment run" />
<ScanLoader text="INV-2041.pdf · p 2/3" label="Document Intelligence is reading INV-2041" />
<ScanLoader block size="sm" />
```

Notes: transform-only sweep (compositor). `text` does not wrap; it truncates with an ellipsis when the parent is
narrower. Reduced motion parks the edge at about 60%.

## MasterSwitch

`MasterSwitch.tsx` · from elijahgummer / light-jellyfish-4

**Use for** the one serious toggle on a screen: "Emergency pause: stop all bots" in AI Workforce, "Freeze payment
runs". Off is neutral, on is danger (red lamp, tinted track). Not a settings switch: use the kit `Switch` for those.

| Prop | Values | Notes |
|---|---|---|
| `checked` / `onChange` | `boolean` / `(checked: boolean) => void` | controlled only |
| `label` | node | visible name, also the accessible name |
| `description` | node | one line saying what flipping it does; wired with `aria-describedby` |
| `disabled` | boolean | |
| `onText` / `offText` | string, default `"On"` / `"Off"` | mono legend on the uncovered half of the track. One short word each (about 8 characters) |
| `name`, `id`, `className` | | `className` goes on the row |

```tsx
<MasterSwitch
  checked={paused}
  onChange={setPaused}
  label="Emergency pause"
  description="Stop all seven bots. Nothing new starts until you resume."
  onText="Paused"
  offText="Running"
/>
```

Notes: the row is a flex row (copy left, switch right) that fills its parent; put it in a card with padding. A single
click flips it: if the action needs a confirmation, open the confirm dialog in `onChange` and only then set `checked`.
Track size: `className="[--uv-master-w:8rem] [--uv-master-h:2.25rem]"` (default 9.5rem x 2.5rem). The whole row is the click
target (it is one `<label>`), so do not nest links or buttons in `label` / `description`.

## DrawCheck

`DrawCheck.tsx` · from UmangLadha / big-sheep-9

**Use for** checklists where ticking is the point: month-end close steps, onboarding documents, "remember this as a
vendor rule". The tick draws itself, the box pops and ripples once.

| Prop | Values | Notes |
|---|---|---|
| `checked` / `onChange` | `boolean` / `(checked: boolean) => void` | controlled; or `defaultChecked` for uncontrolled |
| `label` | node | |
| `description` | node | second line in ink-3 |
| `disabled` | boolean | |
| `strike` | boolean | draws a line through the label when ticked (follows wrapped lines). Checklists only, never consent boxes |
| `name`, `value`, `required`, `id`, `className` | | native form participation |

```tsx
<DrawCheck strike checked={done} onChange={setDone} label="Reconcile Chase ····4471 to the ledger" />
<DrawCheck defaultChecked name="remember" label="Remember this as a vendor rule" description="Always code Packline to 5030." />
```

Notes: the pop and ripple only play after the user toggles the box, so a list of pre-ticked rows is quiet on load.
Checked colour is the accent; change with `className="[--uv-check-color:var(--info)]"`. No
indeterminate state. Not for table row selection (no label): it needs a visible or `sr-only` label node.

## ArrowButton

`ArrowButton.tsx` · from satyamchaudharydev / modern-sheep-10

**Use for** the primary call to action that moves the user forward: "Start month-end close", "Authorize $13,610.50",
"Enter as Maya", landing-page CTAs, "Review 3 bills" at the foot of a card. A chevron grows a shaft and slides on
hover and on keyboard focus.

| Prop | Values | Notes |
|---|---|---|
| `variant` | `"primary"` (default) · `"secondary"` · `"plain"` | primary = `--btn-bg` (ink on paper, lime on the console). plain = accent text link |
| `size` | `"sm"` 30px · `"md"` 36px (default) · `"lg"` 46px | same heights as the kit `Button` |
| `block` | boolean | full width |
| `href` | string | renders a link: `next/link` for routes, `<a>` for absolute URLs, `#hash` and `download` |
| native props | `onClick`, `disabled`, `type`, `aria-*`, `ref`, ... | `type` defaults to `"button"`; pass `type="submit"` in forms. `disabled` also works on links (inert, `aria-disabled`) |

```tsx
<ArrowButton onClick={startClose}>Start month-end close</ArrowButton>
<ArrowButton variant="plain" href="/employee/audit">View the audit trail</ArrowButton>
```

Notes: one per view as the primary action; the arrow already says "forward", so do not add an icon. There is no
loading state: swap to the kit `Button loading` while a request is in flight, or disable it.

## FrameButton

`FrameButton.tsx` · from garerim / odd-dragonfly-16

**Use for** secondary actions that deserve more presence than a ghost button: "Export ledger", "Add a note", "Open
bill" on a notice, the secondary CTA beside an ArrowButton. Two corner marks draw out into a full frame on hover and
on keyboard focus.

| Prop | Values | Notes |
|---|---|---|
| `tone` | `"ink"` (default) · `"accent"` · `"danger"` | colours the frame and the label. `danger` for reject / blocked actions only |
| `size` | `"sm"` · `"md"` (default) · `"lg"` | |
| `block` | boolean | |
| `href` + native props | as ArrowButton | |

```tsx
<FrameButton onClick={exportLedger}><Download aria-hidden="true" /> Export ledger</FrameButton>
<FrameButton tone="danger" size="sm" href={`/employee/bills/${id}`}>Open bill</FrameButton>
```

Notes: a lucide icon placed as a direct child is sized automatically. The frame is one SVG `<rect>` with a normalised
dash, so it follows the control radius of the theme; the corner marks are centred to within 2 to 3 px on very wide
buttons (over about 400 px), so avoid `block` on full-width rows if that matters. Needs CSS geometry properties on
SVG (`rx`, `width` in CSS): all current evergreen browsers.

## FloatInput

`FloatInput.tsx` · from AbanoubMagdy1 / afraid-yak-99

**Use for** short, calm forms where the field reads like a line on a ledger page: client onboarding, the bill detail
side panel, sign-in, a note before rejecting. The label lifts letter by letter on focus or when there is a value; a
focus line grows from the centre.

| Prop | Values | Notes |
|---|---|---|
| `label` | **string** | animated per letter, so it cannot be a node. Keep it short (it does not wrap) |
| `error` | node | message under the field; sets `aria-invalid` and the danger colours |
| `hint` | node | helper line; hidden while `error` is shown |
| `mono` | boolean | mono tabular figures: amounts, account numbers, ids |
| native input props | `value`, `defaultValue`, `onChange`, `type`, `placeholder`, `disabled`, `required`, `inputMode`, `ref`, ... | forwarded to the `<input>`. `className` goes on the wrapper (width / grid placement) |

```tsx
<FloatInput label="Vendor name" value={vendor} onChange={(e) => setVendor(e.target.value)} />
<FloatInput label="Amount" mono inputMode="decimal" defaultValue="4,024.00" hint="USD · due Dec 09" />
<FloatInput label="Remit-to account" mono error="Does not match the vendor file (ends 9026)." />
```

Notes: `placeholder` only shows while the field is focused (the label occupies the line otherwise). Works controlled
and uncontrolled. Autofilled values lift the label through `:-webkit-autofill` (not exercised in a real autofill run). Does not work with `type="date" | "time" | "file" | "checkbox"` (native
chrome collides with the resting label): use the kit `Input` + `Field` there. It is an underline field with no box, so
it wants a surface behind it (a card), not a busy pattern. Dense tables and filter bars should keep the kit `Input`.

## HintTooltip

`HintTooltip.tsx` · from Cksunandh / afraid-snail-51

**Use for** one-sentence explanations: what a guardrail class means, what an icon button does, the payment reference
behind a "Paid" badge, how a KPI is computed. Shows on hover and on keyboard focus, closes on Escape.

| Prop | Values | Notes |
|---|---|---|
| `content` | node | the bubble; a sentence, max width 15rem |
| `children` | element or text | a focusable element gets `aria-describedby`; plain text gets a focusable dotted-underline wrapper |
| `side` | `"top"` (default) · `"bottom"` | |
| `align` | `"center"` (default) · `"start"` · `"end"` | use `start` / `end` for triggers near the edge of the page or of a scroll container |
| `focusable` | boolean | set it when the child is an element that cannot take focus (a badge, an icon), so keyboard users can reach the hint |

```tsx
<HintTooltip content="Automation rate counts workflows that finished with no human touch." align="start">
  <IconButton label="About automation rate" icon={<Info />} />
</HintTooltip>
<p>Routed as <HintTooltip content="Class B waits for an employee." side="bottom">Class B</HintTooltip></p>
```

Does not work / watch for:

- It is CSS-positioned inside its wrapper, not portaled. An ancestor with `overflow: hidden | auto` clips it (table
  wrappers, drawers, cards with `overflow-hidden`). Pick `side` / `align` so the bubble stays inside, or use the kit
  overlay for those spots. It does not flip or collision-detect.
- Hover does not exist on touch screens: never put information there that is not available elsewhere.
- Not for interactive content (no links or buttons in `content`).
- The bubble palette comes from `useTheme()` (ink bubble on paper, raised panel on the console).

## SegmentedChoice

`SegmentedChoice.tsx` · from Pradeepsaranbishnoi / heavy-dragonfly-92

**Use for** choosing one of 2 to 5 short options that change the view in place: queue filter (Needs review / Waiting
on client / Done), payment method, comparison period, paper / console preview. A glider slides under the choice.

| Prop | Values | Notes |
|---|---|---|
| `options` | `{ value, label, count?, disabled? }[]` | `count` renders a small mono figure |
| `value` / `onChange` | `T \| null` / `(value: T) => void` | generic over the option union; `null` shows no glider |
| `name` | string | radio group name; generated when omitted (set it inside a `<form>`) |
| `label` | string | accessible name of the group; required |
| `showLabel` | boolean | render the label above as a `ui-label` instead of hiding it |
| `size` | `"md"` (default) · `"sm"` | |
| `block` | boolean | fill the parent width |

```tsx
<SegmentedChoice<Queue>
  label="Queue"
  value={queue}
  onChange={setQueue}
  options={[
    { value: "review", label: "Needs review", count: 3 },
    { value: "client", label: "Waiting on client", count: 1 },
    { value: "done", label: "Done" },
  ]}
/>
```

Notes: real radios, so arrow keys move the selection and it submits with a form. All segments are the width of the
widest one (the glider needs equal columns), so keep labels similar in length and do not use it for more than about
five options or on a 320 px column with long labels (labels do not wrap). For navigation between pages use the kit
`Tabs`, not this.

## PatternBackdrop

`PatternBackdrop.tsx` · from Yaya12085 / kind-snake-27 (ledger), milegelu / perfect-fox-0 (graph), kennyotsu /
short-warthog-33 (dots)

**Use for** quiet texture behind empty states, hero panels, the sign-in card, chart wells and the landing page.
Ledger lines suit the paper theme (statements, close packets); graph paper suits charts and the console; dots suit
canvases and empty states. All are drawn in `--tx`, so they stay low-contrast in both themes.

| Prop | Values | Notes |
|---|---|---|
| `variant` | `"ledger"` · `"graph"` · `"dots"` | |
| `size` | CSS length | pitch: row height (ledger, default 1.75rem), cell (graph, 0.75rem), spacing (dots, 1rem) |
| `margin` | boolean or CSS length | ledger only: the double vertical rule of a ledger page, default 3rem from the left |
| `strong` | boolean | draw in `--line` instead of `--tx`; for small areas |
| `fade` | `"none"` · `"top"` · `"bottom"` · `"left"` · `"right"` · `"radial"` | mask that dissolves the pattern |

```tsx
<div className="relative overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
  <PatternBackdrop variant="ledger" margin fade="bottom" />
  <div className="relative p-6">...</div>
</div>
```

The component is an absolutely positioned, `aria-hidden`, `pointer-events: none` layer: the parent needs `relative`,
and content above it needs `relative` too. The classes also work alone on any element: `uv-pattern-ledger`,
`uv-pattern-ledger-margin`, `uv-pattern-graph`, `uv-pattern-dots`, with `--uv-pattern-size`, `--uv-pattern-margin`
and `uv-pattern-strong`. To align text with ledger rows set `size` to the text line-height. Pure CSS gradients, no
cost worth noting. `globals.css` already has the simpler `tx-ledger` / `tx-grid` / `tx-dots` utilities; use these when
you need the margin rule, the major / minor graph lines, a custom pitch or a fade.

## NoticeCard

`NoticeCard.tsx` · from seyed-mohsen-mousavi / wicked-chipmunk-81

**Use for** a single event the reader should notice, with its reference: activity feed items, "payment sent"
confirmations, items in the client to-do list, toast bodies. Icon chip, title, body, and a receipt stub (perforated
rule, mono meta line, action).

| Prop | Values | Notes |
|---|---|---|
| `title` | node | |
| `body` | node | or pass `children` |
| `meta` | node | mono line on the stub: ids, time, amount |
| `tone` | `"neutral"` (default) · `"ok"` · `"warn"` · `"info"` · `"danger"` | ok = the machine handled it, warn = waiting on the firm, info = waiting on the client, danger = blocked |
| `icon` | lucide element | replaces the tone default (bell, check, person, hourglass, octagon) |
| `action` | node | right side of the stub: a small `ArrowButton` / `FrameButton` |
| `onDismiss` / `dismissLabel` | `() => void` / string | renders the close button |
| native props | `role`, `aria-live`, `className`, ... | on the `<article>` |

```tsx
<NoticeCard
  tone="warn"
  title="Capitalise or expense?"
  body="Espresso grinder, $2,480.00. Policy POL-B1 capitalises from $2,500."
  meta="WF-2016 · waiting 2h"
  action={<ArrowButton size="sm" variant="secondary">Decide</ArrowButton>}
/>
```

Notes: it has no live-region role by default; pass `role="status"` (or `"alert"` for danger) when it appears on its
own. `meta` is one line and truncates. In a grid the stub stays on the bottom edge when the card is stretched. It does
not animate in or out and does not time out: wrap it in the kit toast / a motion list for that. For a callout inside
page copy use the kit `Callout`; NoticeCard is for discrete events.

## PaperStack

`PaperStack.tsx` · from Spacious74 / black-dragon-31

**Use for** saying "there is more than one document here" without a counter: a payment run of several bills, an
evidence bundle, the month-end close packet, a batch of receipts. Narrower sheets sit behind the top card. Best on the
paper theme; on the console it reads as stacked panels and stays subtle.

| Prop | Values | Notes |
|---|---|---|
| `sheets` | `2` (default) · `1` · `0` | sheets behind the card |
| `edge` | `"bottom"` (default) · `"top"` | where they peek out |
| `interactive` | boolean | loosens the pile on hover / focus-within; for cards that contain a link |
| `cardClassName` | classes | padding and layout of the top card (it has none by default) |
| `className` + native div props | | on the outer wrapper |

```tsx
<PaperStack interactive cardClassName="p-4">
  <p className="ui-label">Payment run · Fri Dec 04</p>
  <p className="ui-figure mt-2 text-3xl">$13,610.50</p>
  <ArrowButton variant="plain" href="/employee/payments/run-12">Review 3 bills</ArrowButton>
</PaperStack>
```

Notes: the wrapper reserves 6 px per sheet below (or above) the card, so in a grid it is that much taller than a plain
card next to it; use `items-start`. The sheets are tinted between `--surface` and `--canvas`, so the stack must sit on
the canvas (on a `bg-surface` parent the sheets nearly vanish). Do not nest stacks or put one inside a `ui-card`.

---

## Not in this set

- No spinner, skeleton or progress bar (the kit has them).
- The lock toggle, the neumorphic card and the gradient / glow buttons from the shortlist were left out: they do not
  fit the token system.
