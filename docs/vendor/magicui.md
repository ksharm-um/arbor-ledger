# Vendored components: Magic UI

Thirty-nine components from [magicui.design](https://magicui.design) (repo `magicuidesign/magicui`, MIT), recoloured to
the tokens. Every file starts with a header that names the source and lists what was changed.

- Code: `frontend/src/components/vendor/magicui/<slug>.tsx` (one file per component, same exports as upstream; import by file)
- Styles: `frontend/src/styles/vendor-magicui.css` (the `animate-*` utilities; every keyframe is named `magicui-*`)
- Bench: `/design/vendor/magicui` (every component in both themes, with live state). Copy from it.
- Local helper, not vendored: `_shared.ts` in the same folder (`usePrefersReducedMotion()`, `resolveCssColor()`).

Rules that hold for all of them:

- **Colour comes from the tokens.** A colour prop takes any CSS colour and `var(--token)` strings
  (`"var(--warn)"`). Where the prop is left out, the default is a token and follows the theme. The three canvas
  components (FlickeringGrid, GlyphMatrix, Confetti) read the theme with `useTokenColors()` and re-colour when it changes.
- **Colour still means whose move it is.** accent = the machine has it, warn = waiting on the accountant, info =
  waiting on the client, danger = blocked. Pass a status colour only where the component marks a status
  (ShineBorder, the ring gauge, a Highlighter underline). Textures and text motion stay ink or accent.
- **Reduced motion is respected everywhere**; the still state is listed per component. If you branch your own markup
  on the setting, use `usePrefersReducedMotion()` from `_shared.ts`, not motion's `useReducedMotion()` (that one
  causes a hydration mismatch).
- All pages are Client Components, so every file works as is. Files without `"use client"` are hook-free.
- Decorative layers are `aria-hidden` and `pointer-events-none`. Most are `absolute inset-0`: the parent needs
  `relative` and usually `overflow-hidden`.
- **Scrolling.** The portals scroll an inner container, not the window. ScrollProgress, TextReveal and
  ScrollVelocityContainer take a `container` ref for that. Without it they follow the window.

---

## Diagrams and status

### AnimatedBeam
`import { AnimatedBeam } from "@/components/vendor/magicui/animated-beam"`

Light travelling along a line between two nodes. This is the bot-handoff diagram: client → Document Intelligence →
Accounting → Controller → employee → Cash Operations → client. One `<AnimatedBeam>` per handoff.

| Prop | Default | Notes |
| --- | --- | --- |
| `containerRef`, `fromRef`, `toRef` | required | the container must be `relative`; render the beams inside it, after the nodes |
| `curvature` | `0` | px the line bows upward (negative: downward). Alternate ±20 along a chain |
| `duration` / `delay` | `5` / `0` | seconds. Stagger `delay` by ~0.5s per handoff so the light reads as a relay |
| `reverse` | `false` | send the light from `toRef` back to `fromRef` |
| `vertical` | auto | sweep axis. Left out, it follows the path (y when the nodes are further apart vertically) |
| `pathColor` | `var(--line-2)` | the resting line |
| `gradientStartColor` / `gradientStopColor` | `var(--accent)` | keep both accent |
| `pathWidth` / `pathOpacity` | `2` / `1` | |
| `startXOffset` … `endYOffset` | `0` | move an end point off the node centre |

```tsx
const box = useRef<HTMLDivElement>(null), a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
<div ref={box} className="relative flex items-center justify-between">
  <div ref={a} className="z-10 size-12 rounded-[var(--r-ctl)] border border-line-2 bg-raised" />
  <div ref={b} className="z-10 size-12 rounded-[var(--r-ctl)] border border-line-2 bg-raised" />
  <AnimatedBeam containerRef={box} fromRef={a} toRef={b} curvature={20} />
</div>
```

- Nodes need `z-10` (or any stacking above the svg) so the line ends disappear under them.
- It re-measures when the container, a node or the window resizes and after fonts load. It survives scrolling.
  In a horizontal scroller put the `relative` container *inside* the scroller and let it be as wide as the content
  (`min-w-[…]`), as the bench does.
- It does not re-measure when a node moves without anything resizing (for example a CSS transform animation on the node).
- Still state: a static accent line. Cost: one small motion animation per beam; a dozen is fine.

### BorderBeam
`import { BorderBeam } from "@/components/vendor/magicui/border-beam"`

A light running around a card's border: the thing a bot is working on right now. Drop it inside a `relative` card
that has a radius; it inherits the radius.

| Prop | Default | Notes |
| --- | --- | --- |
| `size` | `50` | length of the light in px |
| `duration` / `delay` | `6` / `0` | seconds per lap |
| `colorFrom` / `colorTo` | `var(--accent)` | keep accent: a beam means "the machine has it" |
| `borderWidth` | `1` | |
| `reverse`, `initialOffset` | | direction, start position 0–100 |

```tsx
<div className="relative rounded-[var(--r-card)] border border-line bg-surface p-4">
  <BorderBeam size={70} duration={7} />
  …
</div>
```

Still state: a static accent border at 60%. One beam per screen region; several at once dilute the signal.

### ShineBorder
`import { ShineBorder } from "@/components/vendor/magicui/shine-border"`

A quiet glint drifting around a border: an item waiting on a person. Pass that person's colour.

| Prop | Default | Notes |
| --- | --- | --- |
| `shineColor` | `var(--warn)` | `var(--warn)` employee, `var(--info)` client, `var(--danger)` blocked. An array blends |
| `duration` | `14` | seconds |
| `borderWidth` | `1` | |

```tsx
<div className="relative rounded-[var(--r-card)] border border-line bg-surface p-4">
  <ShineBorder shineColor="var(--info)" />
  …
</div>
```

Still state: a flat border in the same colour. It is subtle by design; pair it with a label.

### AnimatedCircularProgressBar
`import { AnimatedCircularProgressBar } from "@/components/vendor/magicui/animated-circular-progress-bar"`

Ring gauge: close progress (steps done of 9), extraction confidence.

| Prop | Default | Notes |
| --- | --- | --- |
| `value` / `min` / `max` | `0` / `0` / `100` | the centre shows the rounded percentage |
| `gaugePrimaryColor` | `var(--accent)` | `var(--warn)` when the value needs a person |
| `gaugeSecondaryColor` | `var(--line-2)` | the unfilled track |
| `className` | `size-40 text-2xl font-semibold` | set size and type, e.g. `size-24 font-mono text-lg` |
| `aria-label` | | name it: it is a `role="progressbar"` |

```tsx
<AnimatedCircularProgressBar aria-label="October close" value={6} max={9} className="size-24 font-mono text-lg" />
```

The centre always prints a bare percentage (no `%`, no "6/9"). To show something else hide it with
`className="[&>span]:hidden"` and overlay your own label.

### NumberTicker
`import { NumberTicker } from "@/components/vendor/magicui/number-ticker"`

A number that ticks up to its value when it scrolls into view (KPIs).

| Prop | Default | Notes |
| --- | --- | --- |
| `value` | required | number |
| `decimalPlaces` | `0` | `2` for money |
| `startValue` / `direction` | `0` / `"up"` | `"down"` counts from `value` to `startValue` |
| `delay` | `0` | seconds |
| `className` | `text-ink tabular-nums` | add `ui-figure` or `font-mono` |

```tsx
<p className="ui-figure text-4xl">$<NumberTicker value={74783.03} decimalPlaces={2} className="ui-figure" /></p>
```

Format is `en-US` grouping only: put `$` and `%` outside. The spring has a long tail: a five-figure value is close
within a second but takes several seconds to land on its last cents. Still state: the final value, written once.

### AnimatedList
`import { AnimatedList } from "@/components/vendor/magicui/animated-list"`

Children pop in one at a time, newest on top: the live handoff feed.

| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | each child needs a `key` |
| `delay` | `1000` | ms between items |
| `className` | `flex flex-col items-center gap-4` | e.g. `gap-2` |

```tsx
<div className="h-80 overflow-hidden">
  <AnimatedList delay={1100} className="gap-2">{items.map((i) => <FeedRow key={i.id} {...i} />)}</AnimatedList>
</div>
```

It reveals a fixed list once; it is not a virtualised log. Give the wrapper a fixed height and `overflow-hidden`,
or the page grows with every item. Still state: all items at once.

### Ripple
`import { Ripple } from "@/components/vendor/magicui/ripple"`

Concentric rings breathing behind a node, for "listening for webhooks".

| Prop | Default | Notes |
| --- | --- | --- |
| `className` | `text-ink` | rings are drawn in `currentColor`: use `text-accent` |
| `mainCircleSize` | `210` | px, innermost ring; each next ring is 70px larger |
| `numCircles` | `8` | |
| `mainCircleOpacity` | `0.24` | |

```tsx
<div className="relative flex h-56 items-center justify-center overflow-hidden">
  <Ripple className="text-accent" mainCircleSize={96} numCircles={6} />
  <div className="z-10">…node…</div>
</div>
```

The period is the CSS variable `--ripple-duration` (2s). It fades to the bottom through a mask. Still state: rings at rest.

### OrbitingCircles
`import { OrbitingCircles } from "@/components/vendor/magicui/orbiting-circles"`

Children travel a ring around the centre of the parent: the seven bots around the person who signs off.

| Prop | Default | Notes |
| --- | --- | --- |
| `radius` | `160` | px |
| `iconSize` | `30` | px box each child is centred in |
| `duration` / `speed` | `20` / `1` | seconds per lap = duration / speed. 40+ reads calm |
| `reverse` | | counter-clockwise |
| `path` | `true` | draws the ring in `line-2` |

```tsx
<div className="relative flex h-80 items-center justify-center overflow-hidden">
  <div className="z-10">Maya</div>
  <OrbitingCircles radius={118} iconSize={44} duration={42}>{bots.map((b) => <BotChip key={b.id} {...b} />)}</OrbitingCircles>
</div>
```

The parent must be a flex box that centres its children (`flex items-center justify-center`), or the orbit is off
centre. The parent needs a height of at least `2 * radius + iconSize`. Still state: items spread evenly, not moving.

### AvatarCircles
`import { AvatarCircles } from "@/components/vendor/magicui/avatar-circles"`

Overlapping avatars: which people are on a client.

| Prop | Default | Notes |
| --- | --- | --- |
| `avatarUrls` | required | `{ name?, imageUrl?, profileUrl? }[]`. No `imageUrl`: initials from `name`. No `profileUrl`: not a link |
| `numPeople` | | renders a `+N` chip |
| `className` | `-space-x-4` | overlap, e.g. `-space-x-3` |

```tsx
<AvatarCircles numPeople={2} avatarUrls={[{ name: "Maya Chen" }, { name: "Daniel Okafor" }]} />
```

The ring around each avatar is `border-surface`: it assumes the stack sits on a surface card. On the canvas add
`[&_img]:border-canvas [&_span]:border-canvas`. Avatars are a fixed 40px.

---

## Strips and feeds

### Marquee
`import { Marquee } from "@/components/vendor/magicui/marquee"`

A scrolling strip. Landing: the kinds of work handled. Console: a status ticker.

| Prop | Default | Notes |
| --- | --- | --- |
| `reverse`, `vertical`, `pauseOnHover` | `false` | `pauseOnHover` also pauses on keyboard focus inside |
| `repeat` | `4` | copies of the children. Raise it if a short strip leaves a gap on wide screens |
| `className` | `[--duration:40s] [--gap:1rem] p-2` | speed and spacing are these two CSS variables |

```tsx
<Marquee pauseOnHover className="mask-fade-x [--duration:36s] [--gap:2.5rem]">
  {work.map((w) => <span key={w} className="text-2xl font-medium">{w}</span>)}
</Marquee>
```

Use the app's `mask-fade-x` for soft ends. Copies 2..n are `aria-hidden`. Still state: the strip stands at its start.

### ScrollVelocityContainer, ScrollVelocityRow
`import { ScrollVelocityContainer, ScrollVelocityRow } from "@/components/vendor/magicui/scroll-based-velocity"`

Text rows that drift by themselves and speed up (and can flip direction) with scroll velocity. Landing only.

| Prop | Default | Notes |
| --- | --- | --- |
| `container` (Container, or a stand-alone Row) | window | ref of the scrolling element |
| `baseVelocity` (Row) | `5` | percent of one copy's width per second |
| `direction` (Row) | `1` | `-1` for the opposite way |
| `scrollReactivity` (Row) | `true` | `false`: constant drift |

```tsx
<ScrollVelocityContainer className="font-mono text-xl uppercase text-ink-3">
  <ScrollVelocityRow baseVelocity={3}>{items}</ScrollVelocityRow>
  <ScrollVelocityRow baseVelocity={3} direction={-1}>{items}</ScrollVelocityRow>
</ScrollVelocityContainer>
```

Children are cloned to fill the width, so give items their own margin (`mx-5`); copies after the first are
`aria-hidden`. It runs a frame loop while on screen (paused off screen and in background tabs). Still state: it does not move.

### Terminal, AnimatedSpan, TypingAnimation (terminal)
`import { Terminal, AnimatedSpan, TypingAnimation } from "@/components/vendor/magicui/terminal"`

A window whose lines play in order. Landing: webhook → brief → tool calls → wait for the human.

| Prop | Default | Notes |
| --- | --- | --- |
| `sequence` (Terminal) | `true` | each child starts when the previous one finishes |
| `startOnView` (Terminal) | `true` | starts when 30% of the terminal is visible |
| `className` (Terminal) | `max-h-100 max-w-lg` | override both for a grid cell: `h-80 max-h-none max-w-none` |
| `duration` (TypingAnimation) | `60` | ms per character |
| `delay` (AnimatedSpan) | `0` | ms; only used when `sequence` is off |

```tsx
<Terminal className="h-80 max-h-none max-w-none">
  <TypingAnimation className="text-xs">POST /webhooks/bills 202 Accepted</TypingAnimation>
  <AnimatedSpan className="text-xs text-accent-fg">ok accounting.categorize account=1500</AnimatedSpan>
  <TypingAnimation className="text-xs text-warn-fg">hold waiting on Maya · class B review</TypingAnimation>
</Terminal>
```

- This file exports its own `TypingAnimation` (children must be one string). It is not the one in
  `typing-animation.tsx`; alias one of them if a page needs both.
- Lines do not wrap: long lines scroll sideways inside the window. Keep them under ~45 characters at `text-xs`
  in a half-width column.
- The window dots are neutral on purpose. Colour lines by whose move it is (`text-accent-fg`, `text-warn-fg`).
- It plays once; remount it (change its `key`) to replay. Still state: every line shown, fully typed.

---

## Text motion

Use at most one of these per view. None of them sets a colour unless noted: put token text classes on them.

| Component | Import (`@/components/vendor/magicui/…`) | For | Still state |
| --- | --- | --- | --- |
| `TextAnimate` | `text-animate` | headline entrance, by word / character / line | plain text |
| `WordRotate` | `word-rotate` | one changing word in a headline | words swap in place |
| `TypingAnimation` | `typing-animation` | "working" label that types and retypes | first text, complete, no cursor |
| `AnimatedShinyText` | `animated-shiny-text` | "working" label with a passing glint | plain text |
| `HyperText` | `hyper-text` | mono label that scrambles in, and again on hover | plain text |
| `KineticText` | `kinetic-text` | display line whose letters swell under the pointer | instant hover change |
| `DiaTextReveal` | `dia-text-reveal` | headline wiped in by an accent band | text shown |
| `TextReveal` | `text-reveal` | paragraph that fills in word by word while scrolling | n/a (scroll driven) |

### TextAnimate
| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | one string |
| `animation` | `"fadeIn"` | `blurInUp` and `slideUp` suit headlines; also `blurIn`, `blurInDown`, `slideDown/Left/Right`, `scaleUp/Down` |
| `by` | `"word"` | `"character"`, `"line"` (splits on `\n`), `"text"` |
| `as` | `"p"` | `h1`–`h6`, `span`, `div`, `li`, `section`, `article` |
| `once` | `false` | set it: otherwise the text replays every time it re-enters the viewport |
| `delay` / `duration` | `0` / `0.3` | seconds; `duration` is spread across the segments |

```tsx
<TextAnimate as="h1" animation="blurInUp" by="word" once className="ui-title text-4xl">Books that close themselves.</TextAnimate>
```
Segments are inline blocks: when a line wraps, the space that starts the new line shows as a small indent.
Size the text so a headline does not wrap, or use `by="line"` with explicit `\n`.

### WordRotate
| Prop | Default | Notes |
| --- | --- | --- |
| `words` | required | keep them similar in length; the line reflows with each word |
| `duration` | `2500` | ms per word |
| `as` | `"h1"` | use `"span"` inside an existing heading so the page keeps one `<h1>` |
| `className` | | applied to the word. The wrapper is a block with `overflow-hidden py-2` |

```tsx
<h1 className="ui-title flex items-baseline gap-2 whitespace-nowrap text-4xl">
  Arbor handles <WordRotate as="span" className="block text-accent-fg" words={["bill pay", "receivables", "the close"]} />
</h1>
```

### TypingAnimation
| Prop | Default | Notes |
| --- | --- | --- |
| `children` or `words` | | one string, or several typed and deleted in turn |
| `loop` | `false` | with `words`: start over after the last one |
| `duration` / `typeSpeed` / `deleteSpeed` | `100` | ms per character |
| `pauseDelay` / `delay` | `1000` / `0` | ms |
| `showCursor`, `blinkCursor`, `cursorStyle` | `true`, `true`, `"line"` | `"block"`, `"underscore"` |
| `as` | `"span"` | |

```tsx
<TypingAnimation className="font-mono text-[13px] leading-6 tracking-normal text-ink-2" loop duration={45}
  words={["Reading INV-20418.pdf", "Matching to PO-7731", "Posting to 1500 Equipment"]} />
```
**The upstream default line height is `leading-20` (5rem). Always pass a `leading-*` class.**
The full phrase is exposed to screen readers once; the typed letters are `aria-hidden`.

### AnimatedShinyText
`shimmerWidth` (`100`, px). Rests at `text-ink-2/70` with an ink glint every 8s. Default classes include
`mx-auto max-w-md`: pass `mx-0` when it sits in a row.
```tsx
<AnimatedShinyText className="mx-0 text-sm">Controller is verifying the October close</AnimatedShinyText>
```

### HyperText
| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | one string; **rendered in upper case, in the mono face** |
| `duration` / `delay` | `800` / `0` | ms |
| `animateOnHover` | `true` | |
| `startOnView` | `false` | wait until scrolled into view |
| `as` | `"div"` | |
| `className` | `overflow-hidden py-2 text-4xl font-bold` | override all three for a label: `py-0 text-lg font-medium` |

```tsx
<HyperText as="p" className="py-0 text-lg font-medium">Month-end close</HyperText>
```
Re-renders every frame for `duration` ms: fine for a label, not for a paragraph.

### KineticText
`text` (required), `as` (`"h1"`; `h2`–`h6`, `p`, `span`). Starts at weight 300 and swells to 900 under the pointer.
Pure CSS, pointer only (no keyboard or touch equivalent): decoration for one landing line, never for content.
```tsx
<KineticText as="p" text="Every number has a paper trail" className="text-4xl tracking-tight" />
```

### DiaTextReveal
| Prop | Default | Notes |
| --- | --- | --- |
| `text` | required | a string, or several to rotate with `repeat` |
| `colors` | accent-fg → accent → leaf | the moving band. Keep it in the accent family |
| `textColor` | `var(--ink)` | the revealed text; pass a token variable if the heading is not ink |
| `duration` / `delay` | `1.5` / `0` | seconds |
| `repeat`, `repeatDelay`, `fixedWidth` | `false`, `0.5`, `false` | for rotating strings |
| `startOnView` / `once` | `true` / `true` | |

```tsx
<h2 className="ui-title text-4xl"><DiaTextReveal text="Closed in 3 days, not 12." /></h2>
```
It paints the text with `background-clip: text`, so the element's own `color` / `text-*` class has no effect: use `textColor`.

### TextReveal
| Prop | Default | Notes |
| --- | --- | --- |
| `children` | required | one string |
| `container` | window | ref of the scrolling element |
| `className` | `h-[200vh]` | the scroll distance the reveal takes; the text is pinned for half of it |

```tsx
const scroller = useRef<HTMLDivElement>(null);
<div ref={scroller} className="relative h-96 overflow-y-auto">
  <TextReveal container={scroller} className="h-[768px]">Every bill read, coded, checked and paid.</TextReveal>
</div>
```
Type size and padding are fixed upstream (bold, `text-2xl` up to `xl:text-5xl`, `max-w-4xl`). Only the outer height
is adjustable. Keep the sentence short (under ~12 words) so it fits the pinned area.

---

## Entrances

### BlurFade
`import { BlurFade } from "@/components/vendor/magicui/blur-fade"`

Blur-and-fade entrance for page sections; stagger with `delay`.

| Prop | Default | Notes |
| --- | --- | --- |
| `delay` | `0` | seconds; `0.08 * index` for a row of cards |
| `duration` | `0.4` | seconds |
| `inView` | `false` | wait until scrolled into view (once) |
| `direction` / `offset` | `"down"` / `6` | `"up"`, `"left"`, `"right"`; px travelled |
| `blur` | `"6px"` | |

```tsx
{cards.map((c, i) => <BlurFade key={c.id} delay={0.08 * i} inView><StatCard {...c} /></BlurFade>)}
```

It wraps its children in a `div` (pass `className` for layout). `filter: blur` on large areas is costly: wrap
cards, not whole pages. Still state: content shown at once.

---

## Textures

Lay one in a `relative overflow-hidden` box and fade it with the app's mask utilities (`mask-radial`,
`mask-fade-b`, `mask-fade-x`). For a plain static dot or grid ground the app's own `tx-dots` / `tx-grid` utilities
are cheaper; reach for these when you need highlighted cells, motion or a mask.

| Component | Import (`@/components/vendor/magicui/…`) | Colour | Motion | Cost |
| --- | --- | --- | --- | --- |
| `DotPattern` | `dot-pattern` | `text-*` class (default `text-ink-4`) | `glow`: dots pulse | one svg circle per dot |
| `GridPattern` | `grid-pattern` | `stroke-*` lines, `fill-*` squares (default `stroke-line-2 fill-ink/6`) | none | trivial |
| `AnimatedGridPattern` | `animated-grid-pattern` | lines `stroke-*`, squares `text-*` (default `text-ink-4`) | squares fade in and out | one motion rect per square |
| `StripedPattern` | `striped-pattern` | `text-*` (default `text-ink-4`) | none | trivial |
| `FlickeringGrid` | `flickering-grid` | `color` prop (default: ink token) | canvas flicker | a frame loop while on screen |
| `GlyphMatrix` | `glyph-matrix` | `color` prop (default: ink-3 token) | canvas glyphs mutate | a frame loop, redraw every `interval` ms |
| `NoiseTexture` | `noise-texture` | grey grain, inverted on the console | none | an svg turbulence filter over its whole box |
| `LightRays` | `light-rays` | `color` prop (default: accent at 22%) | rays swing and pulse | `count` blurred, blended layers |

```tsx
<DotPattern glow width={16} height={16} cr={1.6} className="mask-radial text-ink-2" />
<GridPattern width={28} height={28} squares={[[2, 1], [5, 2]]} className="mask-fade-b" />
<AnimatedGridPattern width={28} height={28} numSquares={14} duration={2.4} className="text-accent" />
<StripedPattern width={9} height={9} className="text-warn" />   {/* a "held" area */}
<FlickeringGrid className="absolute inset-0" squareSize={3} gridGap={5} maxOpacity={0.28} />
<GlyphMatrix className="absolute inset-0" color="var(--accent)" glyphs="0123456789$." cellSize={13} />
<NoiseTexture frequency={0.7} className="opacity-25 dark:opacity-20" />   {/* paper grain */}
<LightRays length="15rem" count={6} blur={28} />
```

Props that matter:

- **DotPattern**: `width` / `height` (spacing, 16), `cr` (radius, 1), `glow`. A 1600×400 area at 16px is 2,500
  circles, and with `glow` 2,500 animations: keep `glow` to small masked spots.
- **GridPattern**: `width` / `height` (40), `squares` (`[col, row][]` to highlight), `strokeDasharray`.
- **AnimatedGridPattern**: `numSquares` (50), `maxOpacity` (0.5), `duration` (4), `repeatDelay` (0.5). Keep
  `numSquares` under ~30.
- **StripedPattern**: `direction` (`"left"` / `"right"`), `width` / `height` (10). It carries `z-10`: it sits *above*
  unpositioned content, so give your content `relative z-20` or pass `z-0`.
- **FlickeringGrid**: `squareSize` (4), `gridGap` (6), `flickerChance` (0.3), `maxOpacity` (0.3), `color`. It sizes
  itself to its wrapper (`h-full w-full`): give it `absolute inset-0` or a sized parent.
- **GlyphMatrix**: `glyphs` (a string to pick from), `cellSize` (14), `mutationRate` (0.04), `interval` (90 ms),
  `fadeBottom` (0.6), `color`. It is a field of shifting characters. It does **not** render a given number or word:
  overlay real figures on top of it, as the bench does.
- **NoiseTexture**: `frequency` (0.4, higher is finer), `octaves` (6), `slope` (0.15), `noiseOpacity` (0.6). The
  upstream default (50% opacity) is heavy on a white surface: for paper grain use `opacity-25` or less. The filter
  repaints with its box: do not put it under content that animates layout.
- **LightRays**: `count` (7), `color`, `blur` (36), `speed` (14 s cycle), `length` (`"70vh"`; set it to the hero's
  height). Blends with `screen` on the console and `multiply` on paper, so on paper it is a faint tint. Console heroes only, one per page.

Still states: all static (canvas components paint one frame, rays rest at a fixed strength).

---

## Frames and surfaces

### Safari
`import { Safari } from "@/components/vendor/magicui/safari"`

Browser frame for product screenshots on the landing page. Theme aware through tokens.

| Prop | Default | Notes |
| --- | --- | --- |
| `children` | | live UI rendered in the screen area |
| `imageSrc` / `imageAlt` | | a screenshot instead (`object-cover object-top`) |
| `videoSrc` | | a muted looping video instead; not autoplayed under reduced motion |
| `url` | | text in the address field |
| `mode` | `"default"` | `"simple"` hides the toolbar glyphs |

```tsx
<Safari url="app.arborledger.com/client/bills"><BillsPreview /></Safari>
```

- Fixed 1203:753 aspect ratio; it fills its parent's width. The screen area is the full width and the lower 93% of the height (the toolbar takes the rest).
- Children render at real size, not scaled: design the preview for the frame's actual pixel width, give it
  `h-full`, and expect overflow to be clipped.
- The frame svg is `pointer-events-none`, so children stay interactive. Add `inert` to the preview if it should not be.
- Nothing remote is loaded unless you pass `imageSrc` / `videoSrc`. Use files from `public/`.

### MagicCard
`import { MagicCard } from "@/components/vendor/magicui/magic-card"`

Card with a light that follows the pointer (fallback for SpotlightCard).

| Prop | Default | Notes |
| --- | --- | --- |
| `mode` | `"gradient"` | `"orb"`: a soft blurred glow follows instead of a spotlight |
| `gradientSize` | `200` | px |
| `gradientFrom` / `gradientTo` | `var(--accent)` / `var(--accent-line)` | border glow near the pointer |
| `gradientColor` / `gradientOpacity` | `var(--accent-soft)` / `0.8` | the spotlight inside the card (gradient mode) |
| `glowFrom` / `glowTo` / `glowSize` / `glowBlur` / `glowOpacity` | accent-muted / accent-line / `420` / `60` / `0.9` | orb mode only |
| `className` | | **pass the radius**: `rounded-[var(--r-card)]` (it inherits otherwise) |

```tsx
<MagicCard className="rounded-[var(--r-card)]"><div className="p-4">…</div></MagicCard>
```

The face is `bg-surface` and cannot be changed by `className` (it is an inner layer). Put padding on your own inner
element. Pointer only: it adds nothing for keyboard or touch, so never hang meaning on it. No still state needed.

### Backlight
`import { Backlight } from "@/components/vendor/magicui/backlight"`

A soft glow behind media, made from the media's own pixels (blurred and saturated).

`blur` (`20`), `className` (applies to the wrapper), one child element.

```tsx
<Backlight blur={16} className="p-4"><img src="/shots/close.png" alt="" className="rounded-[var(--r-card)]" /></Backlight>
```

The glow takes the child's colours, so it is only on-palette if the child is: wrap product UI or accent charts, not
photos. It is strong on the console and barely visible on paper. Leave room around it (the glow spreads about `2 × blur` px)
and do not put it inside `overflow-hidden`. An svg filter over the child: keep the child small and static.

### ProgressiveBlur
`import { ProgressiveBlur } from "@/components/vendor/magicui/progressive-blur"`

Edge blur for a scroll area. Place it as a sibling *after* the scroller, inside a `relative` wrapper.

`position` (`"bottom"`, `"top"`, `"both"`), `height` (`"30%"`), `blurLevels` (keep the default eight).

```tsx
<div className="relative h-56 overflow-hidden">
  <div className="h-full overflow-y-auto">…rows…</div>
  <ProgressiveBlur position="bottom" height="34%" />
</div>
```

Eight stacked `backdrop-filter` layers: one or two per screen, never per row. It is `pointer-events-none`, so the
list underneath still scrolls. It has no background of its own; it blurs, it does not fade.

### ScrollProgress
`import { ScrollProgress } from "@/components/vendor/magicui/scroll-progress"`

A 1px accent reading bar.

| Prop | Default | Notes |
| --- | --- | --- |
| `container` | window | ref of the scrolling element |
| `className` | `fixed inset-x-0 top-0 z-50 h-px bg-accent` | inside a scroller use `sticky` |

```tsx
const scroller = useRef<HTMLDivElement>(null);
<div ref={scroller} className="relative h-full overflow-y-auto">
  <ScrollProgress container={scroller} className="sticky z-30 h-0.5" />
  …
</div>
```

With `container`, the scroller should be positioned (`relative`). The landing page scrolls the window: use it bare there.

---

## Marks and moments

### Highlighter
`import { Highlighter } from "@/components/vendor/magicui/highlighter"`

A hand-drawn mark (rough-notation) on the key figure in a plain-English sentence.

| Prop | Default | Notes |
| --- | --- | --- |
| `action` | paper `"highlight"`, console `"underline"` | also `box`, `circle`, `bracket`, `strike-through`, `crossed-off` |
| `color` | paper `var(--leaf)`, console `var(--accent)` | a status colour for an underline: `var(--warn)` |
| `isView` | `false` | draw when scrolled into view instead of on mount |
| `strokeWidth` / `iterations` / `padding` | `1.5` / `2` / `2` | |
| `animationDuration` | `600` | ms |
| `multiline` | `true` | |

```tsx
<p>You have <Highlighter>$74,783</Highlighter> in the bank, and bills worth{" "}
  <Highlighter action="underline" color="var(--warn)">$25,400</Highlighter> are due this week.</p>
```

- Do not force `action="highlight"` on the console: a lime marker behind light text is unreadable.
- One or two per paragraph. It marks the figure; it is not a link style.
- The mark is positioned when it is drawn and redrawn when the text's box changes. Inside something that animates
  in with a transform (BlurFade), set `isView` or mount it after the entrance. Still state: drawn at once.

### Confetti
`import { Confetti, type ConfettiRef } from "@/components/vendor/magicui/confetti"`

One burst when a month-end close is published. Pieces are accent, leaf and ink only.

| Prop | Default | Notes |
| --- | --- | --- |
| `manualstart` | `false` | **set it.** Without it the canvas fires on mount |
| `options` | | canvas-confetti options applied to every `fire` (`particleCount`, `spread`, `origin` …) |
| `globalOptions` | `{ resize, useWorker, disableForReducedMotion: true }` | |
| `className` | `pointer-events-none` | size the canvas: `absolute inset-0 size-full`, or `fixed inset-0 z-50 size-full` |

```tsx
const confetti = useRef<ConfettiRef>(null);
<Confetti ref={confetti} manualstart className="pointer-events-none fixed inset-0 z-50 size-full" />
<Button onClick={() => { publish(); void confetti.current?.fire({ particleCount: 90, spread: 75, origin: { x: 0.8, y: 0.6 } }); }}>
  Publish the close
</Button>
```

`origin` is a 0–1 fraction of the canvas. Fire it once, on the publish itself; never on load, never for routine
approvals. `ConfettiButton` from upstream is not included (it needed shadcn's Button). Under reduced motion `fire`
draws nothing: make sure the page also says "Published" in text.

---

## Buttons (landing calls to action)

The product UI uses `Button` from `@/components/ui`. These three are for the landing page only; use one kind per page.
All take normal `<button>` props (pass `type="button"`) and get the app's focus ring.

| Component | Import (`@/components/vendor/magicui/…`) | Behaviour | Colour props |
| --- | --- | --- | --- |
| `InteractiveHoverButton` | `interactive-hover-button` | on hover / focus a dot floods the button with the primary colour and an arrow slides in | none (uses `bg-primary`) |
| `ShimmerButton` | `shimmer-button` | a spark circles the border | `background`, `shimmerColor`, `shimmerSize`, `shimmerDuration`, `borderRadius` |
| `RippleButton` | `ripple-button` | a ripple from the click point | `rippleColor` (`var(--accent)`), `duration` (`"600ms"`) |

```tsx
<InteractiveHoverButton type="button">Start the close</InteractiveHoverButton>
<ShimmerButton type="button" className="gap-2 text-sm font-medium">Book a walkthrough <ArrowRight className="size-4" /></ShimmerButton>
<RippleButton type="button" className="text-sm font-medium">Approve payment</RippleButton>
```

- **ShimmerButton** picks its palette from the theme: paper is an ink face with a leaf spark, the console is a
  `raised` face with an accent spark and ink text. If you pass `background`, also set the text colour in `className`.
- **InteractiveHoverButton** renders its label twice for the animation (the copy is `aria-hidden`). Children should
  be plain text. Its width is set by the resting label and the hover state adds an arrow, so check very short labels.
- All three default to the control radius `var(--r-ctl)`, not upstream's pill.
- None has a loading or disabled style. For anything that submits, use the kit `Button`.

---

## Does not work / watch out

- **GlyphMatrix is a texture**, not a dot-matrix number display. Nothing here renders big figures in dots.
- **AnimatedBeam** follows resizes and scrolling but not transform animations on its nodes.
- **TextReveal** has fixed type sizes; **TypingAnimation** has a 5rem default line height; **HyperText** upper-cases
  its text. Check each note above before placing them.
- **KineticText** and **MagicCard** react to the pointer only.
- **Backlight** and **LightRays** are close to invisible on the paper theme. They are console / landing pieces.
- **AvatarCircles** rings assume a `surface` background.
- **Confetti** needs `manualstart`, and is silent under reduced motion.
- **Canvas components** (FlickeringGrid, GlyphMatrix) and **ScrollVelocityRow** run frame loops. They pause off
  screen, but keep them to one or two per view.
- The `animate-*` utilities in `vendor-magicui.css` (`animate-marquee`, `animate-orbit`, `animate-ripple`,
  `animate-shine`, `animate-shiny-text`, `animate-blink-cursor`, `animate-shimmer-slide`, `animate-spin-around`,
  `animate-rippling`, `animate-marquee-vertical`) expect CSS variables that their components set. Do not use them on other elements.
