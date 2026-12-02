# React Bits controls (vendored)

Thirteen controls from React Bits (https://reactbits.dev, repo `DavidHDev/react-bits`), vendored into
`frontend/src/components/vendor/reactbits/`. Licence: MIT + Commons Clause. Use them inside the app; do not
republish them as a library. Every file starts with a header listing what was changed for Arbor Ledger.

- Live reference, both themes: `/design/vendor/rb-controls` (`frontend/src/app/design/vendor/rb-controls/page.tsx`)
- Each file has a default export and a named export of the same name. All are Client Components.
- Colours default to the semantic tokens, so every control re-colours inside `<ThemeScope>`. Colour props take any
  CSS colour string; pass `var(--token)` values, never hex.
- Radii default to `var(--r-ctl)` / `var(--r-card)`; a numeric `radius` prop overrides.
- Selection and motion are neutral on purpose. Use status colours only where the control says whose move it is.
- All respect `prefers-reduced-motion` (they jump to the end state) and show a `var(--focus)` ring on keyboard focus.

| Component | Use it for |
| --- | --- |
| SpringCheck | Checklist rows: month-end close, onboarding steps |
| SquishSwitch | Switches: policy enabled, bot paused |
| RubberSegment | Segmented control: period, Board / List, portal chooser |
| ScrubField | Draggable number chip: policy thresholds |
| WarmTooltip | Tooltips everywhere: guardrail classes, truncated values |
| GlideSelect | Select chip: client picker, period picker |
| BranchedMenu | Collapsible tree: workflow steps and their tool calls, grouped navigation |
| BellToggle | Notification toggle |
| JellyRadio | Radio chips: Approve / Correct / Return / Reject |
| Counter | Odometer for money and counts that change while on screen |
| CountUp | KPI figure that counts up once, on first view |
| Stepper | Multi-step flow: Connect / onboarding |
| AnimatedList | To-do list, decisions queue, search results |

---

## SpringCheck

`import { SpringCheck } from "@/components/vendor/reactbits/SpringCheck"`

A `role="checkbox"` button: the box fills, the tick draws, the label fades and strikes through.

| Prop | Default | Notes |
| --- | --- | --- |
| `label` | none | ReactNode. Omit for a bare box and pass `ariaLabel`. |
| `checked` / `defaultChecked` / `onChange(checked)` | uncontrolled, `false` | |
| `fillColor` / `checkColor` / `color` | `var(--accent)` / `var(--on-accent)` / `var(--ink)` | Use `var(--ok)` for "done by the machine"; keep the default otherwise. |
| `boxSize` / `boxRadius` / `fontSize` | `18` / `5` / `14` | Row height is `max(36, boxSize + 16)`. |
| `strike` | `"left"` | `"left" \| "center" \| "right" \| "none"` |
| `doneOpacity` | `0.42` | Label opacity when checked. |
| `disabled` | `false` | |

```tsx
<SpringCheck label="Post the payroll accrual" checked={done} onChange={setDone} />
```

Notes: animates only on pointer clicks; keyboard toggles are instant. Writes styles directly to the DOM (no React
re-render per frame), so hundreds of rows are fine.

## SquishSwitch

`import { SquishSwitch } from "@/components/vendor/reactbits/SquishSwitch"`

A `role="switch"` with a thumb that stretches while it moves. Click, drag, Space / Enter.

| Prop | Default | Notes |
| --- | --- | --- |
| `checked` / `defaultChecked` / `onChange(checked)` | uncontrolled, `false` | |
| `label` | `""` | Renders a `<label>` to the right. Without it pass `ariaLabel`. |
| `trackOnColor` | `var(--accent)` | On = accent. Do not use warn / danger for "on". |
| `trackColor` / `thumbColor` / `thumbOnColor` | `var(--line-2)` / `var(--switch-knob)` / `var(--switch-knob-on)` | Same variables as the kit Switch. |
| `width` / `height` / `radius` | `40` / `22` / `11` | |
| `stretch` | `36` | 0 to 100. `0` gives a plain sliding thumb. |
| `disabled` | `false` | Sets `aria-disabled`; the switch stays focusable. |

```tsx
<SquishSwitch checked={paused} onChange={setPaused} ariaLabel="Pause the Cash Operations bot" />
```

Notes: three motion springs per instance; fine for settings pages, not for a switch in every table row.

## RubberSegment

`import { RubberSegment } from "@/components/vendor/reactbits/RubberSegment"`

A `role="radiogroup"`. Click a segment, drag the thumb, or use arrow keys / Home / End.

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | `string[]` or `{ value, label, icon? }[]` |
| `value` / `defaultValue` / `onChange(value, index)` | first item | |
| `size` | `"md"` | `"sm"` 28px, `"md"` 36px, `"lg"` 44px |
| `equalSlots` | `true` | `false` sizes each segment to its label. |
| `trackColor` / `thumbColor` / `textColor` / `activeTextColor` | `var(--well)` / `var(--raised)` / `var(--ink)` / `var(--ink)` | Leave neutral. |
| `radius` / `inset` | `var(--r-ctl)` / `3` | |
| `stretch` / `squash` / `speed` | `100` / `3` / `1` | Lower `stretch` for a calmer travel. |
| `draggable` / `disabled` | `true` / `false` | |
| `aria-label` | `"Segmented control"` | Always set it. |

```tsx
<RubberSegment aria-label="Period" items={["This month", "Last month", "Quarter"]} value={period} onChange={setPeriod} />
```

Notes: measures its segments with a ResizeObserver, so it must be visible when mounted (inside a hidden tab it
measures zero and re-measures when shown). The thumb is a clip-path layer; it cannot take a border, only the built-in
soft shadow.

## ScrubField

`import { ScrubField } from "@/components/vendor/reactbits/ScrubField"`

A number chip. Drag anywhere on it to scrub (Shift = x10, Alt = x0.1, Esc cancels), click to type, Arrow / Page /
Home / End keys while focused. The input is a `role="spinbutton"`.

| Prop | Default | Notes |
| --- | --- | --- |
| `label` / `suffix` | `""` / `""` | Without a label pass `ariaLabel`. |
| `value` / `defaultValue` | uncontrolled, `0` | |
| `onChange(value)` | | Fires on every step while dragging. |
| `onCommit(value)` | | Fires once on release, Enter, blur or key step. Save here. |
| `min` / `max` / `step` | `0` / `100` / `1` | Decimals shown follow `step` (`0.01` shows two). |
| `sensitivity` | `2` | Pixels per step. Raise it (3 to 5) for coarse steps. |
| `size` | `"md"` | `sm` 28px, `md` 34px, `lg` 44px. Preset widths 104 / 128 / 160. |
| `className` | | Set the width here: `className="w-64"`. |
| `accent` / `chipColor` | `var(--accent)` / `var(--well)` | |
| `showFill` / `showDelta` / `showDirty` | `true` / `true` / `false` | `showDirty` outlines the chip when the value differs from `defaultValue`. |

```tsx
<ScrubField label="Auto-approve limit" suffix="USD" value={limit} onChange={setLimit} onCommit={save}
  min={0} max={25000} step={50} sensitivity={3} className="w-64" />
<ScrubField label="Confidence" value={conf} onChange={setConf} min={0.5} max={1} step={0.01} size="sm" className="w-36" />
```

Does not do: no thousands separator and no prefix. `5000 USD` is what it shows; typing `5,000` or `$5,000` is
accepted and parsed. Show the formatted amount next to the chip if the page needs `$5,000.00`.

## WarmTooltip

`import { WarmTooltip, WarmTooltipGroup } from "@/components/vendor/reactbits/WarmTooltip"`

A tooltip that opens after a short delay, then opens instantly on neighbours while the group is "warm" and glides
between them. Hover, keyboard focus (instant) and long-press on touch. Escape closes.

| Prop (`WarmTooltip`) | Default | Notes |
| --- | --- | --- |
| `content` | required | ReactNode. Single line by default. |
| `children` | required | One element. It is wrapped in an inline `<span>` and gets `aria-describedby`. |
| `shortcut` | none | Rendered as a mono `<kbd>`. |
| `side` | `"top"` | `"top" \| "bottom" \| "left" \| "right"`. No automatic flip. |
| `size` | `"md"` | `sm` 11.5px, `md` 12.5px, `lg` 13.5px |
| `surfaceColor` / `inkColor` | `var(--ink)` / `var(--canvas)` | Inverted on purpose; reads on both themes. |
| `delay` | group's (`400`) | ms before a cold open. |
| `showFuse` | `false` | Thin bar that fills while the delay runs. |
| `disabled` | `false` | |

`WarmTooltipGroup` props: `delay` (400), `warmWindow` (300 ms the group stays warm after closing), `travel` (320).

```tsx
<WarmTooltipGroup>
  <WarmTooltip content="Waits for someone at the firm."><Badge tone="amber" dot>B · Employee review</Badge></WarmTooltip>
  <WarmTooltip content="Sync bank feed" shortcut="R"><IconButton label="Sync bank feed" icon={<RefreshCw />} /></WarmTooltip>
</WarmTooltipGroup>
```

Multi-line explanation: give the content a width and let it wrap.

```tsx
<WarmTooltip side="right" content={<span className="block w-56 whitespace-normal">POL-B1 capitalises purchases from $2,500 ...</span>}>
```

Notes:
- Wrap each toolbar / row / card in one `WarmTooltipGroup`. A `WarmTooltip` with no group creates its own (works, but
  no warm hand-off). One group renders one portal, so a group around a long table is cheap.
- The tip is portaled to `<body>` and carries the trigger's theme, so tokens resolve correctly from either portal.
- The trigger must be focusable for keyboard users (a button, link, or `tabIndex={0}` on truncated text).
- Tooltips never hold required information or controls; they are hover-only on desktop and long-press on touch.

## GlideSelect

`import { GlideSelect } from "@/components/vendor/reactbits/GlideSelect"`

A select chip (`role="combobox"` + listbox). Click or Enter / Space / arrows to open, arrows + Enter, typeahead by
first letter, Escape. Press-drag-release also picks.

| Prop | Default | Notes |
| --- | --- | --- |
| `options` | required | `string[]` or `{ value, label, tag? }[]`. `tag` is a right-aligned mono note (client id, "locked"). |
| `value` / `defaultValue` / `onChange(value, option)` | none | Shows `placeholder` until a value matches. |
| `placeholder` | `"Select…"` | |
| `size` | `"md"` | `sm` 28px, `md` 32px, `lg` 44px |
| `menuWidth` | `176` | px; never narrower than the chip. |
| `placement` / `align` | `"bottom"` / `"left"` | Flips to the other side if it would leave the viewport. |
| `accentColor` | `var(--accent-fg)` | The tick. |
| `surfaceColor` / `textColor` | `var(--raised)` / `var(--ink)` | |
| `ariaLabel` | `"Select"` | Always set it. |
| `disabled` | `false` | |

```tsx
<GlideSelect ariaLabel="Client" value={client} onChange={setClient} menuWidth={248}
  options={[{ value: "harbor", label: "Harbor Coffee Roasters", tag: "C-014" }, ...]} />
```

Does not do: the menu is not portaled (it is `position: absolute; z-index: 20` under the chip), so an ancestor with
`overflow: hidden / auto` clips it. It has no search box and no scrolling: keep it to about 12 options; use the kit
`Select` or a `cmdk` palette for long lists. No multi-select.

## BranchedMenu

`import { BranchedMenu, type BranchedMenuItem } from "@/components/vendor/reactbits/BranchedMenu"`

A collapsible tree with drawn branch lines; the active row's branch draws in the accent.

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | `{ label, value?, children?: { value, label, icon? }[] }[]`. An item without `children` is a selectable leaf. `label` is a string. |
| `defaultOpen` | `0` | Index or indexes of open sections; `-1` for none. |
| `defaultActive` | first child of the first open section | A child `value`. |
| `onSelect(value, item)` / `onToggle(index, open)` | | |
| `color` / `accentColor` / `lineColor` | `var(--ink)` / `var(--accent-fg)` / `var(--line-2)` | For a blocked step pass `accentColor="var(--danger-fg)"`. |
| `fontSize` / `rowHeight` / `indent` / `width` | `14` / `36` / `40` / `240` | `rowHeight={32}` for dense panels. `width` is a max width. |
| `className` | | `className="font-mono"` for tool-call names. |

```tsx
<BranchedMenu defaultOpen={[0, 1]} defaultActive="check_policy" onSelect={openToolCall} rowHeight={32} className="font-mono"
  items={[{ label: "1 · Read the bill", children: [{ value: "extract_document", label: "extract_document", icon: <FileSearch size={15} /> }] }, ...]} />
```

Does not do: the active row is uncontrolled (`defaultActive` only; remount with a `key` to reset it), two levels only,
labels do not wrap. Sections are plain buttons (Tab to move), not a roving-tabindex tree.

## BellToggle

`import { BellToggle } from "@/components/vendor/reactbits/BellToggle"`

A pressed-state button whose label swaps and whose bell rings on a pointer press.

| Prop | Default | Notes |
| --- | --- | --- |
| `offLabel` / `onLabel` | `"Notify me"` / `"You'll be notified"` | |
| `pressed` / `defaultPressed` / `onChange(pressed)` | uncontrolled, `false` | |
| `count` / `badge` | `0` / `true` | Badge shows only while pressed and `count > 0`; the bell wobbles when `count` rises. |
| `badgeColor` / `badgeTextColor` | `var(--ink)` / `var(--canvas)` | Neutral. Use `var(--warn)` + `var(--on-solid)` when the count is "waiting on the firm", `var(--info)` for "waiting on the client". |
| `color` / `background` | `var(--ink)` / 7% ink tint | Off state. |
| `onColor` / `onBackground` | `var(--accent-fg)` / `var(--accent-soft)` | On state. |
| `size` | `"md"` | `sm` 30px, `md` 36px, `lg` 44px |
| `radius` | `var(--r-ctl)` | `radius={999}` for a pill. |
| `label` | `offLabel` | The accessible name (stays constant; `aria-pressed` carries the state). |
| `icon`, `waves`, `clapper` | Bell, `true`, `false` | |

```tsx
<BellToggle pressed={watching} onChange={setWatching} offLabel="Notify me when the close is ready" onLabel="You'll hear when it's ready" count={waiting} />
```

Notes: the element reserves the width of the longer label and clips to the current one, so leave room for both.

## JellyRadio

`import { JellyRadio } from "@/components/vendor/reactbits/JellyRadio"`

Radio chips (`role="radiogroup"`). The selected chip swells and nudges its neighbours. Arrow keys / Home / End.

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | `string[]` or `{ value, label, icon?, disabled? }[]` |
| `value` / `defaultValue` / `onChange(value, index)` | first item | |
| `activeColor` / `activeTextColor` | `var(--btn-bg)` / `var(--btn-fg)` | For a destructive choice swap per value, e.g. `activeColor={v === "reject" ? "var(--danger)" : undefined}` with `activeTextColor="var(--on-solid)"`. |
| `chipColor` / `textColor` | 7% ink tint / `var(--ink)` | |
| `size` | `"md"` | `sm` 28px, `md` 36px, `lg` 44px |
| `swell` / `barge` / `shrink` | `0.08` / `3` / `0.02` | Calmed down from upstream (0.2 / 6 / 0.05). |
| `radius` / `gap` | `var(--r-ctl)` / `6` | |
| `ariaLabel` | `"Options"` | Always set it. |

```tsx
<JellyRadio ariaLabel="Decision" value={decision} onChange={setDecision}
  items={[{ value: "approve", label: "Approve" }, { value: "correct", label: "Correct" }, { value: "return", label: "Return" }, { value: "reject", label: "Reject" }]} />
```

Notes: the group pads itself so the swell never clips; the first chip therefore sits a few pixels in from the
group's left edge. Does not wrap: keep it to about five short options.

## Counter

`import { Counter } from "@/components/vendor/reactbits/Counter"`

An odometer. Each digit rolls to its new value whenever `value` changes; digits and separators enter and leave as
the number grows or shrinks. Tabular digits. A visually hidden copy carries the formatted value for screen readers.

| Prop | Default | Notes |
| --- | --- | --- |
| `value` | `0` | |
| `format` | none | `Intl.NumberFormatOptions`. Currency: `{ style: "currency", currency: "USD" }`. Percent, compact, units all work. |
| `locale` | `"en-US"` | |
| `decimals` / `minDigits` | none / `1` | `minDigits={2}` shows `03`. |
| `prefix` / `suffix` | none | ReactNode, not animated. |
| `className` | | Size, weight and colour: `className="ui-figure text-5xl"`, `font-mono`, `text-warn-fg`. |
| `fontSize` / `fontWeight` / `textColor` | inherit | Only needed for inline values; prefer `className`. |
| `direction` | `"auto"` | Up when the number grows, down when it shrinks. |
| `duration` / `bounce` / `stagger` | `0.7` / `0.2` / `0.04` | `bounce={0}` for a strict ledger feel. |
| `intro` | `true` | One full spin the first time it scrolls into view. `false` for table cells. |
| `motionBlur` | `true` | An SVG blur filter per digit. `false` in dense tables. |
| `padding` | `0` | Extra px of line height so tall digits are not cut by the fade. Use `6` at display sizes. |
| `tabular` | `true` | |

```tsx
<Counter value={cash} format={{ style: "currency", currency: "USD" }} className="ui-figure text-5xl" padding={6} />
<Counter value={waiting} minDigits={2} className="ui-figure text-5xl text-warn-fg" padding={6} />
```

Notes: a requestAnimationFrame loop runs only while digits move. Each digit is ten stacked numerals, so a counter is
roughly 12 DOM nodes per digit: use it for the two or three figures on a page that actually change, not for every
cell of a table.

## CountUp

`import { CountUp } from "@/components/vendor/reactbits/CountUp"`

Counts from `from` to `to` once, when it first scrolls into view. For KPI figures that do not change afterwards. For
values that update live use `Counter`.

| Prop | Default | Notes |
| --- | --- | --- |
| `to` | required | |
| `from` | `0` | |
| `duration` / `delay` | `2` / `0` | Seconds. 1.2 to 1.8 reads best for dashboards. |
| `separator` | `""` | `","` for thousands. |
| `prefix` / `suffix` | `""` | Strings: `"$"`, `"%"`. |
| `decimals` | from `from` / `to` | |
| `format` | `"standard"` | `"compact"` gives `25.4K`. |
| `mode` | `"count"` | `"roll"` rolls each digit like an odometer. |
| `easing` | `"easeOut"` | `"easeOut" \| "linear" \| "expo" \| "spring"` |
| `trigger` | `"view"` | `"load"` starts immediately. |
| `startWhen` | `true` | Hold it at `from` until data has loaded: `startWhen={!loading}`. |
| `className` | | `tabular-nums` is always applied. |

```tsx
<CountUp to={1284} separator="," duration={1.6} className="ui-figure text-3xl" />
<CountUp to={82} suffix="%" duration={1.4} className="ui-figure text-3xl" />
```

Notes: changing `to` after it has run animates from the current value to the new one. To replay from zero, remount
with a new `key`. In `count` mode it writes text directly (no re-renders).

## Stepper

`import { Stepper, Step } from "@/components/vendor/reactbits/Stepper"`

A framed multi-step flow: a step track with a gliding tile, animated content, Back / Continue footer.

| Prop (`Stepper`) | Default | Notes |
| --- | --- | --- |
| `children` | | `<Step title description? icon?>` elements. |
| `step` / `initialStep` / `onStepChange(step)` | uncontrolled, `1` | 1-based. `step = count + 1` is the completed state. |
| `onFinalStepCompleted()` | | Fires when the last step's button is pressed. |
| `completedContent` | none | Shown after the last step; the footer folds away. |
| `indicator` | `"numbers"` | `"numbers" \| "dots" \| "bars"` |
| `orientation` | `"horizontal"` | `"vertical"` puts the steps in a left rail (and shows `description`); folds back to a row under 520px. |
| `linear` | `false` | `true` only lets the user jump back to steps already reached. |
| `transition` | `"slide"` | `"slide" \| "fade" \| "none"` |
| `frame` | `true` | `false` drops the card so it can sit inside a kit `Card` or a drawer. |
| `width` | `440` | Number or CSS length; `"100%"` to fill. |
| `theme` | from `<ThemeScope>` | `"dark" \| "light"`; only set it to force one. |
| `accentColor` | `var(--btn-bg)` | Fill of completed badges, bars and the Continue button. Accepts `var(--accent)`. |
| `backButtonText` / `nextButtonText` / `completeButtonText` | `Back` / `Continue` / `Complete` | |
| `nextButtonProps` / `backButtonProps` | `{}` | e.g. `nextButtonProps={{ disabled: !bankConnected }}`. Call `event.preventDefault()` in `onClick` to block the move. |
| `showFooter` | `true` | `false` when the step content has its own actions. |

```tsx
<Stepper onFinalStepCompleted={finish} completeButtonText="Finish setup" completedContent={<Done />}>
  <Step title="Connect bank" icon={<Landmark size={12} />}>...</Step>
  <Step title="First bill" icon={<Upload size={12} />}>...</Step>
  <Step title="Controller" icon={<UserRound size={12} />}>...</Step>
</Stepper>
```

Notes: step titles drop out automatically when the track is too narrow for them (badges stay). Only the current step
is mounted, so keep form state above the Stepper. Step icons should be 12px (the badge is 22px).

## AnimatedList

`import { AnimatedList, type AnimatedListEntry } from "@/components/vendor/reactbits/AnimatedList"`

A scrollable `role="listbox"` whose rows spring in as they enter the viewport and whose selection ring glides
between rows. Hover moves the selection; when the list has focus: Up / Down / Home / End move it and Enter / Space
activates.

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | `string[]` or `{ id?, icon?, title, description?, meta? }[]`. Give entries an `id` when the list can reorder. `meta` is mono (amounts, times). |
| `onItemSelect(item, index)` | | Click, Enter or Space. |
| `renderItem(item, index, isSelected)` | none | Replace the row content; the tile and ring stay. |
| `initialSelectedIndex` | `-1` | |
| `selectOnHover` / `enableArrowNavigation` / `loop` | `true` / `true` / `false` | |
| `animation` | `"pop"` | `"pop" \| "slide" \| "fade" \| "none"`. `"fade"` is the quietest. |
| `animateOnce` | `false` | `true` stops rows re-animating when scrolled back into view. |
| `maxHeight` / `width` | `440` / `420` | Number or CSS length. |
| `frame` | `true` | `false` inside a kit `Card` or a popover. |
| `showGradients` / `displayScrollbar` | `true` / `true` | The gradients are a mask, so they work on any background. |
| `accentColor` | `var(--accent)` | The selection ring. |
| `theme` | from `<ThemeScope>` | |
| `gap` / `radius` | `6` / `var(--r-ctl) - 1px` | |
| `ariaLabel` | none | Always set it. |

```tsx
<AnimatedList ariaLabel="Decisions queue" items={queue} maxHeight={320} initialSelectedIndex={0}
  onItemSelect={(item) => typeof item !== "string" && open(String(item.id))} />
```

Notes:
- Selection is uncontrolled (there is no `selectedIndex` prop); read it through `onItemSelect`.
- No virtualisation: every row is in the DOM. Fine to a few hundred rows; page or filter beyond that.
- It adds one `keydown` listener on `window` per instance, which only acts while the list is focused or hovered with
  nothing else focused. Do not put two lists side by side under one pointer target.
- The upstream `image` field was removed (it loaded a caller-supplied URL). Put an avatar element in `icon`.

---

## Things to know across the set

- **Strict Mode.** RubberSegment, BellToggle and JellyRadio derive a style from measured sizes. Upstream, React's
  development double-run of effects left that style stale until the first interaction (the whole segmented track
  looked selected). The vendored copies carry a small `nudge` value that fixes this; keep it if you re-sync from
  upstream.
- **Server rendering.** All thirteen render on the server without touching `window`. Measured parts (segment thumb,
  bell clip, chip swell, stepper tile, list ring) settle in a layout effect before first paint.
- **`className`.** Merged with `cn` from `@/lib/utils` on every root except `Counter`, so utilities you pass win
  over the defaults.
- **Not included.** No stylesheet was added to `styles/vendor-reactbits.css`; GlideSelect injects its one keyframe
  (`gs-swap`) itself.
