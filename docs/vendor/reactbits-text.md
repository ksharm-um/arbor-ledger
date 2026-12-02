# React Bits: text, reveal and stack (set `rb-text`)

Thirteen components vendored from [React Bits](https://reactbits.dev) (repo `DavidHDev/react-bits`, MIT + Commons
Clause: use them inside the app, do not republish them as a library). Each file's header lists what was changed.

- Folder: `frontend/src/components/vendor/reactbits/<Name>.tsx` (default export and a named export of the same name).
- Live reference, both themes: `/design/vendor/rb-text` (`frontend/src/app/design/vendor/rb-text/page.tsx`).
- All are Client Components. None needs global CSS; nothing was added to `styles/vendor-reactbits.css`.
- Dependencies used: `motion/react` (BlurText, RotatingText, DecryptedText), `gsap` + its bundled `ScrollTrigger`,
  `SplitText`, `ScrambleTextPlugin` (MaskedHeading, FoldText, TextType, ScrollReveal, AnimatedContent, ScrambledText).

## Rules that apply to all of them

- **Colour.** None has a colour of its own any more. Text inherits the surrounding ink; every colour prop accepts a
  `var(--token)` string and re-colours with the nearest `<ThemeScope>`. Use `var(--accent-fg)` for "the machine is on
  it"; never pass a hex.
- **Reduced motion.** Each one settles to its end state with `prefers-reduced-motion: reduce` (see the last column of
  the table at the bottom for the exact behaviour).
- **Accessible text.** The animated glyphs are `aria-hidden`; a visually hidden copy of the full string is always in
  the DOM. So these are presentation only: **do not use DecryptedText / ScrambledText to hide a secret.**
- **Scroll containers.** The portals scroll an inner element, not the window.
  - `AnimatedContent`, `ScrollReveal` and `FoldText trigger="scroll"` take a `container` prop. Left out, they use the
    **nearest ancestor whose `overflow-y` is `auto` or `scroll`**, then the window. So inside a portal page they work
    with no prop at all.
  - Pass it explicitly when the nearest scrollable ancestor is not the real scroller (for example a card with
    `overflow-y-auto` that does not actually scroll): `container={ref}` (AnimatedContent, FoldText),
    `scrollContainerRef={ref}` or `container={element}` (ScrollReveal), a selector string, or `"window"`.
  - Everything triggered by `"view"` (BlurText, DecryptedText, ShinyText, MaskedHeading, TextType `startOnVisible`,
    ScrambledText intro) uses IntersectionObserver, which already respects inner scroll containers. Nothing to pass.
  - `ScrollStack` has its own three modes, see below.

---

## SplitFlapText

```tsx
import { SplitFlapText } from "@/components/vendor/reactbits/SplitFlapText";
```

Mechanical split-flap board. **Landing hero** ("what the firm is doing right now") and **status boards**.

| Prop | Default | Notes |
|---|---|---|
| `words` / `text` | `["READY"]` | `words` cycles; `text` shows one phrase and flips to the new value when it changes. Write phrases in UPPER CASE (the flip charset is upper case). |
| `padTo` | `12` | Number of tiles. Width is about `padTo × (0.78 × fontSize + gap)` and it never wraps: size it for the narrowest screen. |
| `fontSize`, `gap`, `tileRadius` | `52`, `6`, `"0.14em"` | Hero: 30-52. Board rows: 15 with `gap={2}`. |
| `textColor`, `tileColor` | `var(--ink)`, `var(--well)` | Active row: `textColor="var(--accent-fg)"`. Quiet rows: `var(--ink-2)`. |
| `tileStyle` | `"board"` | `"minimal"` drops the tiles: a flipping figure inside running text. |
| `depth`, `glare` | `0.5`, `0` | Use `depth={0}` under about 20px, the hinge shading gets muddy on small tiles. |
| `charset` | `"alphanumeric"` | `"numeric"` for money, or your own string. |
| `cycleDelay`, `flipDuration`, `stagger`, `flipsPerChar`, `order`, `align`, `intro`, `loop` | | Timing and choreography. |

```tsx
<SplitFlapText words={["BILL PAID", "BOOKS CLOSED", "RECEIPT MATCHED"]} fontSize={30} gap={3} padTo={15} />
<SplitFlapText text={running ? "PAYING" : "QUEUED"} fontSize={15} gap={2} padTo={11} align="right" depth={0}
  intro={false} textColor={running ? "var(--accent-fg)" : "var(--ink-2)"} />
```

Performance: every flip is a React state update per row (requestAnimationFrame while flipping, idle otherwise, paused
in a hidden tab). Fine for a hero plus a board of about ten rows; do not put one in every table row.

## BlurText

```tsx
import { BlurText } from "@/components/vendor/reactbits/BlurText";
```

Blur-in headline. **Landing and page titles.**

| Prop | Default | Notes |
|---|---|---|
| `text` | `""` | Plain string only. |
| `as` | `"p"` | `"h1"`…`"h4"`, `"div"`, `"span"`. |
| `trigger` | `"view"` | `"load"` for above-the-fold titles; `"hover"` / `"click"` replay it (click is keyboard reachable). |
| `animateBy` | `"words"` | `"letters"` for short mono labels. |
| `delay` | `200` | Stagger in **ms** between pieces. Titles 90-120, body copy 30-40. |
| `blur`, `distance`, `direction`, `stepDuration` | `10`, `50`, `"top"`, `0.35` | Restrained: `blur={6}` `distance={10}`. |
| `effect` | `"blur"` | `zoom`, `tilt`, `focus`, `drift`. |
| `color`, `fromColor` | inherit | Tokens only. |

```tsx
<BlurText as="h1" text="Books that close themselves." className="ui-title text-5xl" trigger="load" delay={110} />
```

The root is `flex flex-wrap`: centre it with `justify-center`, not `text-center`. To replay, change its `key`.

## RotatingText

```tsx
import { RotatingText } from "@/components/vendor/reactbits/RotatingText";
```

One rotating word in a headline.

| Prop | Default | Notes |
|---|---|---|
| `texts` | required | |
| `highlight` | `false` | Solid block behind the word that resizes with it. |
| `highlightColor`, `highlightTextColor` | `var(--accent)`, `var(--on-accent)` | With a token background, set the matching `on-` token yourself (a readable ink is only computed for hex / rgb). |
| `rotationInterval` | `2000` | The interval includes the exit and enter animation: use 2800+ so each word rests. |
| `effect`, `direction` | `"slide"`, `"up"` | `flip`, `blur`, `scale`, `drop`. |
| `splitBy`, `staggerDuration`, `staggerFrom` | `"characters"`, `0`, `"first"` | `staggerDuration` about 0.012. |
| `auto`, `loop`, `pauseOnHover` | | A ref gives `next()`, `previous()`, `jumpTo(i)`, `reset()`. |
| `mainClassName` | | Classes for the word, e.g. `text-accent-fg`. |

```tsx
<p className="flex flex-wrap items-center gap-x-2.5 text-3xl font-medium">
  <span>The bots are on</span>
  <RotatingText texts={["bill pay", "receivables", "month-end close"]} highlight rotationInterval={3200} />
</p>
```

It renders a `flex` span, so the parent line must be `flex flex-wrap` as above.

## DecryptedText

```tsx
import { DecryptedText } from "@/components/vendor/reactbits/DecryptedText";
```

Decrypt / scramble reveal. **Bot ids, tool names, "extracting…" states.** Use in mono (`font-mono`).

| Prop | Default | Notes |
|---|---|---|
| `text` | required | |
| `animateOn` | `"hover"` | `"view"` (once when seen), `"inViewHover"`, `"click"` (starts scrambled; `clickMode="toggle"`). |
| `sequential`, `revealDirection` | `false`, `"start"` | Sequential reads as "decoding", non-sequential as "noise then snap". |
| `speed`, `maxIterations` | `50` ms, `10` | 22-36 ms for ids. |
| `characters` / `useOriginalCharsOnly` | mixed case + symbols | For ids pass `"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_"` or set `useOriginalCharsOnly`. |
| `encryptedClassName`, `scrambleColor` | | `encryptedClassName="text-ink-4"` or `scrambleColor="var(--accent-fg)"`. |
| `effect` | `"scramble"` | `"fade"` + `loop` is the quiet "extracting…" state. |
| `loop`, `loopDelay`, `hoverRadius` | | |

```tsx
<DecryptedText text="execute_payment(ACH-20261127-0071)" animateOn="view" sequential speed={24}
  useOriginalCharsOnly scrambleColor="var(--accent-fg)" />
```

Ticks with `setInterval` only while scrambling. Not for paragraphs: one span per character.

## ShinyText

```tsx
import { ShinyText } from "@/components/vendor/reactbits/ShinyText";
```

Shimmer sweep. **The "working" label on a running step.**

| Prop | Default | Notes |
|---|---|---|
| `text` / `children` | | Plain text. |
| `color`, `shineColor` | `var(--ink-3)`, `var(--ink)` | Machine tone: `color="var(--accent-fg)" shineColor="var(--ink)"`. |
| `speed`, `delay` | `2` s, `0` | 2.2 with `delay={0.4}` reads calm. |
| `trigger` | `"loop"` | `"hover"`, `"view"` (one sweep). |
| `shineWidth`, `softness`, `angle`, `bands`, `glow`, `yoyo`, `followPointer`, `pauseOnHover` | | |
| `disabled` | `false` | Flip to `true` when the step finishes: text stays in `color`. |

```tsx
<ShinyText text="Working · matching the receipt to the bill" className="text-sm font-medium" speed={2.2} delay={0.4} />
```

It paints the text with `background-clip: text`, so a `text-*` colour class on it does nothing: use the props.
Animation frames run only while a sweep is on screen.

## MaskedHeading

```tsx
import { MaskedHeading } from "@/components/vendor/reactbits/MaskedHeading";
```

Headline whose letters are a window onto a drifting colour mesh, revealed word by word. **Landing hero. One per page.**

| Prop | Default | Notes |
|---|---|---|
| `text` | required | Plain string. |
| `tag` | `"h2"` | Use `"h1"` for the hero. |
| `textScale` | `0.115` | **Font size = element width × textScale** (clamped 20-200px). A `text-*` size class is ignored; size it with this and the container width. |
| `mesh`, `meshBase`, `meshSpeed` | accent / leaf-accent / accent blooms over `var(--ink)`, `1` | Keep to accent, leaf, ink. Raw `var(--leaf)` is too pale to read on paper: cut it with accent as the default does. |
| `reveal`, `trigger`, `duration`, `stagger` | `"rise"`, `"view"`, `1.1`, `0.09` | `scale`, `blur`, `wipe`, `fade`, `none`; `trigger="mount"` above the fold. |
| `weight`, `tracking`, `lineHeight`, `align` | `700`, `-0.03`, `1.06`, `"center"` | Serif hero: `className="font-display" weight={400} tracking={-0.02} lineHeight={1}`. |
| `parallax`, `drift`, `hoverZoom`, `fillScale` | `26`, `18`, `0`, `1.25` | Pointer parallax and slow drift of the fill, in px. |
| `outline`, `outlineColor`, `spotlight`, `tint` | off | |
| `src`, `mediaType`, `poster` | none | Optional **local** image / video instead of the mesh. Never a remote URL. |

```tsx
<MaskedHeading tag="h1" text="Books that close themselves" className="font-display" weight={400}
  tracking={-0.02} lineHeight={1} textScale={0.15} align="left" trigger="mount" />
```

Performance: one SVG `<text>` per glyph in a clip-path and an animation frame for as long as it is on screen. Keep it
to a short headline, one instance per view. Does not take rich children (no `<em>` inside).

## FoldText

```tsx
import { FoldText } from "@/components/vendor/reactbits/FoldText";
```

Text unfolds like creased paper opening flat. **Paper-theme headlines and the plain-English monthly summary.**

| Prop | Default | Notes |
|---|---|---|
| `text` | required | `\n` makes lines. |
| `splitBy` | `"char"` | `"word"` for headlines, `"line"` for a summary paragraph. |
| `trigger` | `"mount"` | `"scroll"` (+ `container`), `"hover"`, `"loop"`. |
| `hinge`, `foldStyle` | `"top"`, `"paper"` | `"blinds"`, `"flip"`. |
| `duration`, `stagger`, `staggerFrom`, `foldAngle`, `ease`, `creaseShading`, `perspective` | `0.65`, `0.045`, `"start"`, `92`, `"power3.out"`, `0.55`, `700` | Lines: `stagger={0.16}`. Words: `0.09`. |
| `hoverRefold`, `refoldRadius`, `refoldAngle` | off | Letters fold back near the pointer. Adds a window `pointermove` listener: use sparingly. |
| `fontSize`, `fontWeight`, `color` | inherit | Set type on the wrapper instead. |

```tsx
<h2 className="font-display text-[2.6rem] leading-[1.05]">
  <FoldText text="November, in plain English" splitBy="word" stagger={0.09} duration={0.8} />
</h2>
<p className="text-sm leading-7 text-ink-2">
  <FoldText splitBy="line" stagger={0.16} text={"You brought in $48,210.\nThree bills are waiting for you."} />
</p>
```

It renders an inline-block `<span>`: wrap it in the heading or paragraph that carries the semantics.

## TextType

```tsx
import { TextType } from "@/components/vendor/reactbits/TextType";
```

Typewriter. **Assistant replies and terminal lines.**

| Prop | Default | Notes |
|---|---|---|
| `text` | required | String or array of strings (cycled). |
| `as` | `"div"` | |
| `loop` | `true` | **`loop={false}` with one string for a reply that types once and stays.** |
| `typingSpeed`, `deletingSpeed`, `pauseDuration`, `initialDelay`, `variableSpeed` | `50`, `30`, `2000`, `0` ms | Replies 22-26, terminal 18-20. |
| `deleteMode` | `"backspace"` | `"select"` selects the line then clears it. |
| `cursorStyle`, `cursorColor`, `cursorBlinkDuration`, `showCursor`, `hideCursorWhileTyping` | `"character"` (`|`), inherit | `"bar"` for prose, `"block"` for a terminal, `cursorColor="var(--accent)"`. |
| `prefix`, `prefixColor` | | `prefix="$ " prefixColor="var(--ink-4)"`. |
| `typeEffect` | `"none"` | `fade`, `blur`, `rise` per character. |
| `mistakes`, `reverseMode`, `textColors`, `startOnVisible`, `onSentenceComplete` | | Leave `mistakes` at 0 in product UI. |

```tsx
<TextType as="p" loop={false} text={reply} typingSpeed={24} cursorStyle="bar" cursorColor="var(--accent)" />
```

Give the wrapper a `min-h-*` so the layout does not jump while lines wrap. It is for finished strings, not for
streaming tokens: render a live stream as plain text.

## ScrollReveal

```tsx
import { ScrollReveal } from "@/components/vendor/reactbits/ScrollReveal";
```

Text that resolves word by word as it scrolls into view.

| Prop | Default | Notes |
|---|---|---|
| `children` | required | A plain string is split; anything else animates as one block. |
| `as` | `"h2"` | `"p"` for body statements. |
| `container` / `scrollContainerRef` | nearest scrollable ancestor | See "Scroll containers" above. |
| `mode` | `"scrub"` | Tied to scroll position. `"enter"` plays once over `duration`. |
| `effect`, `splitBy` | `"fade"`, `"words"` | `rise`, `flip`, `scale`; `chars`, `lines`. |
| `baseRotation` | `3` | **Set `0`**: the tilted entrance is the library's demo look, not ours. |
| `enableBlur`, `blurStrength`, `baseOpacity`, `baseOffset`, `stagger`, `smoothing` | `true`, `4`, `0.1`, `0`, `0.05`, `0` | |
| `highlightColor` | none | `var(--accent-fg)` flashes each word as it lands. |
| `containerClassName`, `textClassName` | `my-5`, fluid 1.6-3rem semibold | Both merge: `containerClassName="my-0" textClassName="text-2xl font-medium"`. |

```tsx
<ScrollReveal as="p" baseRotation={0} blurStrength={3} containerClassName="my-0"
  textClassName="text-2xl font-medium leading-snug">
  Every payment is checked against the vendor file before a cent leaves the account.
</ScrollReveal>
```

## AnimatedContent

```tsx
import { AnimatedContent } from "@/components/vendor/reactbits/AnimatedContent";
```

Reveals a block, or staggers its direct children, on scroll or on mount.

| Prop | Default | Notes |
|---|---|---|
| `container` | nearest scrollable ancestor | Element, selector, ref or `"window"`. |
| `trigger` | `"scroll"` | `"mount"` for content already in view. |
| `distance`, `direction`, `reverse` | `100`, `"vertical"`, `false` | **Use 16-28.** 100px is a lurch. |
| `duration`, `ease`, `delay` | `0.8`, `"power3.out"`, `0` | |
| `stagger`, `staggerFrom` | `0`, `"start"` | Above 0, each direct child animates in turn (0.07-0.09). |
| `threshold` | `0.1` | Fraction of the scroller's height that the top must have entered. |
| `blur`, `scale`, `rotate`, `tilt`, `wipe` | off | |
| `once`, `scrub`, `disappearAfter` | `true`, `false`, `0` | |
| `onStart`, `onComplete` | | |

```tsx
<AnimatedContent distance={24} duration={0.7} stagger={0.08} className="grid grid-cols-3 gap-3">
  <Stat … /> <Stat … /> <Stat … />
</AnimatedContent>
```

The wrapper is `visibility: hidden` until its effect runs, and the content stays put (no animation) with reduced
motion. `className` and other div props pass through.

## ScrambledText

```tsx
import { ScrambledText } from "@/components/vendor/reactbits/ScrambledText";
```

Characters scramble near the pointer; a click sends a ripple. For a mono line you want to feel alive (audit trail,
ids), not for body copy.

| Prop | Default | Notes |
|---|---|---|
| `children` | required | Plain string. |
| `radius`, `duration`, `speed` | `100`, `1.2`, `0.5` | 70 / 0.9 for 13px text. |
| `scrambleChars`, `scrambleColor` | `".:"`, none | `scrambleColor="var(--accent-fg)"`. |
| `effect`, `strength`, `trail` | `"scramble"`, `1`, `0.6` | `lift`, `blur`, `magnify` move the glyphs instead. |
| `intro`, `clickBurst` | `true`, `true` | `intro` decodes the line when it first scrolls into view. |
| `color`, `fontFamily`, `className` | inherit, mono | |

```tsx
<ScrambledText className="text-[13px] leading-6 text-ink-2" radius={70} duration={0.9} scrambleColor="var(--accent-fg)">
  WF-2016 · Great Lakes Restaurant Supply · 8,450.00 · ACH-20261127-0071
</ScrambledText>
```

One span per character (gsap SplitText): keep it to a line or two. Pointer only, so there is no touch or keyboard
equivalent; never make it the only way to read something.

## CardSwap

```tsx
import { CardSwap, SwapCard, type CardSwapHandle } from "@/components/vendor/reactbits/CardSwap";
```

A perspective stack of cards that cycles. **Landing: the two portals' screens.**

| Prop | Default | Notes |
|---|---|---|
| children | | One `<SwapCard>` per card (any content). Or `items={[{ title, icon, image }]}` with local images. No default deck. |
| `width`, `height` | `460`, `340` | Card size in px. The stack scales down to fit its parent. |
| `cardDistance`, `verticalDistance`, `depth`, `skewAmount`, `visibleCards` | `60`, `70`, `90`, `6`, `4` | Calmer: 44 / 46 / 80 / 4. |
| `delay`, `autoplay`, `pauseOnHover` | `4000`, `true`, `true` | |
| `draggable`, `speed`, `bounce`, `parallax`, `hoverSpread`, `dim` | `true`, `1`, `0.35`, `0.5`, `0.12`, `0.5` | |
| `theme` | from `useTheme()` | `"dark"` / `"light"`; also sets `data-theme` on the stack. |
| `cardRadius` | `var(--r-card)` | |
| `ariaLabel`, `onChange(index)`, `onCardClick(index)` | | Ref: `next()`, `prev()`. |

```tsx
<div className="relative h-[21rem]">
  <CardSwap width={330} height={212} cardDistance={44} verticalDistance={46} depth={80} skewAmount={4} ariaLabel="Portal screens">
    <SwapCard><ThemeScope theme="paper" className="h-full bg-surface p-4">…client portal…</ThemeScope></SwapCard>
    <SwapCard><ThemeScope theme="console" className="h-full bg-surface p-4">…employee console…</ThemeScope></SwapCard>
  </CardSwap>
</div>
```

- **The parent must have a height**; the component fills it (`h-full w-full`).
- A card can carry its own theme: wrap its content in a `<ThemeScope>` that fills the card, as above.
- Focusable: arrow keys move through the deck, the front card shows the focus ring. Clicking a back card brings it
  forward; dragging or flinging the front card sends it to the back.
- Animation frames run only while cards move; autoplay pauses off screen and in hidden tabs.
- `SwapCard` is the library's `Card` (also exported under that name); import it as `SwapCard` to avoid the kit's `Card`.

## ScrollStack

```tsx
import { ScrollStack, ScrollStackItem } from "@/components/vendor/reactbits/ScrollStack";
```

Cards that pin and stack while scrolling. **Landing: the eight workflow steps.**

Pick the scroll mode first:

| Mode | How | Use when |
|---|---|---|
| Self-scrolling (default) | Parent has a fixed height; the stack scrolls inside itself. | A framed demo. |
| Window | `useWindowScroll` | The page scrolls the window (landing). |
| Outer container | `scrollContainer="nearest"` (or a selector / element) | Inside a portal page or any inner scroller. |

| Prop | Default | Notes |
|---|---|---|
| `itemDistance`, `itemStackDistance` | `100`, `24` | Gap between cards before they pin; how much of each covered card stays visible. |
| `stackPosition` | `"15%"` | Where the first card pins, from the top of the scroller (px or %). |
| `itemScale`, `baseScale` | `0.05`, `0.8` | Shrink per covering card and its floor. Calmer: `0.025` / `0.86`. |
| `dimAmount` | `0.2` | Covered cards fade toward `var(--canvas)`. |
| `blurAmount`, `tiltAmount`, `rotationAmount` | `0` | Leave at 0. |
| `holdDistance` | `200` | Extra scroll while the finished stack stays pinned. |
| `smoothScroll` | `true` | **Takes over the wheel on the scroller** to glide. Fine for the self-scrolling frame; pass `false` in window / outer mode unless the whole page should glide. |
| `snap`, `onStackComplete` | `false` | |
| `ScrollStackItem` `itemClassName` | `h-80 p-10` token card | Override height and padding: `itemClassName="h-48 p-6"`. |

```tsx
{/* landing, window scroll */}
<ScrollStack useWindowScroll smoothScroll={false} stackPosition="12%" itemDistance={56} itemStackDistance={14}
  itemScale={0.025} baseScale={0.86}>
  {steps.map((s) => <ScrollStackItem key={s.name} itemClassName="h-48 p-6">…</ScrollStackItem>)}
</ScrollStack>
```

- In window / outer mode the cards are `position: sticky`: no ancestor between the stack and the scroller may have
  `overflow: hidden` / `auto`, or they will not pin.
- All cards should be the same height.
- Cost: a few style writes per scroll frame. `blurAmount` is the only expensive option.

---

## Reduced motion, at a glance

| Component | With `prefers-reduced-motion: reduce` |
|---|---|
| SplitFlapText | Phrases swap without flipping. |
| BlurText | Final text at once; no blur, no loop. |
| RotatingText | Words cross-fade, no travel; the highlight snaps to width. |
| DecryptedText | Shown decrypted (click mode still toggles, instantly). |
| ShinyText | No sweep; base colour. |
| MaskedHeading | Shown at once; mesh, drift and parallax stand still. |
| FoldText | Quick fade, no rotation; `loop` plays once. |
| TextType | Whole sentences, steady cursor. |
| ScrollReveal / AnimatedContent | Content simply shown. |
| ScrambledText | No intro, no hover or click scramble. |
| CardSwap | No autoplay; next / prev place the cards instantly. |
| ScrollStack | Cards still pin and dim; no scale, tilt, blur or wheel glide. |

## Known limits

- Every one of them takes **plain strings**, not rich children (ScrollReveal and AnimatedContent accept nodes but then
  animate the block as a whole).
- SplitFlapText and MaskedHeading do not wrap or size from a `text-*` class: size them with `fontSize` / `textScale`.
- ShinyText ignores text colour classes (see above).
- Container auto-detection for the scroll-triggered ones happens once, at mount.
- MaskedHeading's fill is clipped with `overflow: clip`; on browsers without it (Safari before 16) the heading can
  add a few pixels of horizontal scroll, as the original library did everywhere.
- Not vendored here: nothing from this set was skipped.
