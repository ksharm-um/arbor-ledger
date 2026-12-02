# Vendored components: the "registry" set

Twenty components that are listed on 21st.dev. The code was taken from each author's own open registry (Motion
Primitives, Prompt Kit, Kokonut UI, Aceternity UI, Kibo UI, Origin UI, shadcn/ui), all MIT. Every file starts with a
header that names the source and lists what was changed.

- Code: `frontend/src/components/vendor/registry/` (one file per component, import by file)
- Styles: `frontend/src/styles/vendor-registry.css` (keyframes and classes, all prefixed `reg-`)
- Bench: `/design/vendor/registry` (every component in both themes, with live state)

Rules that hold for all of them:

- Colours come from the tokens. Nothing takes a `dark:` class or a hex. To recolour, pass token utilities through
  `className` or set the CSS variable named below.
- They are Client Components (`"use client"`), except `bento-grid.tsx`, which has no hooks.
- Reduced motion is respected everywhere. The static state is described per component.
- `use-prefers-reduced-motion.ts` in the same folder is a local helper (not vendored). Use it instead of motion's
  `useReducedMotion()` if you branch markup on the setting: motion's hook causes a hydration mismatch.

Colour reminder: accent / ok = the machine is handling it, warn = waiting on the accountant, info = waiting on the
client, danger = blocked. Loaders and "working" states are accent for that reason.

---

## Agent status text

### TextShimmer
`import { TextShimmer } from "@/components/vendor/registry/text-shimmer"`

A highlight sweeps across a line of text. Use for one-line agent status: "Thinking…", "Reading invoice INV-20418…".

| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | a string (the spread is computed from its length) |
| `as` | `"p"` | any intrinsic tag, e.g. `"span"` |
| `duration` | `2` | seconds per sweep |
| `spread` | `2` | highlight width per character |
| `className` | | size and weight; colours via `[--base-color:var(--ink-3)]` and `[--base-gradient-color:var(--ink)]` (the defaults) |

```tsx
<TextShimmer className="text-sm font-medium" duration={1.6}>Reading invoice INV-20418…</TextShimmer>
<TextShimmer as="span" className="font-mono text-xs [--base-gradient-color:var(--accent-fg)]">extract_fields</TextShimmer>
```

Reduced motion: plain text in `ink-3`. Cost: one background-position animation per instance; fine in lists of a dozen.

### AITextLoading
`import { AITextLoading } from "@/components/vendor/registry/ai-text-loading"`

Cycles through phrases with a letter wave. Use for a running agent step that has several sub-stages.

| Prop | Default | Notes |
| --- | --- | --- |
| `texts` | five generic phrases | pass the real sub-steps |
| `interval` | `1500` | ms per phrase |
| `label` | `"Loading"` | what screen readers hear (the cycling words are hidden from them); always set it |
| `showElapsed` | `false` | appends a seconds counter that starts when it is turned on |
| `className` | | the default is `text-3xl font-bold` centred; for a step row pass `"justify-start text-sm font-medium"` |

```tsx
<AITextLoading
  className="justify-start text-sm font-medium"
  label="Document Intelligence is working on the invoice"
  showElapsed
  texts={["Reading the invoice…", "Matching the vendor…", "Checking the bank details…"]}
/>
```

Reduced motion: words cross-fade, letters hold still. The timer depends only on the number of phrases, so an inline
`texts` array is fine. Each letter is its own animated span: keep phrases short and use one per view.

### Loader
`import { Loader } from "@/components/vendor/registry/loader"` (also `DotsLoader`, `TypingLoader`, `WaveLoader`,
`BarsLoader`, `TerminalLoader`, `CircularLoader`, `TextShimmerLoader`, `TextDotsLoader`)

Small "AI is working" marks. Kept variants: `circular` `dots` `typing` `wave` `bars` `terminal` `text-shimmer`
`loading-dots`. Removed: `classic`, `pulse`, `pulse-dot`, `text-blink` (use the kit's `Spinner` /
`animate-pulse-dot`).

| Prop | Default | Notes |
| --- | --- | --- |
| `variant` | `"circular"` | see list |
| `size` | `"md"` | `sm` `md` `lg` |
| `text` | `"Thinking"` | only `text-shimmer` and `loading-dots` |
| `className` | | marks are `bg-accent`; override with `bg-warn` etc. For `circular` use `border-warn border-t-transparent` |

```tsx
<span className="flex items-center gap-2 text-sm text-ink-2"><Loader variant="typing" size="sm" /> Accounting bot is typing</span>
<Loader variant="text-shimmer" text="Reconciling 214 bank lines" />
```

Every variant has `role="status"` and an sr-only "Loading" (text variants are their own label). Reduced motion: the
loops stop, every variant rests fully visible. CSS only, no JavaScript per frame.

---

## Numbers

### AnimatedNumber
`import { AnimatedNumber } from "@/components/vendor/registry/animated-number"`

Springs from the old value to the new one. This is the one for **money**.

| Prop | Default | Notes |
| --- | --- | --- |
| `value` | required | |
| `format` | whole number, en-US grouping | added here; pass a currency formatter for money |
| `springOptions` | motion default | e.g. `{ bounce: 0, duration: 800 }` |
| `as` | `"span"` | |
| `className` | | `tabular-nums` is always on |

```tsx
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
<AnimatedNumber value={cash} format={usd} className="ui-figure block text-3xl" />
```

Define `format` outside the component or memoise it. The text is written straight to the DOM by motion (no React
render per frame). Reduced motion: jumps to the value. First render shows `value` with no count-up.

### SlidingNumber
`import { SlidingNumber } from "@/components/vendor/registry/sliding-number"`

Each digit rolls like an odometer. Use for **counts and percentages** (decisions waiting, automation rate, items left).

| Prop | Default | Notes |
| --- | --- | --- |
| `value` | required | |
| `padStart` | `false` | pads one digit to two (`3` -> `03`) |
| `decimalSeparator` | `"."` | |

```tsx
<div className="ui-figure flex items-baseline text-3xl"><SlidingNumber value={82} /><span className="text-ink-3">%</span></div>
```

Does not work for money: no thousands separator, and decimals come from `value.toString()` (`8450.50` prints
`8450.5`). No `className`: wrap it, it inherits font and colour. It renders ten glyphs per digit (aria-hidden; the
value is given once to screen readers), so keep it to headline figures, not table cells. Reduced motion: plain text.

---

## Selection and navigation

### AnimatedBackground (21st.dev: "Animated Tabs")
`import { AnimatedBackground } from "@/components/vendor/registry/animated-background"`

One pill that glides to the active child. Use for segmented controls, tab rows and hover highlight in lists.

| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | each child needs a unique `data-id`; it gets `data-checked="true" \| "false"` |
| `defaultValue` | | the active id; changing it moves the pill, so it can follow your state |
| `onValueChange` | | `(id \| null) => void`; `null` when hover leaves |
| `enableHover` | `false` | follow the pointer instead of clicks |
| `className` | | the pill. It has no look of its own |
| `transition` | motion default | `{ type: "spring", bounce: 0.15, duration: 0.35 }` reads well |

```tsx
<div className="inline-flex rounded-[var(--r-ctl)] border border-line bg-well p-1" role="tablist">
  <AnimatedBackground defaultValue={tab} onValueChange={(id) => id && setTab(id)}
    className="rounded-[calc(var(--r-ctl)-2px)] border border-line bg-raised shadow-card">
    {tabs.map((t) => (
      <button key={t.id} data-id={t.id} type="button" role="tab" aria-selected={tab === t.id}
        className="px-3 py-1.5 text-[13px] font-medium text-ink-3 data-[checked=true]:text-ink">{t.label}</button>
    ))}
  </AnimatedBackground>
</div>
```

Hover list: `enableHover` with `className="rounded-[var(--r-ctl)] bg-hover"`. It adds `relative inline-flex` to each
child and wraps the child's content in a `div`; give block rows `w-full`. It brings no roles or arrow-key handling:
add `role="tab"` / `aria-selected` yourself. Reduced motion: the pill changes place without gliding.

### ActionSearchBar
`import { ActionSearchBar, type CommandItem } from "@/components/vendor/registry/action-search-bar"`

A complete inline command palette: fuzzy matching with highlighted letters, grouped sections, nested pages, recents,
and a spinner in the row for async actions. The basis for the Command-K palette when you want behaviour out of the box.

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | `{ id, label, icon?, group?, keywords?, shortcut?, href?, children?, placeholder? }` |
| `onSelect` | | `(item, path) => unknown`. Return a Promise to show the row spinner; a rejection keeps it open |
| `defaultRecent` | `[]` | ids listed under "Recent" before typing |
| `shortcut` | `false` | `true` takes Cmd/Ctrl+K page-wide while it is on screen; otherwise only when focused or hovered |
| `defaultOpen`, `onOpenChange` | | |
| `label`, `placeholder` | | accessible name and input placeholder |
| `className` | | the 46px anchor; set the width here (`max-w-lg`) |

```tsx
<ActionSearchBar
  items={[
    { id: "pay-run", label: "Start a payment run", group: "Actions", icon: <Banknote className="size-4" />, shortcut: ["⌘", "P"] },
    { id: "assign", label: "Hand off to a bot…", group: "Actions", children: bots.map((b) => ({ id: b.id, label: b.name })) },
  ]}
  onSelect={(item) => (item.id === "pay-run" ? startRun() : undefined)}
/>
```

`href` only marks a row as a link (arrow icon); navigate in `onSelect`. The list drops down over the content below
(absolute, `z-30`), it is not a modal: for a centred Command-K dialog put it in the app's `Modal` with `defaultOpen`.
Keep `items` referentially stable (module constant or `useMemo`), sections are recomputed when it changes. Reduced
motion: no slide or spring. Exported helper: `fuzzyMatch(text, query)`.

### Command (cmdk)
`import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator, CommandShortcut } from "@/components/vendor/registry/command"`

shadcn's styled wrappers around the installed `cmdk`. Use when you want to compose the palette yourself (custom rows,
your own data loading). There is no `CommandDialog` (it needed Radix): render `<Command>` inside the app's `Modal`.

```tsx
<Command label="Command palette" className="h-auto border border-line-2 shadow-pop">
  <CommandInput placeholder="Jump to a bill, a vendor or a bot…" />
  <CommandList>
    <CommandEmpty>Nothing matches.</CommandEmpty>
    <CommandGroup heading="Go to">
      <CommandItem onSelect={() => router.push("/employee")}>
        <LayoutDashboard /> Command Center <CommandShortcut>G C</CommandShortcut>
      </CommandItem>
    </CommandGroup>
  </CommandList>
</Command>
```

Notes: the selected row is `bg-hover` + `text-ink`, never
`bg-accent` (accent is the solid signal colour here). `Command` is `h-full` by default; pass `h-auto` outside a
fixed-height dialog. `CommandList` is capped at 300px and scrolls. `keywords={[...]}` on an item widens matching;
cmdk's own filter is loose, pass `shouldFilter={false}` and filter yourself if you need strict results. Icons inside
items are sized to 16px and coloured `ink-3` unless they carry their own `size-*` / `text-*` class.

### Stepper
`import { Stepper, StepperItem, StepperTrigger, StepperIndicator, StepperTitle, StepperDescription, StepperSeparator } from "@/components/vendor/registry/stepper"`

Stepper primitives for workflow stages and the month-end close checklist.

| Part / prop | Notes |
| --- | --- |
| `Stepper value / defaultValue / onValueChange` | the active step number (1-based by convention); `orientation="vertical"` |
| `StepperItem step completed disabled loading` | `loading` shows a spinner only while this step is the active one |
| `StepperTrigger asChild` | a button that activates its step; `asChild` renders your element instead (no click handler) |
| `StepperIndicator asChild` | number, check when completed; `asChild` to render your own content |
| `StepperSeparator` | the connector; turns primary once its step is completed |

```tsx
<Stepper value={stage} onValueChange={setStage}>
  {["Intake", "Extract", "Code", "Approve", "Pay"].map((name, i, all) => (
    <StepperItem key={name} step={i + 1} loading={running} className="not-last:flex-1">
      <StepperTrigger className="rounded-[var(--r-ctl)]"><StepperIndicator /><StepperTitle>{name}</StepperTitle></StepperTrigger>
      {i < all.length - 1 ? <StepperSeparator className="mx-3" /> : null}
    </StepperItem>
  ))}
</Stepper>
```

Colours: active and completed are the primary pair (black on paper, lime on the console). To say whose move a stage
is, override the indicator: `className="data-[state=active]:bg-warn data-[state=active]:text-on-solid"` (waiting on the
accountant), `bg-info` (client), `bg-danger` (blocked). For a read-only display set `disabled` on items or use
`asChild`. The vertical layout with descriptions is on the bench (it needs the absolute separator classes shown there).

### Sidebar
`import { Sidebar, SidebarBody, SidebarLink, useSidebar } from "@/components/vendor/registry/sidebar"`

A 60px rail that widens to 300px on hover or keyboard focus; below `md` it becomes a top bar with a full-screen sheet.
A reference for the employee navigation rail, not a drop-in: the shell has its own navigation.

```tsx
const [open, setOpen] = useState(false);
<Sidebar open={open} setOpen={setOpen}>           {/* animate={false} pins it open */}
  <SidebarBody className="justify-between gap-8">
    <nav className="flex flex-col gap-0.5">
      <SidebarLink link={{ label: "Review queue", href: "/employee", icon: <Inbox className="size-5 shrink-0" /> }} />
    </nav>
  </SidebarBody>
</Sidebar>
```

What does not work / watch for: `SidebarLink` renders a plain `<a>` (full page load, no `next/link`, no active state,
no extra props). Widths are fixed in the component (60 / 300). The rail animates `width`, so the content beside it
reflows on every frame: keep heavy tables out of the sibling or overlay the rail instead. The mobile sheet has no
focus trap and no Escape handling. Hide your own logo text with `open` from `useSidebar()`. Reduced motion: both
states switch at once.

---

## Composer and uploads

### PromptInput
`import { PromptInput, PromptInputTextarea, PromptInputActions, PromptInputAction } from "@/components/vendor/registry/prompt-input"`

Chat composer with an auto-growing textarea. The alternative to React Bits' PromptBar for Ask Grok.

| Prop | Default | Notes |
| --- | --- | --- |
| `value`, `onValueChange` | internal state | control it to clear after sending |
| `onSubmit` | | Enter sends, Shift+Enter breaks the line |
| `maxHeight` | `240` | px or a CSS length; the textarea scrolls after that |
| `isLoading`, `disabled` | `false` | `disabled` also reaches action buttons that do not set it themselves |
| `PromptInputTextarea disableAutosize` | `false` | plus every `<textarea>` prop |
| `PromptInputAction tooltip side` | `side="top"` | wraps one button; shows a tooltip on hover and keyboard focus |

```tsx
<PromptInput value={q} onValueChange={setQ} onSubmit={ask}>
  <PromptInputTextarea placeholder="Ask about the books…" aria-label="Ask Grok" />
  <PromptInputActions className="justify-between pt-1">
    <PromptInputAction tooltip="Attach a bill or receipt">
      <button type="button" aria-label="Attach" className="ui-iconbtn ui-iconbtn-sm"><Paperclip className="size-4" /></button>
    </PromptInputAction>
    <PromptInputAction tooltip="Send" side="left">
      <button type="button" aria-label="Send" onClick={ask} disabled={!q.trim()} className="ui-iconbtn ui-iconbtn-sm bg-invert text-on-invert"><ArrowUp className="size-4" /></button>
    </PromptInputAction>
  </PromptInputActions>
</PromptInput>
```

The frame is `bg-field` with `border-line-2` and shows the focus ring itself. The tooltip is CSS only (Radix is not
installed): it is not collision-aware, so pick a `side` that has room (use `side="left"` at the right edge), and it has
no open delay. Icon buttons still need their own `aria-label`. `isLoading` is only passed through context; swap the
send icon yourself.

### FileUpload
`import { FileUpload } from "@/components/vendor/registry/file-upload"`

The showy drop area: a tile lifts on hover and becomes the file card. The visual basis for the upload dropzone.

| Prop | Default | Notes |
| --- | --- | --- |
| `onChange` | | `(files: File[]) => void`, called with the newly added file(s) |
| `title`, `description` | upstream wording | the two lines of copy |

```tsx
<div className="rounded-[var(--r-card)] border border-dashed border-line-2 bg-surface">
  <FileUpload title="Drop a bill or receipt" description="PDF, PNG or JPG." onChange={(files) => upload(files[0])} />
</div>
```

Limits (all upstream): one file per drop or pick (a drop of several files is ignored), no type or size checks, the
list of added files is internal state with no way to remove or reset an entry (remount with a `key` to clear). It has
no frame or background of its own: wrap it as above. If you need validation or several files, use Dropzone below and
borrow this one's look. Reduced motion: no lift, no glide. The backdrop is 451 small divs; one per screen.

### Dropzone
`import { Dropzone, DropzoneEmptyState, DropzoneContent } from "@/components/vendor/registry/dropzone"`

The practical one: a button-like dropzone with validation. Drop handling is native (react-dropzone is not installed)
and keeps react-dropzone's rules and messages.

| Prop | Default | Notes |
| --- | --- | --- |
| `accept` | any | `{ "application/pdf": [".pdf"], "image/*": [".png", ".jpg"] }` |
| `maxFiles` | `1` | more than this rejects the whole drop ("Too many files"); `0` = no limit |
| `maxSize`, `minSize` | | bytes |
| `onDrop` | | `(accepted, rejections, event)`; only called when nothing was rejected |
| `onError` | | `(error)` with the first rejection message; show it near the control |
| `src` | | the files to display; `undefined` shows the empty state |
| `disabled`, `className` | | |

```tsx
<Dropzone accept={{ "application/pdf": [".pdf"], "image/*": [".png", ".jpg", ".jpeg"] }} maxFiles={5}
  maxSize={10 * 1024 * 1024} src={files} onDrop={setFiles} onError={(e) => setError(e.message)}>
  <DropzoneEmptyState />
  <DropzoneContent />
</Dropzone>
```

Both inner parts take `children` to replace their default content. The frame turns accent while a file is dragged
over it. Not supported: the other react-dropzone options (`noClick`, `validator`, `getFilesFromEvent` …), dropped
folders, and partial acceptance (one bad file rejects the drop, as in Kibo's original). The default captions are
English strings inside the component.

---

## Long-form layout

### Timeline
`import { Timeline } from "@/components/vendor/registry/timeline"`

Vertical timeline whose accent line is drawn as you scroll. Two uses: the audit trail (`compact`) and "how a bill
moves" on the landing page (default: big sticky titles on the left, content on the right).

| Prop | Default | Notes |
| --- | --- | --- |
| `data` | required | `{ title: string; content: ReactNode }[]` |
| `compact` | `false` | small titles above the content, 24px rows; for panels and drawers |
| `scrollContainer` | window | **required inside the portals**, which scroll an inner element: pass that element's ref |
| `className` | | set `[--reg-timeline-bg:var(--surface)]` when it sits on a card (the dots are backed by this colour) |

```tsx
const scroller = useRef<HTMLDivElement>(null);
<div ref={scroller} className="relative h-[340px] overflow-y-auto rounded-[var(--r-card)] border border-line bg-surface px-4">
  <Timeline compact scrollContainer={scroller} className="[--reg-timeline-bg:var(--surface)]"
    data={events.map((e) => ({ title: e.title, content: <AuditLine {...e} /> }))} />
</div>
```

The scroll container needs a non-static position (`relative`). There is no heading inside the component any more:
put your own above it. The default layout is tall by design (160px above every entry at `md`, sticky 48px titles); it
only makes sense on a page that scrolls a long way. The progress line is brightest at its head and fades upward, so
the top of a long timeline looks grey once you are far down. Reduced motion: the line is fully drawn.

### BentoGrid
`import { BentoGrid, BentoGridItem } from "@/components/vendor/registry/bento-grid"`

Feature grid for the landing page. Works in Server Components.

```tsx
<BentoGrid className="max-w-none md:auto-rows-[15rem]">
  <BentoGridItem className="md:col-span-2" title="Seven bots, one ledger" description="Each bot has one job."
    icon={<Bot className="size-4 text-ink-3" />} header={<div className="min-h-0 flex-1 rounded-[var(--r-ctl)] border border-line bg-well" />} />
</BentoGrid>
```

`BentoGrid`: one column, three from `md`, rows 18rem, `max-w-7xl` centred (override all through `className`).
`BentoGridItem`: `title`, `description`, `header` (the visual, give it `min-h-0 flex-1`), `icon`, `className` (spans).
Cards are `bg-surface` with `border-line`, lifting to `shadow-pop` on hover. Items are not links and take no
`children`. Build headers from tokens (`bg-well`, `tx-ledger`, `bg-accent` bars), not images.

---

## Effects (landing page and hero moments)

All of these are decoration: `aria-hidden`, `pointer-events-none`, accent only. Use one per view.

### GlowingEffect
`import { GlowingEffect } from "@/components/vendor/registry/glowing-effect"`

A short arc of the border lights up and turns toward the cursor.

| Prop | Default | Notes |
| --- | --- | --- |
| `disabled` | **`true`** | upstream default: nothing happens until you pass `disabled={false}` |
| `glow` | `false` | also show the static hairline border |
| `spread` | `20` | arc length in degrees |
| `proximity` | `0` | px outside the card at which it wakes |
| `inactiveZone` | `0.7` | share of the centre where it stays dark; `0.01` = always on inside |
| `borderWidth` | `1` | px |
| `variant` | `"default"` | `"default"` = accent, `"white"` = monochrome ink |
| `blur`, `movementDuration` | `0`, `2` | |

```tsx
<div className="relative rounded-[var(--r-card)] border border-line p-1.5">
  <GlowingEffect disabled={false} glow spread={40} proximity={64} inactiveZone={0.01} borderWidth={2} />
  <div className="relative rounded-[calc(var(--r-card)-4px)] bg-surface p-4">…</div>
</div>
```

The parent must be `relative` with a border radius. Each instance listens to `pointermove` on `<body>` and `scroll`
on the window: fine for a handful of cards, not for table rows. Reduced motion: behaves as disabled.

### Spotlight (Aceternity)
`import { Spotlight } from "@/components/vendor/registry/spotlight"`

A blurred beam sweeps into a hero once (2s, after 0.75s) and stays.

```tsx
<div className="relative overflow-hidden bg-canvas">
  <Spotlight className="-top-32 left-0 md:-top-16 md:left-40" />   {/* fill="var(--ink)" for a neutral light */}
  …
</div>
```

Props: `className` (position it), `fill` (any CSS colour, default `var(--accent)`). The parent needs `relative` and
`overflow-hidden`. A large blurred SVG: one per page. Reduced motion: it is simply in place.

### CursorSpotlight (Motion Primitives "Spotlight")
`import { CursorSpotlight } from "@/components/vendor/registry/cursor-spotlight"`

A soft light follows the cursor inside its parent. For hero cards and stat tiles.

```tsx
<div className="rounded-[var(--r-card)] border border-line bg-surface p-5">
  <CursorSpotlight size={220} />                       {/* className="[--reg-spot:var(--ink)]" for neutral */}
  <p className="relative">…</p>
</div>
```

Props: `size` (px, default 200), `springOptions`, `className`. It sets `position: relative` and `overflow: hidden` on
its parent, and it is painted above static siblings: give the content `relative` (as above) to keep text on top.
Mouse only. Reduced motion: no trailing, it sits under the cursor.

### BackgroundBeams
`import { BackgroundBeams } from "@/components/vendor/registry/background-beams"`

Fifty curved lines with a light travelling along each.

```tsx
<section className="relative overflow-hidden bg-canvas">
  <BackgroundBeams />                                  {/* className="[--reg-beam:var(--ink)]" to recolour */}
  <div className="relative z-10">…</div>
</section>
```

Made for a full-width hero: the strokes are 0.5 units in a 696-unit viewBox, so in a box under ~900px wide they are
hair-thin (the bench oversizes it with `-inset-x-[40%] -inset-y-[70%] h-auto w-auto`). It runs fifty SVG gradient
animations for as long as it is mounted and does not pause off screen: use it once, above the fold, and unmount it
on routes that do not show it. Reduced motion: static lines.

### BackgroundPaths
`import { BackgroundPaths } from "@/components/vendor/registry/background-paths"`

A ribbon of lines on a 2D canvas that keeps flowing and parts around the cursor. The better-behaved backdrop of the
two: it pauses off screen and in hidden tabs.

| Prop | Default | Notes |
| --- | --- | --- |
| `children` | | content centred over the lines |
| `count` | `42` | number of lines |
| `spread`, `angle`, `speed` | `1`, `-8`, `1` | fan-out, tilt in degrees, flow speed (`0` holds still) |
| `interactive` | `true` | part around the cursor |
| `className` | | it is `min-h-[560px] bg-canvas` by default; for a band pass `"h-64 min-h-0"` |

```tsx
<BackgroundPaths className="h-64 min-h-0 rounded-[var(--r-card)] border border-line" count={36}>
  <h2 className="ui-title relative z-10 text-3xl">Inbox to ledger in 40 seconds.</h2>
</BackgroundPaths>
```

Line colour is `var(--reg-paths, var(--accent))`: set `[--reg-paths:var(--ink-3)]` to change it. A theme change
repaints within half a second with no JavaScript colour props. Reduced motion: one static frame, no cursor effect.

---

## What was left out or changed in ways you should know

- **No Radix.** `CommandDialog` is gone, the PromptInput tooltip is CSS only, the Stepper carries its own tiny Slot.
- **No react-dropzone.** FileUpload and Dropzone handle drops natively (see their limits above).
- **No react-use-measure.** SlidingNumber measures with a local ResizeObserver hook.
- **Props added** beyond upstream: `AnimatedNumber.format`; `Timeline.compact`, `.scrollContainer`, `.className`;
  `FileUpload.title`, `.description`.
- **Renamed:** Motion Primitives' `Spotlight` is `CursorSpotlight` (Aceternity's keeps the name `Spotlight`).
- **Demo content removed:** ActionSearchBar's sample commands (`items` is required), Timeline's built-in heading,
  BackgroundPaths' default text.
- `Background Paths` upstream is now a canvas ribbon (v2), not the older SVG-path version its 21st.dev page may still
  show.
