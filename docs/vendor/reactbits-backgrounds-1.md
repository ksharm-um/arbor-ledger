# React Bits backgrounds, set 1

Seven WebGL2 backgrounds vendored from React Bits (https://reactbits.dev, repo DavidHDev/react-bits).
Licence: MIT + Commons Clause. Free to use inside the app; the components may not be resold or redistributed as a library.

- Files: `frontend/src/components/vendor/reactbits/<Name>.tsx` (default export and a named export of the same name)
- Fallback CSS: `frontend/src/styles/vendor-reactbits.css`, block `rb-backgrounds-1` (class `.rbbg`)
- Test bench: `/design/vendor/rb-backgrounds-1` (picker, both themes, "Background only", "Swap themes live", "Simulate no WebGL2")

No extra packages: all seven are raw WebGL2, nothing from three / ogl.

## Rules that apply to all seven

**Budget.** Each instance owns one WebGL2 context and browsers keep only a handful alive. Mount at most three per
page, normally one. Never put one inside a list row or a card that repeats.

**Sizing.** The component fills its parent (`h-full w-full`). Give the parent a size and `relative`, then layer:

```tsx
<section className="relative h-[34rem] overflow-hidden bg-canvas">
  <div className="absolute inset-0"><Topography /></div>
  {/* scrim: keeps copy readable on the left, leaves the background visible on the right */}
  <div className="absolute inset-0 bg-linear-to-r from-canvas from-20% to-transparent to-75%" aria-hidden="true" />
  <div className="relative z-10 p-8">…copy and buttons…</div>
</section>
```

The canvas is transparent. Whatever token surface sits behind (`bg-canvas`, `bg-surface`) shows through, and it is
also what a browser without WebGL2 shows, together with a quiet token-coloured CSS pattern (rings, hairlines, dots,
range rings). Nothing to wire: the component sets `data-rbbg-fallback` on itself when it cannot get a context.

**Colour.** Defaults come from the tokens through `useTokenColors()` and follow the nearest `<ThemeScope>`, live
(verified: swapping the theme of a mounted instance re-colours it without a new context). `lightMode`, where a
component has it, defaults from the theme (`paper` = true). To override, pass token values, never literals:

```tsx
const tokens = useTokenColors(); // from "@/lib/theme-colors", called inside the ThemeScope
<Threads color={tokens["ink-4"]} accentColor={tokens.accent} />
```

Stay inside one hue. accent / leaf = the machine is handling it. Do not pass warn, info or danger to a background.

**Pointer.** Containers are `pointer-events-none`, so they never block clicks on what is above or below. The effects
still react, because they listen on `window`. Consequence: a click on a button laid over the background also fires
the click effect (pulse, ping, ripple). For a background behind controls set the click effect off (prop per
component below). Pass `className="pointer-events-auto"` only if the background itself must be a hit target.

**Motion.** Under `prefers-reduced-motion: reduce` every component draws one static frame and stops its loop
(checked on the bench: frames 1.5 s apart are identical; Scanner, whose grain re-seeds on any redraw, was checked by
counting draw calls: 0 while idle). All of them pause when scrolled off screen and when the tab is hidden; this
is in the source, nothing to add. The reduced-motion query is read once at mount.

**Restraint.** In the console theme a full-bleed field of lime shouts. Use the scrim, a mask
(`mask-fade-t`, `mask-fade-x`, `mask-radial` on the wrapper) or the `opacity` prop. One background per view.

---

## Topography

`import Topography from "@/components/vendor/reactbits/Topography"`

Glowing contour lines over a moving 3D terrain. In this product: the landing hero (tree rings / ledger lines for
"Arbor Ledger"). Accent lines on the console canvas; ink at 50% on paper.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | accent (console) / ink (paper) | any CSS colour |
| `opacity` | 1 (console) / 0.5 (paper) | |
| `lineCount` | 22 | contour levels, 2 to 80 |
| `tilt` | 32 | camera pitch in degrees. `90` looks straight down: a flat contour map that reads as tree rings |
| `speed`, `direction`, `morph` | 0.25, `"forward"`, 0.2 | drift and slow reshaping. `speed={0} morph={0}` lets the loop go idle |
| `glow`, `depthOfField`, `fog` | 0.6, 0.4, 0.35 | `glow={0}` skips the bloom passes (cheaper, crisper) |
| `hoverEffect` | `"lift"` | `"lift"` raises terrain under the cursor, `"trace"` lights one contour, `"light"` |
| `clickEffect` | `"pulse"` | `"pulse"`, `"peak"`, `"none"` |
| `mouseInteraction` | true | false for a still backdrop |
| `markers`, `glitch` | `"none"`, 0 | leave off: survey ticks and RGB tearing are off-brand |

```tsx
<Topography />                                                    // hero
<Topography tilt={90} lineCount={30} speed={0.08} morph={0.35} depthOfField={0} glow={0.3} hoverEffect="trace" />  // tree rings
<Topography glow={0} depthOfField={0} speed={0.12} mouseInteraction={false} brightness={0.7} />                    // quiet
```

Performance: the heaviest of the seven. A terrain mesh of up to 200k cells is drawn twice per frame when `glow > 0`
(half resolution for bloom, then full), plus four blur levels. DPR is capped at 2; pass `dpr={1.5}` on a full-width
hero. From reading the source (not tested on such a device): without `EXT_color_buffer_float` the terrain still
draws, but the hover lift and the click peak are skipped.

## Dither

`import Dither from "@/components/vendor/reactbits/Dither"`

Retro dithered noise waves. In this product: a hero candidate and section dividers.

| Prop | Default | Notes |
| --- | --- | --- |
| `waveColor` | console: accent held to 28% over canvas; paper: ink-4 | CSS colour or `[r, g, b]` linear 0..1. `tokens.accent` gives full strength (loud) |
| `backgroundColor` | `"transparent"` | a colour makes the canvas opaque; keep transparent |
| `ditherMode` | `"bayer"` | `"bayer"`, `"bayer4"`, `"bayer2"`, `"halftone"`, `"lines"`, `"crosshatch"`, `"noise"`, `"none"` |
| `pixelSize` | 2 | size of one dither cell in CSS px |
| `colorNum` | 4 | tone steps, 2 = hard black / white |
| `scale`, `waveSpeed` | 1, 0.05 | pattern size and drift |
| `enableMouseInteraction`, `clickRipple` | true, true | set both false for a divider |

```tsx
<Dither />
<Dither ditherMode="halftone" pixelSize={3} colorNum={3} />
<Dither ditherMode="lines" pixelSize={2} scale={1.6} waveColor={tokens["ink-4"]} enableMouseInteraction={false} clickRipple={false} />  // divider band, ~10rem tall
```

Performance: cheap. The noise is computed at 1 / `pixelSize` resolution, then expanded. Does not work: the `palette`
prop draws opaque pixels (no transparency) and invites multi-hue ramps; avoid it. There is no `opacity` prop; use an
`opacity-*` class on the wrapper.

## Threads

`import Threads from "@/components/vendor/reactbits/Threads"`

A bundle of fine threads that frays apart as it crosses the band. In this product: a hero candidate; in its
masthead setting a quiet band behind a page title.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | accent (console) / ink (paper) | CSS colour or `[r, g, b]` 0..1 |
| `accentColor` | same as `color` | colour of the last thread; threads blend from `color` to it |
| `opacity` | 1 (console) / 0.55 (paper) | |
| `lineCount` | 90 | 1 to 400 |
| `amplitude`, `distance`, `angle` | 1.7, 0.4, 25 | wave height, spread of the bundle, rotation in degrees |
| `fade` | 0 | 0..1 soft fade at all four edges; use it instead of a mask |
| `enableMouseInteraction`, `parting` | false, 0 | `parting` (0..1) makes threads part around the cursor |
| `paused` | false | freezes the animation |

```tsx
<Threads />
<Threads color={tokens["ink-4"]} accentColor={tokens.accent} lineCount={48} amplitude={1.1} angle={8} fade={0.35} />  // masthead
```

Performance: cheap (instanced strips, render target capped at 1920 px). Note: the default bunches the threads into a
solid ribbon near the top edge; the masthead settings above avoid it. No `lightMode`; on paper it relies on a dark
colour plus `opacity`.

## LineWaves

`import LineWaves from "@/components/vendor/reactbits/LineWaves"`

Fine parallel lines that flow while a band of light drifts through them. In this product: mastheads and wide empty
bands; with `rotation={0}` it reads as ruled ledger lines.

| Prop | Default | Notes |
| --- | --- | --- |
| `color1`, `color2`, `color3` | accent ×3 (console) / ink ×3 (paper) | keep all three the same token |
| `opacity` | 1 (console) / 0.6 (paper) | lower it in the console for a masthead (0.5 to 0.7) |
| `lineCount`, `lineWidth` | 72, 1.3 | |
| `rotation` | -33 | degrees; `0` = level ledger lines |
| `highlight`, `highlightWidth` | 1, 1 | strength and width of the band of light |
| `edgeFade` | 0 | 0..1 fade at the edges |
| `enableMouseInteraction`, `clickRipple` | true, true | |
| `maxDevicePixelRatio` | 2 | |

```tsx
<LineWaves />
<LineWaves rotation={0} lineCount={36} warpIntensity={0.6} highlightWidth={1.6} />                                // ledger lines
<LineWaves lineCount={44} glow={0.2} edgeFade={0.7} enableMouseInteraction={false} clickRipple={false} />         // quiet
```

Performance: one full-screen pass with a 2.4 MP pixel budget; cheap. Note: unmasked and full-bleed in the console
theme the lit band is a wide lime stripe; pair it with the scrim or `opacity`.

## Scanner

`import Scanner from "@/components/vendor/reactbits/Scanner"`

Interference lines swept by a scan beam, with a CRT finish. In this product: behind the document that Document
Intelligence is reading (upload, extraction, evidence views).

| Prop | Default | Notes |
| --- | --- | --- |
| `color1` / `color2` / `color3` | ink-3 / accent / ink | resting lines / lines the beam has lit / beam head |
| `scanDirection` | `"vertical"` | `"vertical"`, `"horizontal"`, `"diagonal"` |
| `sweepSpeed`, `sweepWidth`, `trail` | 0.25, 1.6, 0.5 | beam pace, spacing, afterglow |
| `bandDensity`, `ripple` | 11, 0.22 | line count and how wavy they are |
| `scanline`, `grain` | true, true | CRT finish; turn both off on paper if it looks dirty |
| `clickEffect` | `"ping"` | `"none"` behind interactive content |
| `mouseInteraction` | true | lens around the cursor |
| `colorSpread` | 0 | leave at 0: anything above splits each line into red / blue fringes |

```tsx
<div className="relative">
  <div className="absolute inset-0"><Scanner clickEffect="none" /></div>
  <div className="relative z-10">{/* the document card */}</div>
</div>
<Scanner scanline={false} grain={false} glow={0.3} ripple={0.08} mouseInteraction={false} clickEffect="none" />   // quiet
```

Performance: one full-screen pass, DPR capped at 2; cheap. It only makes sense while something is being read: mount
it for the reading state and unmount it when extraction is done.

## Radar

`import Radar from "@/components/vendor/reactbits/Radar"`

A radar scope: sweep, phosphor afterglow, contacts that light up as the sweep passes. In this product: AI Workforce
(watching for exceptions), next to the list of the seven bots.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | accent | sweep, afterglow, contacts |
| `mode` | `"sweep"` | `"pulse"` = expanding ring |
| `speed`, `trail` | 1, 0.35 | negative speed sweeps the other way |
| `targets`, `clutter` | 6, 0.35 | moving contacts (0..16) and speckle. They are decorative, not data |
| `scale`, `centerX`, `centerY` | 0.9, 0.5, 0.5 | fit and position inside the box |
| `tilt` | 0 | 0..80 degrees, lays the scope down |
| `ringCount`, `spokeCount`, `ticks` | 6, 12, true | grid |
| `fade`, `opacity` | 0, 1 | edge fade, overall strength |
| `mouseInteraction` | true | the cursor becomes a contact |
| `paused` | false | |

```tsx
<Radar />
<Radar mode="pulse" targets={4} clutter={0.15} />
<Radar tilt={58} scale={1.25} centerY={0.6} ringCount={8} ticks={false} fade={0.3} />
```

Performance: medium (scene pass, instanced sprites, five bloom levels on float targets). Notes: the grid lines are a
fixed neutral inside the shader, not a token (near-white in the console, dark grey on paper); on paper the accent
comes out slightly darker than the token because the light mode tone-maps to ink. The contacts are random: do not
present them as real exceptions. Under reduced motion it shows a frozen sweep with its afterglow.

## GradientASCII

`import GradientASCII from "@/components/vendor/reactbits/GradientASCII"`

Soft glows drawn in monospace characters that scramble under the cursor. In this product: a hero candidate, best
with ledger characters.

| Prop | Default | Notes |
| --- | --- | --- |
| `colors` | console: accent → leaf; paper: accent → accent-fg | 2 to 8 CSS colours, outer edge first. One hue only |
| `shape` | `"horizon"` | `"horizon"`, `"pinch"`, `"rise"`, `"eclipse"` |
| `characters` | `" =+xX0S8#@"` | light to heavy. Ledger sets: `" .:-=+*$#"`, `" 0123456789$"` |
| `cellSize` | 18 | glyph height in CSS px, 6 to 64 |
| `gradientOpacity` | 0.35 | strength of the colour wash behind the glyphs; 0.15 for glyphs only |
| `glow`, `grain`, `flicker` | 0.2, 0.08, 0.2 | |
| `clickEffect` | `"wave"` | `"wave"`, `"burst"`, `"none"` |
| `mouseInteraction` | true | characters scramble along the cursor trail |
| `fontFamily` | the app mono face | read from `--font-geist-mono` |

```tsx
<GradientASCII shape="rise" characters=" .:-=+*$#" cellSize={14} />
<GradientASCII shape="pinch" characters=" 0123456789$" cellSize={16} glow={0.1} />
```

Performance: medium (half-resolution field, quarter-resolution blurred halo, composite). Notes: `"horizon"` fills the
top half with the heaviest glyphs (a wall of `@`); `"rise"` and `"pinch"` leave room for a headline. The glyph atlas
is rebuilt once the mono font has loaded, so the very first frames may use the system mono face.

---

## Which one for the landing hero (console theme)

**Topography.** Reasons, after looking at all seven on the console canvas at hero size:

1. It is the only one that says something about the product: contour lines read as tree rings and as ruled ledger
   lines, which is the name on the page.
2. It carries the signal colour as thin lines. Lime stays a signal; Dither, LineWaves and GradientASCII put large
   areas of lime behind the headline and have to be dimmed before they stop competing with it.
3. It has depth (fog, focus, lit ridges), so it holds a large empty area without looking like a pattern fill, and
   the headline sits cleanly on it with the left-to-right canvas scrim.
4. Its interaction is quiet and physical: terrain lifts under the cursor, a click sends one ring outward.

Suggested hero setting: `<Topography dpr={1.5} />` under the scrim shown at the top; `tilt={90}` if the hero should
read as a flat map. Cost is the trade-off: it is the heaviest of the set, so it is the one background on that page.

Runner-up: `GradientASCII shape="rise"` with ledger characters, if the hero should feel typographic rather than
spatial. Threads (masthead setting) and LineWaves (`rotation={0}`) are better as quiet page mastheads than as a hero.

## Changed from the upstream source

Every file lists its changes in the header comment. In short: token defaults instead of library brand colours
(purple, pink, blue, green literals removed), theme-driven `lightMode`, `pointer-events-none`, the CSS fallback hook,
ref sync moved into an effect for the React hooks lint rules, named exports. Component-specific: Scanner
`colorSpread` 0.7 → 0; Dither `backgroundColor` black → transparent; GradientASCII `gradientOpacity` 0.9 → 0.35 and
the font read from the CSS variable; LineWaves light-mode shader draws the colour it is given; Radar rolls the
simulation forward for the reduced-motion frame; Threads and LineWaves release their WebGL context on unmount.
Nothing in the sources loaded remote assets, made network requests or used eval, so nothing had to be removed.
