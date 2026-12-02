# React Bits backgrounds, set 2

Nine WebGL2 background layers vendored from React Bits (https://reactbits.dev, MIT + Commons Clause: fine inside the app, not to be redistributed as a library).

- Files: `frontend/src/components/vendor/reactbits/<Name>.tsx` (named export and default export)
- Shared glue: `frontend/src/components/vendor/reactbits/_background-support.ts`
- Live reference: `/design/vendor/rb-backgrounds-2` (picker, both themes, "Theme defaults", "Simulate no WebGL2", "Swap themes")
- No dependencies beyond React: every component is raw WebGL2. No global CSS was added.

## Which one, where

| Component | Console | Paper | Verdict |
| --- | --- | --- | --- |
| DotField | yes | yes | Use. Empty states and landing sections. |
| DotGrid | yes | yes | Use. Portal chooser backdrop. |
| CursorGrid | yes | yes | Use. Page mastheads. Cheapest of the set. |
| Grainient | ok (quiet olive panel) | yes, made for it | Use on paper for the client home masthead. |
| DarkVeil | yes | too faint to matter | Use as the console hero. Skip on paper. |
| LightRays | yes | nearly invisible | Use as the landing hero from the top. Skip on paper. |
| SoftAurora | yes, at `brightness` 0.45 or less | acceptable, but the lime band reads as highlighter | Console only in practice. On paper use Grainient. |
| FaultyTerminal | yes, dim, behind one block | no | Console only, one placement, never at default intensity. |
| PixelBlast | only in the lower part of a hero | no: grey dither behind text looks like print noise | Weakest of the set. If one is dropped, drop this one. |

Pick one hero treatment (DarkVeil or LightRays). Do not stack two backgrounds in one viewport.

## Rules that apply to all nine

- **Layout.** Each fills its parent. Give the parent `relative overflow-hidden`, pass `className="absolute inset-0"`, and put content in a sibling with `relative`. `className` is merged with tailwind-merge, so `absolute` replaces the built-in `relative`.
- **Pointer.** The root is `pointer-events-none`. The effects listen on `window`, so they still react while buttons on top stay clickable. They also react when something else covers them (a modal, a drawer).
- **Colour.** Defaults come from the tokens through `useTokenColors()` and follow the nearest `<ThemeScope>`; changing the theme re-colours a mounted background in place. Override props take any concrete CSS colour (`#rrggbb`, `rgb(...)`). For a token, pass a value from `useTokenColors()`. A `var(--accent)` string does **not** work: canvas cannot resolve it.
- **`lightMode`.** Defaults to `true` in paper and `false` in console. Leave it alone.
- **Reduced motion.** Nothing moves on its own: a static frame, no intro, no ripples, pulses or swirls. Direct pointer feedback still answers in DotField (lens), DotGrid (tint near the pointer), CursorGrid (cells), FaultyTerminal and PixelBlast (hover glow). The media query is read once at mount.
- **Pausing.** No frames are requested while the layer is off screen or the tab is hidden. DotField, DotGrid and CursorGrid also sleep while the pointer is still.
- **WebGL budget.** One context per instance. Keep it to one per view, three per page at the very most, and never inside a list or a card grid. Past the browser limit (about 16 in Chrome, fewer in Safari) the oldest context is dropped.
- **No WebGL2.** If the context or shaders are unavailable, or the context is lost, the root gets `data-gl="off"` and shows a static CSS background in the same colours. DotField, SoftAurora and LightRays rebuild after a lost context; the other six keep the CSS fallback until they remount.
- **Softening.** Use the mask utilities on `className`: `mask-radial`, `mask-fade-t`, `mask-fade-b`, `mask-fade-x`.
- **Text on top.** Body text needs a surface (`bg-surface/80`) or a quiet region of the effect. Headlines are fine directly on DotField, DotGrid, CursorGrid, Grainient and LightRays.

```tsx
<section className="relative overflow-hidden">
  <DotField className="absolute inset-0 mask-radial" />
  <div className="relative">...</div>
</section>
```

---

## DotField

`import { DotField } from "@/components/vendor/reactbits/DotField";`

A field of small dots; a lens bulges them around the pointer. For empty-state backdrops and landing sections.

| Prop | Default | Notes |
| --- | --- | --- |
| `gradientFrom` / `gradientTo` | ink-4 / accent | Dots grade from one to the other along `gradientAngle` (135). |
| `glowColor` | ink (console), accent (paper) | Colour dots take under the lens. |
| `dotRadius`, `dotSpacing` | 1.5, 14 | 1.2 and 15 is the quiet setting. |
| `baseOpacity` | 0.55 | 0.4 to 0.5 behind text. |
| `cursorRadius`, `bulgeStrength`, `glowRadius` | 240, 0.6, 160 | Lens size and strength. |
| `interactive`, `holdToZoom` | true, true | `holdToZoom` reacts to any press inside the bounds; set `false` over forms. |
| `waveAmplitude`, `sparkle` | 0, false | Both make it animate continuously. Leave off. |
| `pattern` | `"grid"` | `"hex"`, `"spiral"`, `"scatter"`. |

```tsx
<DotField className="absolute inset-0 mask-radial" dotRadius={1.2} dotSpacing={15} baseOpacity={0.5} cursorRadius={200} glowRadius={130} />
```

Performance: instanced quads, capped at 120k dots and 9 MP. Draws only while the lens is moving; idle cost is zero.
Watch for: dots run under centred copy. Keep `baseOpacity` at 0.5 or less, or put the copy on a surface.

## DotGrid

`import { DotGrid } from "@/components/vendor/reactbits/DotGrid";`

A spring-loaded dot grid: a fast pointer drags the dots, a click sends a shock wave. For the portal chooser.

| Prop | Default | Notes |
| --- | --- | --- |
| `baseColor` | shade between canvas and ink-4 | Resting dots. |
| `activeColor` | accent | Dots in motion or near the pointer. |
| `dotSize`, `gap` | 5, 18 | 3 and 20 is the quiet setting. |
| `proximity`, `strength` | 140, 1 | Reach and force of the drag. |
| `shockRadius`, `shockStrength`, `clickShock` | 320, 5, true | 3 is enough. `clickShock={false}` over dense UI. |
| `fade` | 0 | 0.4 to 0.6 fades the grid towards the edges. |
| `glow`, `swell`, `stretch` | 0.5, 0.8, 0.5 | Lower `glow` to 0.3 on paper. |
| `paused` | false | Freezes the simulation. |

```tsx
<DotGrid className="absolute inset-0" dotSize={3} gap={20} proximity={120} shockStrength={3} glow={0.3} fade={0.5} />
```

Performance: the spring simulation runs on the CPU for every dot, up to 24 sub-steps a frame, only while something is moving. Keep the cell (`dotSize + gap`) at 20px or more on full-width sections; a 6px gap full screen is tens of thousands of dots.
Watch for: no `lightMode` prop, the two colours are all there is.

## FaultyTerminal

`import { FaultyTerminal } from "@/components/vendor/reactbits/FaultyTerminal";`

Flickering CRT glyphs. Console theme only, very dim, behind the "how Grok Bot runs a workflow" block.

| Prop | Default | Notes |
| --- | --- | --- |
| `tint` | accent | Phosphor colour. |
| `brightness` | 1 | **0.25 to 0.35** behind content. 1 is unusable behind text. |
| `glyphs` | `"blocks"` | Use `"characters"` (hex-like glyphs). `"dots"` also exists. |
| `scale`, `gridMul`, `digitSize` | 1, [2, 1], 1.5 | `scale` 1.4 gives smaller glyphs. |
| `timeScale` | 0.3 | 0.2 is calm. `pause` freezes it. |
| `glitchAmount`, `flickerAmount` | 1, 1 | 0.5 and 0.4. |
| `curvature` | 0.2 | 0 behind flat UI. |
| `vignette` | 0.25 | 0.7 fades the edges into the canvas. |
| `mouseReact`, `mouseStrength` | true, 0.2 | 0.1 behind content. |
| `clickEffect` | `"none"` (library: `"glitch"`) | Leave at `"none"`: both effects split the colour channels. |
| `chromaticAberration` | 0 | Leave at 0 for the same reason. |
| `dpr` | device, max 2 | Pass `1` on large areas. |

```tsx
<FaultyTerminal className="absolute inset-0" glyphs="characters" brightness={0.32} scale={1.4} timeScale={0.2}
  glitchAmount={0.5} flickerAmount={0.4} curvature={0} vignette={0.7} mouseStrength={0.1} />
```

Performance: the heaviest of the set per pixel (two passes, nine glyph samples per pixel) and it animates continuously. One instance, a contained block, `dpr={1}` if it is wider than about 900px.
Does not work: on paper it renders as pale green glyphs that look like a print error. Do not use it there.

## DarkVeil

`import { DarkVeil } from "@/components/vendor/reactbits/DarkVeil";`

A slow, silky veil of light. Console hero candidate.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | accent | One colour only. |
| `brightness` | 1 | 0.7 to 0.8 under a headline. |
| `speed` | 0.5 | 0.3 is calm. `paused` freezes it. |
| `glow`, `sheen`, `grain` | 0.4, 0, 0.03 | `glow` 0.3. |
| `fade` | 0 | 0.3 fades the edges so the veil does not hit the section border. |
| `variation` | 0 | Any number gives a different veil shape. Fix it so the hero is the same on every load. |
| `mouseInteraction`, `mouseStrength` | true, 1 | 0.5. |
| `quality`, `dpr` | 0.5, device max 2 | Leave `quality`; pass `dpr={1}` on a full-bleed hero. |

```tsx
<DarkVeil className="absolute inset-0" brightness={0.75} speed={0.3} glow={0.3} fade={0.3} mouseStrength={0.5} />
```

Performance: evaluates a small neural field at half resolution (capped at 0.9 MP) and builds mipmaps every frame, continuously. Fine for one hero; not for a page that also runs another shader.
Watch for: the veil crosses the middle of the stage, so body copy under the headline can land on a bright streak. Check the actual hero with `variation` fixed.

## PixelBlast

`import { PixelBlast } from "@/components/vendor/reactbits/PixelBlast";`

Dithered pixel clouds that drift; hovering reveals more, a click ripples. Hero candidate, console only.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | ink-3 | Thin parts of the cloud. |
| `accentColor` | accent (or `color` when only `color` is set) | Dense parts and the hover brush. |
| `variant` | `"square"` | Also circle, triangle, diamond, cross, ring. Stay with square. |
| `pixelSize` | 3 | 3 to 4. |
| `patternDensity`, `patternScale` | 1, 2 | 0.85 thins the cloud. |
| `speed`, `drift`, `twinkle` | 0.5, 0.2, 0.25 | 0.3, default, 0.15. |
| `glow` | 0.4 | 0.25. |
| `edgeFade` | 0.5 | 0.3 with a mask on top. |
| `hoverEffect` | `"reveal"` | `"none"` if the hero has a form. |
| `enableRipples` | true | Click ripples. |
| `transparent` | true | Leave on: `false` paints pure black or white, not the canvas token. |

```tsx
<PixelBlast className="absolute inset-0 mask-fade-t" pixelSize={3} patternDensity={0.85} speed={0.3} glow={0.25} twinkle={0.15} edgeFade={0.3} />
```

Performance: a low-resolution cell pass plus one full-resolution pass, continuous while `speed`, `drift` or `twinkle` are non-zero.
Does not work: on paper. Also poor directly behind body text in either theme; keep it to the lower part of a hero with `mask-fade-t`.

## SoftAurora

`import { SoftAurora } from "@/components/vendor/reactbits/SoftAurora";`

A soft horizontal band of light. Recoloured to accent + leaf; the rainbow spectrum is off by default.

| Prop | Default | Notes |
| --- | --- | --- |
| `color1` / `color2` | accent / leaf | The same lime on console; evergreen + lime on paper. |
| `brightness` | 1 | **0.4** in the product. 1 is a neon bar. |
| `bandSpread` | 1 | 0.7 is wider and softer. |
| `bandHeight` | 0.5 | 0 is the bottom, 1 the top. |
| `noiseAmplitude`, `layerOffset` | 1, 0 | 1.4 and 0.6 separate the two layers. |
| `speed` | 0.6 | 0.35. |
| `spectrum` | 0 (library: 1) | Leave at 0. Above 0 it drifts into pink and blue. |
| `enableMouseInteraction`, `mouseInfluence`, `clickPulse` | true, 0.25, true | 0.15. |
| `tilt` | 0 | Degrees. |

```tsx
<SoftAurora className="absolute inset-0" brightness={0.4} bandSpread={0.7} noiseAmplitude={1.4} layerOffset={0.6} speed={0.35} bandHeight={0.64} mouseInfluence={0.15} />
```

Performance: renders at 0.5 to 1 times CSS resolution, never at device pixel ratio. Cheap, but continuous while `speed` is above 0.

## Grainient

`import { Grainient } from "@/components/vendor/reactbits/Grainient";`

A slowly flowing gradient with film grain. For the client home masthead on paper.

| Prop | Default | Notes |
| --- | --- | --- |
| `colors` | canvas, then canvas tinted 7%, 16%, 30% towards accent | 2 to 8 stops. The default is the soft evergreen-to-paper ramp; in console it becomes canvas to dark olive. |
| `type`, `angle` | `"linear"`, 55 | `"radial"` puts the last stop in the centre. |
| `speed`, `flow` | 1, 0.8 | `speed` 0.5. |
| `grainAmount`, `grainSize`, `grainAnimated` | 0.08, 1.2, true | 0.05. `grainAnimated={false}` plus `speed={0}` is fully static. |
| `silk` | 0.35 | 0.2. |
| `interactive`, `clickSwirl` | true, true | **Both `false` in the product**: stirring the masthead with the pointer is a toy. |
| `lightMode` | false for the token ramp | Only relevant with your own dark ramp on paper. |

```tsx
<Grainient className="absolute inset-0" speed={0.5} grainAmount={0.05} silk={0.2} interactive={false} clickSwirl={false} />
```

Performance: gradient at half resolution plus a grain pass, continuous (grain at 24 fps).
Watch for: it is opaque. It paints its own background, so it cannot sit over content, and rounded corners need `overflow-hidden` on the parent. A CSS gradient of the same ramp is always painted behind the canvas.

## CursorGrid

`import { CursorGrid } from "@/components/vendor/reactbits/CursorGrid";`

A hairline grid whose cells light up behind the pointer and fade. For console page mastheads; works on paper too.

| Prop | Default | Notes |
| --- | --- | --- |
| `color` | accent | Lit cells. |
| `gridColor` | ink | Resting lines, drawn at `gridOpacity`. |
| `cellSize` | 60 | 44 matches the kit's rhythm. |
| `radius`, `falloff`, `highlight` | 140, `"smooth"`, `"area"` | `highlight="cell"` lights one cell at a time. |
| `gridOpacity`, `fillOpacity`, `maxOpacity` | 0.08, 0.06, 1 | 0.07, 0.05, 0.7. |
| `holdTime`, `fadeDuration` | 400, 800 ms | 250, 700. |
| `gridStyle` | `"lines"` | `"dashed"`, `"dots"`, `"crosses"`. |
| `edgeFade` | 0.2 | 0.25. |
| `clickPulse` | true | A ring through the grid on click. |
| `ambient` | 0 | Random twinkle. Keeps it animating forever; leave at 0. |
| `children` | none | Rendered above the grid in a `pointer-events-auto` wrapper. |

```tsx
<CursorGrid className="absolute inset-0" cellSize={44} radius={110} gridOpacity={0.07} fillOpacity={0.05} maxOpacity={0.7} holdTime={250} fadeDuration={700} edgeFade={0.25} />
```

Performance: one cheap pass, and it sleeps unless the pointer moved in the last second. Safe on every console page.

## LightRays

`import { LightRays } from "@/components/vendor/reactbits/LightRays";`

Volumetric rays from an edge. Landing hero candidate, from the top, console theme.

| Prop | Default | Notes |
| --- | --- | --- |
| `raysColor` | accent | For neutral light pass `useTokenColors().ink`. |
| `raysOrigin` | `"top-center"` | Also top-left, top-right, left, right, bottom-*. |
| `lightSpread`, `rayLength`, `fadeDistance` | 0.5, 3, 1 | 0.8 and 1.5 keep the rays in the top third. |
| `intensity` | 1 | 0.75. |
| `rayDensity`, `raySharpness` | 1, 0.35 | |
| `glow`, `haze` | 0.6, 0.25 | `haze` 0.3. |
| `atmosphere` | 0 (library: 1) | Leave at 0. Above 0 it grades towards warm white and blue. |
| `raysSpeed` | 1 | 0 is a static beam. |
| `followMouse`, `mouseInfluence`, `cursorShadow`, `clickPulse` | true, 0.1, true, true | `mouseInfluence` 0.06. |
| `tilt` | 0 | Degrees. |

```tsx
<LightRays className="absolute inset-0" raysOrigin="top-center" lightSpread={0.8} rayLength={1.5} intensity={0.75} haze={0.3} mouseInfluence={0.06} />
```

Performance: one pass, capped at 2.4 MP and usually rendered below device resolution. Continuous while `raysSpeed` is above 0.

---

## Known limits

- `var(--token)` strings are not accepted as colours (see Colour above).
- `prefers-reduced-motion` is read at mount; toggling the OS setting needs a remount to take effect.
- Six of the nine do not rebuild after a lost WebGL context (they show the CSS fallback until remounted).
- The effects react to the pointer anywhere inside their bounds, including over content and under overlays. Turn the pointer props off where that is distracting.
- Library default intensities are tuned for a demo page. Start from the examples above, not from a bare `<Name />`.
