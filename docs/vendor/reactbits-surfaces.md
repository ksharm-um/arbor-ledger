# React Bits: surfaces

Nine vendored surface effects (light, glare, pull, blur, folders), rethemed to the Arbor Ledger tokens.

- Source: React Bits, https://reactbits.dev (`DavidHDev/react-bits`), the `<Name>-TS-TW` registry items.
- Licence: MIT + Commons Clause. Free to use inside this app; the components may not be resold or redistributed as a library.
- Files: `frontend/src/components/vendor/reactbits/<Name>.tsx`. Each has a default export and a named export of the same name, and a header listing what was changed.
- Live reference, both themes: `/design/vendor/rb-surfaces` (`frontend/src/app/design/vendor/rb-surfaces/page.tsx`).
- No global CSS: nothing from this set is in `styles/vendor-reactbits.css`.
- All are Client Components. All respect `prefers-reduced-motion`.

## Rules that apply to the whole set

1. **Theme comes from `<ThemeScope>`.** Every component with a light / dark palette reads `useTheme()` ("console" -> dark, "paper" -> light). Do not pass `theme` unless a component sits on a surface of the opposite kind.
2. **One light colour: the accent.** Defaults are already the accent. Do not pass a second hue.
3. **Two kinds of colour prop.**
   - CSS-composed (accept `var(--token)`): `SpotlightCard.spotlightColor`, `BorderGlow.glowColor / colors / backgroundColor`, `GlareHover.glareColor / background / borderColor`, `GradualBlur.tint`, `StarBorder.backgroundColor / textColor / borderColor`.
   - Canvas- or JS-parsed (hex or `rgb()` only, **not** `var()`): `StarBorder.color / trailColor`, `ClickSpark.sparkColor`, `MagicBento.glowColor`, `Folder.color / paperColor`. To override these with a token, read it first:
     ```tsx
     const tokens = useTokenColors(); // "@/lib/theme-colors"
     <ClickSpark sparkColor={tokens["on-accent"]} />
     ```
4. **`className` is merged with `cn`** (tailwind-merge), so a caller's padding, radius or display utility wins over the component default.

---

## SpotlightCard

```tsx
import { SpotlightCard } from "@/components/vendor/reactbits/SpotlightCard";
```

A card lit by a soft accent spotlight that follows the pointer, with a matching glint on the hairline border. Use for the bot cards in AI Workforce and the portal chooser cards on the landing page.

| Prop | Default | Notes |
| --- | --- | --- |
| `spotlightColor` | `var(--accent)` | Any CSS colour. Leave it. |
| `intensity` | `0.12` | Peak tint, 0..1. Already damped to 60% on paper. Stay at or below 0.18. |
| `spotlightSize` | `240` | Radius in px. Use about half the card width. |
| `borderGlow` | `0.6` | Strength of the edge glint. `0` for a fill-only light. |
| `proximity` | `80` | Px outside the card at which it starts to wake. `0` in dense grids. |
| `shape` | `"circle"` | `"beam"` casts from the top edge; good for the tall portal chooser cards. |
| `ambient` | `false` | Drifts on its own when idle. Avoid in the product; acceptable once on the landing page. |
| `grain`, `flare`, `softness`, `smoothing` | upstream | Rarely needed. |

Renders a `div` and passes through any `div` attribute. Default box is `rounded-[var(--r-card)] p-5` on `var(--surface)` with a `var(--line)` hairline.

```tsx
<SpotlightCard className="flex min-h-36 flex-col">
  <span className="ui-mono text-xs text-ink-3">05</span>
  <p className="mt-4 text-[0.9375rem] font-medium text-ink">Cash Operations</p>
  <p className="text-[0.8125rem] text-ink-3">AP / AR & payments</p>
</SpotlightCard>
```

Performance: each card listens to `pointermove` on `window` and runs a frame loop only while its light is moving. Seven cards is fine; for long lists set `proximity={0}` so only the hovered card wakes.

Does not work / watch for: the card is `overflow-hidden`, so popovers and tooltips must be portaled. It also lights up around a keyboard-focused child, which is intended.

---

## BorderGlow

```tsx
import { BorderGlow } from "@/components/vendor/reactbits/BorderGlow";
```

A card whose border glows in the accent where the pointer nears the edge. Use for the single card on a page that needs a decision. One per view.

| Prop | Default | Notes |
| --- | --- | --- |
| `glowColor` | `var(--accent)` | Any CSS colour (upstream's `"H S L"` triple still parses). |
| `colors` | `["var(--accent)"]` | Mesh colours for the border. Keep it a single entry. |
| `backgroundColor` | `var(--surface)` | Use `var(--raised)` inside a drawer or modal. |
| `borderRadius` | `var(--r-card)` | Number (px) or CSS length. |
| `edgeSensitivity` | `30` | Lower = the glow starts further from the edge. |
| `glowRadius` | `40` | Reach of the outer glow in px. The glow paints outside the card: leave that much free space or accept the overlap. |
| `glowIntensity` | `1` | `0.6` for a quieter card. |
| `fillOpacity` | `0.5` | Tint washing in from the edge. Damped to 35% on paper. |
| `animated` | `false` | One sweep around the border on mount. Use it when the card arrives, not on every render. Skipped under reduced motion. |
| `theme` | from `useTheme()` | Only for a card on the opposite kind of surface. |

Children are wrapped in a `flex-col` scroll container; put padding on your own inner element.

```tsx
<BorderGlow animated className="w-full">
  <div className="p-5">
    <p className="ui-label">Needs a decision</p>
    <p className="mt-3 text-[0.9375rem] font-medium text-ink">Great Lakes Restaurant Supply</p>
    <Button size="sm" icon={<Check />} onClick={capitalize}>Capitalize</Button>
  </div>
</BorderGlow>
```

Performance: pointer position is React state, so the component re-renders on every pointer move over the card. Keep the children light or memoised.

Does not work / watch for: there is no glow while the pointer is in the middle of the card (by design, it measures closeness to the edge), and none for keyboard users. Never rely on it alone to say "this needs you": pair it with a `warn` badge.

---

## StarBorder

```tsx
import { StarBorder } from "@/components/vendor/reactbits/StarBorder";
```

A single accent light travelling the outline of a button or card. Use for the primary call to action on the landing page and for "live" items (a running close, a streaming workflow).

| Prop | Default | Notes |
| --- | --- | --- |
| `as` | `"button"` | Any element or component: `"a"`, `"div"`, `"span"`, `Link`. Native props pass through. |
| `color`, `trailColor` | theme accent | Canvas-parsed: hex / `rgb()` only. Leave unset. |
| `backgroundColor` | `var(--surface)` | CSS. Set the fill here, not with a `bg-*` class. |
| `textColor` | `var(--ink)` | CSS. |
| `borderColor` | `var(--line-2)` | The resting track. |
| `radius` | follows CSS | Omit it: the light follows the computed corner radius (`var(--r-ctl)` by default, or whatever `rounded-*` class you pass). |
| `duration` | `4` | Seconds per lap. 5 to 8 for a card, 3 for a small chip. |
| `thickness` | `1` | Px. |
| `glow` | `0.6` | Bloom around the head, 0..1. `0.4` for chips. |
| `hover` | `"lap"` | `"lap"` adds a fast lap on hover / focus, `"brighten"`, `"reveal"` (hidden until hovered), `"none"`. |
| `clickPulse` | `true` | Two pulses race from the click point. Set `false` on non-interactive elements. |
| `stars` | `1` | Keep at 1. |
| `sparkle` | `false` | Adds dust and a cross flare. Leave off. |

```tsx
<StarBorder onClick={enter}>
  Open the console <ArrowRight className="h-4 w-4" aria-hidden="true" />
</StarBorder>

<StarBorder as="div" hover="brighten" clickPulse={false} duration={6}
  className="flex-col items-start gap-1 rounded-[var(--r-card)] px-4 py-3 text-left">
  <span className="ui-label">Live · month-end close</span>
  <span className="text-[0.8125rem] font-medium text-ink">Controller is reconciling 22 bank lines</span>
</StarBorder>
```

Performance: one canvas (element size plus 48px bleed on every side) and a frame loop for as long as the element is on screen; it pauses off screen. Keep it to one to three instances per view. Under reduced motion the light is drawn once and stands still.

Does not work / watch for: an accent light on an accent-filled button cannot be seen, so do not combine it with `backgroundColor="var(--btn-bg)"` on the console (there the primary fill is the accent). The 48px bleed is clipped by an `overflow-hidden` ancestor. Focus ring is `var(--focus)`.

---

## GlareHover

```tsx
import { GlareHover } from "@/components/vendor/reactbits/GlareHover";
```

A glossy streak that sweeps across an element on hover. Use for document thumbnails and the payment voucher.

Theme-aware defaults: on the console a `var(--ink)` streak blended with `screen` at 0.35; on paper a `var(--accent)` sheen blended with `multiply` at 0.2 (a white streak is invisible on paper; the green sheen reads like the foil on a cheque).

| Prop | Default | Notes |
| --- | --- | --- |
| `width`, `height` | `"auto"` | CSS lengths. |
| `background` | `"transparent"` | e.g. `var(--raised)` for a sheet, `var(--surface)` for a card. |
| `borderColor` | `"transparent"` | e.g. `var(--line)`. |
| `borderRadius` | `var(--r-card)` | CSS length. `8px` for thumbnails. |
| `glareColor`, `glareOpacity`, `blendMode` | by theme | Override all three together. Over a photo use `glareColor="var(--raised)" blendMode="screen" glareOpacity={0.4}`. |
| `glareAngle` | `-45` | Degrees. |
| `glareSize` | `30` | Band width as % of the diagonal. 20 to 25 on wide cards. |
| `variant` | `"streak"` | `"twin"` (two bands), `"sheen"` (broad wash). |
| `mode` | `"hover"` | `"follow"` tracks the pointer, `"click"`, `"loop"` (every `interval` seconds). Use `"hover"` in the product. |
| `rimGlint` | `true` | A brighter glint on the 1px rim. |
| `transitionDuration` | `650` | ms. |
| `playOnce`, `intro` | `false` | `intro` sweeps once when scrolled into view. |

The root is `inline-grid place-items-center`. For block content pass `width="100%" className="place-items-stretch"`.

```tsx
<GlareHover width="100%" background="var(--surface)" borderColor="var(--line-2)" className="place-items-stretch">
  <div className="p-5">…payment voucher…</div>
</GlareHover>
```

Performance: cheap. A frame loop runs only during a sweep.

Does not work / watch for: no sweep under reduced motion (nothing is shown, which is the intended static state). Keyboard focus on a child triggers one sweep.

---

## ClickSpark

```tsx
import { ClickSpark, type ClickSparkHandle } from "@/components/vendor/reactbits/ClickSpark";
```

A small burst of accent sparks. Use for a successful Approve or Authorize.

| Prop | Default | Notes |
| --- | --- | --- |
| `sparkColor` | theme accent | Canvas-parsed: hex / `rgb()` only, or an array. |
| `sparkSize` | `8` | Length of each spark, px. |
| `sparkRadius` | `18` | Travel distance, px. |
| `sparkCount` | `8` | 5 or 6 for a fan. |
| `sparkWidth` | `1.5` | px. |
| `duration` | `420` | ms. |
| `spread` | `360` | Arc in degrees. |
| `direction` | `0` | Centre of the arc; 0 = up, 90 = right. |
| `shape` | `"line"` | `"streak"`, `"dot"`, `"star"`. Keep `"line"`. |
| `ring` | `false` | Adds an expanding ring. |
| `disabled` | `false` | Stops pointer **and** imperative bursts. |
| ref | | `spark(x?, y?)`: fire at an offset inside the wrapper, centre by default. |

Two patterns:

```tsx
// 1. On press, around a quiet control (secondary, ghost, a table row).
<ClickSpark className="inline-flex h-auto w-auto">
  <Button variant="secondary" onClick={approve}>Approve bill</Button>
</ClickSpark>

// 2. On success, anchored to the corner of a filled button. Fires only when you call it.
const spark = useRef<ClickSparkHandle>(null);
// ...after the request resolved: spark.current?.spark();
<span className="relative inline-flex">
  <Button variant="success" loading={busy} onClick={authorize}>Authorize $8,450.00</Button>
  <ClickSpark ref={spark} sparkCount={5} spread={130} direction={45}
    className="pointer-events-none absolute right-0 top-0 h-0 w-0" />
</span>
```

Prefer pattern 2 for money: the spark then means "it went through", not "you pressed".

Performance: one small canvas per burst, removed when it ends; at most 32 alive.

Does not work / watch for: **accent sparks cannot be seen over an accent-filled button** (every primary and success button on the console). Use pattern 2, or pass `sparkColor={tokens["on-accent"]}`. The wrapper defaults to `h-full w-full` block; make it inline as shown. Under reduced motion the burst is a brief static fade.

---

## Magnet

```tsx
import { Magnet } from "@/components/vendor/reactbits/Magnet";
```

Pulls its child toward the pointer. Use once, on the landing page call to action.

| Prop | Default | Notes |
| --- | --- | --- |
| `padding` | `100` | Field around the element, px. Use `60`. |
| `magnetStrength` | `2` | Divisor: higher = weaker. Use `3`. |
| `maxOffset` | none | Cap in px. Always set it: `10`. |
| `axis` | `"both"` | `"x"` or `"y"`. |
| `tilt`, `scale` | `0`, `1` | Leave. |
| `spring` | `{ stiffness: 170, damping: 16, mass: 1 }` | |
| `exclusive` | `true` | Only the nearest magnet moves when fields overlap. |
| `disabled` | `false` | |
| `onActiveChange` | | `(active: boolean) => void`. The wrapper also gets `data-magnet-active`. |
| `wrapperClassName`, `innerClassName` | | The wrapper is `inline-block`; other `div` props go to it. |

```tsx
<Magnet padding={60} magnetStrength={3} maxOffset={10}>
  <Button size="lg" iconRight={<ArrowRight />} onClick={enter}>Enter as Maya</Button>
</Magnet>
```

Performance: all magnets share one `pointermove` listener; each measures itself on every move. A handful per page at most.

Does not work / watch for: touch pointers are ignored and reduced motion disables the pull (both intended). Do not wrap controls inside dense tables or forms: a moving target is harder to hit.

---

## GradualBlur

```tsx
import { GradualBlur } from "@/components/vendor/reactbits/GradualBlur";
```

A progressive blur along one edge of a positioned container. Use at the bottom of the live feed and where rows slide under a sticky header.

| Prop | Default | Notes |
| --- | --- | --- |
| `position` | `"bottom"` | `"top"`, `"left"`, `"right"`. |
| `target` | `"parent"` | `"page"` pins it to the viewport (`position: fixed`). |
| `height` / `width` | `"4rem"` | Depth of the veil. 2.5rem under a header, 4 to 5rem on a feed. |
| `strength` | `1.5` | Blur multiplier. `1` under a header. |
| `layers` | `8` | Stacked backdrop filters. 4 to 6 on wide panels. |
| `tint` | `"transparent"` | A wash that grows toward the edge. Use the panel's own colour: `var(--surface)`, `var(--canvas)`, `var(--raised)`. |
| `autoHide` | `false` | Fades the veil out when there is nothing left to scroll toward that edge. Turn it on. |
| `container` | auto | Scroller for `autoHide`: element, ref or selector. Found automatically when the scroller is the parent or a sibling. |
| `zIndex` | `2` | Raise it only to sit above a sticky row. |
| `curve`, `exponential`, `opacity`, `saturation`, `hoverIntensity` | upstream | Rarely needed. |

The parent must be `relative` and clip (`overflow-hidden`); the scroller is a sibling.

```tsx
<div className="ui-card relative h-60 overflow-hidden">
  <div className="h-full overflow-y-auto px-4 py-3">…feed rows…</div>
  <GradualBlur position="bottom" height="4.5rem" tint="var(--surface)" autoHide />
</div>

{/* under a 37px sticky header */}
<GradualBlur position="top" height="2.5rem" strength={1} autoHide style={{ top: "2.3125rem" }} />
```

Performance: this is the expensive one. Each layer is a `backdrop-filter`; eight of them over a wide, tall area costs real GPU time while the content scrolls. Keep the veil short, drop `layers` on wide panels, and do not stack it over animated canvases.

Does not work / watch for: it is `pointer-events-none` and `aria-hidden`, so rows under it stay clickable but are hard to read; that is why `autoHide` matters at the end of a list. Without `backdrop-filter` support only the tint shows.

---

## MagicBento

```tsx
import { MagicBento, type MagicBentoItem } from "@/components/vendor/reactbits/MagicBento";
```

A bento grid whose cards share one accent edge light that follows the pointer across the whole grid, with a soft spotlight in the hovered card and a ripple on click. Use for "what the firm does" on the landing page.

The upstream demo cards and their artwork are removed. `items` is required and you supply the artwork.

```ts
interface MagicBentoItem {
  id?: string | number;
  label?: string;        // mono micro label in the header
  icon?: ReactNode;      // header glyph, sized to 14px
  title?: string;
  description?: string;
  visual?: ReactNode;    // artwork between header and text; fills the free space
  content?: ReactNode;   // replaces the whole card layout
  image?: string;        // full-bleed background (local asset); text switches to light ink over a scrim
  href?: string; target?: string; rel?: string;
  onClick?: (event) => void;
  colSpan?: number; rowSpan?: number;
}
```

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | required | |
| `columns` | `4` | Collapses to 2, then 1, when a cell would be narrower than 150px. |
| `rowHeight` | `200` | px. 160 to 180 works for text cards. |
| `gap` | `12` | px. |
| `radius` | theme card radius | 10 on the console, 14 on paper. |
| `glowColor` | theme accent | Hex / `rgb()` only. Leave unset. |
| `enableBorderGlow`, `enableSpotlight` | `true` | |
| `spotlightRadius` | `300` | px. |
| `clickEffect` | `true` | Ripple along the borders plus a small press. |
| `intro` | `true` | Cards rise in once when the grid scrolls into view. |
| `textAutoHide` | `true` | Clamps the title to 1 line and the description to 2. |
| `enableStars`, `enableTilt`, `enableMagnetism` | `false` | Leave off. |
| `disableAnimations` | `false` | |
| `onItemClick` | | `(item, index) => void`; makes every card a button. |

Build the artwork from tokens. Inside a card these variables are available: `--mb-ink`, `--mb-muted`, `--mb-faint`, `--mb-line`, `--mb-well`, `--mb-inner-radius`, `--mb-glow-rgb`. Cards carry `group/bento` and get `data-active` while hovered, so artwork can react: `group-data-[active]/bento:opacity-100`. The visual wrapper is a size container (`cqw` / `cqh` work).

```tsx
const items: MagicBentoItem[] = [
  { id: "bills", label: "Payables", icon: <FileText />, title: "Bills read, coded and queued",
    description: "Every invoice is extracted, matched to its PO and booked.", colSpan: 2, rowSpan: 2,
    visual: <LedgerRows /> },
  { id: "close", label: "Month-end", icon: <CalendarCheck />, title: "Closed in 3 days",
    visual: <span className="ui-figure text-[2rem]">3.2</span> },
];
<MagicBento items={items} rowHeight={168} />
```

Performance: one frame loop and one set of `window` listeners for the whole grid, running only while something moves. `enableStars` adds a canvas per card.

Does not work / watch for: cards are `select-none`. With `intro` on, the cards are invisible until hydration finishes, so keep the grid below the first screen or set `intro={false}`. `image` renders a plain `<img>`. Keyboard users get the focus ring and the click ripple, not the pointer light.

---

## Folder

```tsx
import { Folder, type FolderEntry } from "@/components/vendor/reactbits/Folder";
```

A document folder with sheets peeking out. Hover lifts the sheets, click opens the folder and fans them out, clicking a sheet brings it forward. Use in the client Documents page (Bills, Receipts, Statements, Contracts).

Theme defaults: on paper a card-stock folder (`well`) holding white sheets (`raised`); on the console a dark folder (`raised`) holding off-white sheets (`ink`).

| Prop | Default | Notes |
| --- | --- | --- |
| `items` | `[]` | Up to 6. A string, `{ title, description }`, `{ image, alt }`, `{ content }`, or a React element. Children work as items too. |
| `label` | | Tab text, set in mono caps. Keep it to one word. |
| `size` | `1` | Scale. 1 = 224 x 196px. Use 0.6 to 0.75 in a four-across row. |
| `tabPosition` | `"right"` | `"left"`, `"center"`. Use `"left"`. |
| `mode` | `"flap"` | `"book"` opens like a cover and needs twice the width. |
| `variant` | `"solid"` | `"matte"` (flat), `"glass"` (see below). Use `"solid"`. |
| `layout` | `"spread"` | Open arrangement: `"spread"`, `"row"`, `"stack"`. `"stack"` keeps the sheets inside the folder's width. |
| `open`, `defaultOpen`, `onOpenChange` | uncontrolled | Control it when several folders share a row so only one is open. |
| `openOn` | `"click"` | `"hover"`. |
| `draggable` | `true` | Sheets can be dragged out and dropped back. Set `false` unless the page handles `onItemDrop`. |
| `zoomOnClick` | `true` | A clicked sheet scales up in place. |
| `onItemClick` | | `(item, index) => void`. Open the real document here. |
| `peek`, `intro` | `true` | Hover lift; drop-in when scrolled into view. |
| `tilt`, `bounce`, `speed` | `0.5`, `0.4`, `1` | `tilt={0}` for a flat, calmer folder. |
| `closeOnOutsideClick` | `true` | Escape also closes. |
| `color`, `paperColor` | by theme | Hex / `rgb()` only. Leave unset. |

```tsx
const [open, setOpen] = useState<string | null>(null);
<div className={open === "Bills" ? "relative z-10" : undefined}>
  <Folder
    label="Bills"
    size={0.6}
    tabPosition="left"
    draggable={false}
    items={[{ title: "INV-2291", description: "Great Lakes Restaurant Supply" }, { title: "INV-0417" }, { title: "INV-7730" }]}
    open={open === "Bills"}
    onOpenChange={(next) => setOpen(next ? "Bills" : null)}
    onItemClick={(item, index) => openDocument(index)}
  />
</div>
```

Performance: a spring loop that runs only while something moves; idle folders cost nothing. The `glass` variant opens a WebGL2 context per folder and browsers allow roughly sixteen per page, so never use it in a grid.

Does not work / watch for:
- An open `"spread"` fans the sheets to about 2.3x the folder's width and above its top. Leave that room, raise the open folder's `z-index` (as above), and do not put it inside an `overflow-hidden` parent.
- Only the first 6 items are shown. Show the real count next to the folder.
- The built-in sheet shows a title and a short description; anything longer is clipped. Use `content` for a custom sheet.
- The root exposes `data-folder-theme`, not `data-theme` (that attribute is the app's theme switch).
- `glass` is kept and works (tested in the showcase) but is not recommended: it is the one variant that does not look like paper, and in headless Chrome its bevel shows dark refraction patches.

---

## Not verified

- Touch behaviour on a real device (pointer-type branches were read, not exercised).
- Safari and Firefox. Everything was checked in headless Chrome only; `GradualBlur` (stacked `backdrop-filter` with masks) and the `Folder` glass shader are the two most likely to differ.
- `MagicBento` with `image`, `enableStars`, `enableTilt`, `enableMagnetism`; `GlareHover` modes other than `hover`; `Folder` dragging and `layout="row" | "stack"`; `SpotlightCard` `shape="beam"`, `ambient`, `grain`. These paths were read and type-check, but were not driven in the showcase.
