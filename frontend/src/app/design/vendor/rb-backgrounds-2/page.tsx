"use client";

/**
 * Vendor reference: React Bits WebGL backgrounds, set 2. Not linked from the product navigation.
 * One background is mounted at a time, once per theme, because browsers only allow a handful of WebGL contexts.
 * Usage notes: docs/vendor/reactbits-backgrounds-2.md
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, CircleDashed, Inbox, Loader } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import { CursorGrid } from "@/components/vendor/reactbits/CursorGrid";
import { DarkVeil } from "@/components/vendor/reactbits/DarkVeil";
import { DotField } from "@/components/vendor/reactbits/DotField";
import { DotGrid } from "@/components/vendor/reactbits/DotGrid";
import { FaultyTerminal } from "@/components/vendor/reactbits/FaultyTerminal";
import { Grainient } from "@/components/vendor/reactbits/Grainient";
import { LightRays } from "@/components/vendor/reactbits/LightRays";
import { PixelBlast } from "@/components/vendor/reactbits/PixelBlast";
import { SoftAurora } from "@/components/vendor/reactbits/SoftAurora";

type Preset = "placement" | "defaults";

interface Entry {
  id: string;
  /** where it goes in the product */
  placement: string;
  /** which theme it is meant for */
  fit: string;
  hint: string;
  /** props of the placement preset, as you would write them */
  props: string;
  background: (preset: Preset) => ReactNode;
  content: (theme: ThemeName) => ReactNode;
}

const LAYER = "absolute inset-0";

function Hero({ eyebrow, title, accent, body, cta }: { eyebrow: string; title: string; accent: string; body: string; cta: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-10 text-center">
      <p className="ui-label">{eyebrow}</p>
      <h2 className="mt-4 font-display text-6xl leading-[0.95] tracking-tight text-ink">
        {title} <span className="italic text-accent-fg">{accent}</span>
      </h2>
      <p className="mt-4 max-w-sm text-sm text-ink-2">{body}</p>
      <div className="pointer-events-auto mt-6 flex items-center gap-2">
        <Button iconRight={<ArrowRight />}>{cta}</Button>
        <Button variant="ghost">See a workflow run</Button>
      </div>
    </div>
  );
}

function Masthead({ eyebrow, title, sub, stats }: { eyebrow: string; title: string; sub: string; stats: [string, string, string][] }) {
  return (
    <div className="flex h-full flex-col justify-between p-8">
      <div>
        <p className="ui-label">{eyebrow}</p>
        <h2 className="ui-title mt-2 text-[calc(1.75rem*var(--title-scale))]">{title}</h2>
        <p className="mt-2 max-w-md text-sm text-ink-2">{sub}</p>
      </div>
      <div className="grid grid-cols-3 divide-x divide-line rounded-[var(--r-card)] border border-line bg-surface/90 shadow-card backdrop-blur-sm">
        {stats.map(([label, value, note]) => (
          <div key={label} className="p-4">
            <p className="ui-label">{label}</p>
            <p className="ui-figure mt-2 text-2xl">{value}</p>
            <p className="mt-1 text-xs text-ink-3">{note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const STEPS: { step: string; bot: string; state: "done" | "run" | "wait"; note: string }[] = [
  { step: "extract_invoice", bot: "Document Intelligence", state: "done", note: "INV-8841 · Great Lakes Restaurant Supply · $8,450.00" },
  { step: "categorize", bot: "Accounting", state: "done", note: "1500 Equipment · matched to PO-2291" },
  { step: "policy_check", bot: "Controller", state: "done", note: "POL-B1 capitalization threshold · class B" },
  { step: "execute_payment", bot: "Cash Operations", state: "run", note: "ACH-20261127-0071 · waiting on bank ack" },
  { step: "close_signoff", bot: "Controller", state: "wait", note: "November close · 3 of 5 checks" },
];

function WorkflowRun() {
  return (
    <div className="flex h-full flex-col justify-center p-8">
      <p className="ui-label">How Grok Bot runs a workflow · WF-2016</p>
      <ol className="mt-4 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface/80 backdrop-blur-[2px]">
        {STEPS.map((s) => (
          <li key={s.step} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
            <span className={s.state === "done" ? "text-ok-fg" : s.state === "run" ? "text-accent-fg" : "text-ink-4"}>
              {s.state === "done" ? <Check className="size-4" /> : s.state === "run" ? <Loader className="size-4" /> : <CircleDashed className="size-4" />}
            </span>
            <span className="ui-mono w-36 shrink-0 text-xs text-ink">{s.step}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-ink-3">{s.note}</span>
            <span className="ui-label shrink-0">{s.bot}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function PortalChooser({ theme }: { theme: ThemeName }) {
  const portals = [
    { label: "Client portal", name: "Maya Okafor", org: "Harbor & Vine Coffee Roasters", cta: "Enter as Maya" },
    { label: "Employee portal", name: "Daniel Reyes, CPA", org: "Arbor Ledger · 14 clients", cta: "Open Command Center" },
  ];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-8">
      <p className="ui-label">Choose a portal · {theme}</p>
      <div className="grid w-full max-w-xl grid-cols-2 gap-4">
        {portals.map((p) => (
          <div key={p.label} className="pointer-events-auto rounded-[var(--r-card)] border border-line bg-surface p-5 shadow-pop">
            <p className="ui-label">{p.label}</p>
            <p className="mt-3 text-base font-medium text-ink">{p.name}</p>
            <p className="text-xs text-ink-3">{p.org}</p>
            <Button size="sm" variant="secondary" className="mt-5" iconRight={<ArrowRight />}>
              {p.cta}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyQueue() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-[var(--r-ctl)] border border-line bg-surface text-ink-3 shadow-card">
        <Inbox className="size-5" />
      </span>
      <p className="mt-4 text-base font-medium text-ink">Nothing is waiting on you</p>
      <p className="mt-1 max-w-xs text-sm text-ink-3">When a bot reaches a judgment point it lands here. Seven bots are working 41 open items.</p>
    </div>
  );
}

function CloseBanner() {
  return (
    <div className="flex h-full flex-col justify-end p-8">
      <div className="flex items-end justify-between gap-6">
        <div>
          <p className="ui-label">Month-end close · November 2026</p>
          <h2 className="ui-title mt-2 text-[calc(1.75rem*var(--title-scale))]">Three checks from closed.</h2>
          <p className="mt-2 max-w-md text-sm text-ink-2">Bank and card accounts are reconciled. Controller is waiting on two accruals and one receipt.</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Badge tone="emerald" dot>
            82% reconciled
          </Badge>
          <Badge tone="amber" dot>
            2 accruals to review
          </Badge>
        </div>
      </div>
    </div>
  );
}

const ENTRIES: Entry[] = [
  {
    id: "DotField",
    placement: "Landing sections and empty-state backdrops",
    fit: "Both themes",
    hint: "Move the pointer across the stage: a lens follows it. Press and hold to zoom.",
    props: 'dotRadius={1.2} dotSpacing={15} baseOpacity={0.5} cursorRadius={200} glowRadius={130} className="mask-radial"',
    background: (preset) =>
      preset === "defaults" ? (
        <DotField className={LAYER} />
      ) : (
        <DotField className={`${LAYER} mask-radial`} dotRadius={1.2} dotSpacing={15} baseOpacity={0.5} cursorRadius={200} glowRadius={130} />
      ),
    content: () => <EmptyQueue />,
  },
  {
    id: "DotGrid",
    placement: "Portal chooser backdrop",
    fit: "Both themes",
    hint: "Sweep the pointer fast to drag the dots; click for a shock wave.",
    props: "dotSize={3} gap={20} proximity={120} shockStrength={3} glow={0.3} fade={0.5}",
    background: (preset) =>
      preset === "defaults" ? <DotGrid className={LAYER} /> : <DotGrid className={LAYER} dotSize={3} gap={20} proximity={120} shockStrength={3} glow={0.3} fade={0.5} />,
    content: (theme) => <PortalChooser theme={theme} />,
  },
  {
    id: "FaultyTerminal",
    placement: 'Behind the "how Grok Bot runs a workflow" block',
    fit: "Console only",
    hint: "Glyphs brighten near the pointer. Keep it this dim behind text.",
    props: 'glyphs="characters" brightness={0.32} scale={1.4} timeScale={0.2} glitchAmount={0.5} flickerAmount={0.4} curvature={0} vignette={0.7} mouseStrength={0.1} clickEffect="none"',
    background: (preset) =>
      preset === "defaults" ? (
        <FaultyTerminal className={LAYER} />
      ) : (
        <FaultyTerminal
          className={LAYER}
          glyphs="characters"
          brightness={0.32}
          scale={1.4}
          timeScale={0.2}
          glitchAmount={0.5}
          flickerAmount={0.4}
          curvature={0}
          vignette={0.7}
          mouseStrength={0.1}
          clickEffect="none"
        />
      ),
    content: () => <WorkflowRun />,
  },
  {
    id: "DarkVeil",
    placement: "Console hero candidate",
    fit: "Console",
    hint: "The veil drifts on its own and leans towards the pointer.",
    props: "brightness={0.75} speed={0.3} glow={0.3} fade={0.3} mouseStrength={0.5}",
    background: (preset) =>
      preset === "defaults" ? <DarkVeil className={LAYER} /> : <DarkVeil className={LAYER} brightness={0.75} speed={0.3} glow={0.3} fade={0.3} mouseStrength={0.5} />,
    content: () => (
      <Hero eyebrow="Arbor Ledger · AI-native accounting" title="Books that close" accent="themselves." body="Seven bots read every bill, post every entry and stop for you only at a judgment point." cta="Enter the console" />
    ),
  },
  {
    id: "PixelBlast",
    placement: "Hero candidate",
    fit: "Console, paper at low density",
    hint: "Hover to reveal more of the cloud; click for a ripple.",
    props: 'pixelSize={3} patternDensity={0.85} speed={0.3} glow={0.25} twinkle={0.15} edgeFade={0.3} className="mask-fade-t"',
    background: (preset) =>
      preset === "defaults" ? (
        <PixelBlast className={LAYER} />
      ) : (
        <PixelBlast className={`${LAYER} mask-fade-t`} pixelSize={3} patternDensity={0.85} speed={0.3} glow={0.25} twinkle={0.15} edgeFade={0.3} />
      ),
    content: () => (
      <Hero eyebrow="Seven bots · one ledger" title="Every bill read," accent="every entry posted." body="Document Intelligence, Accounting, Cash Operations and Controller hand work to each other. You see whose move it is." cta="Start a close" />
    ),
  },
  {
    id: "SoftAurora",
    placement: "Close banner, quiet section backdrops",
    fit: "Console",
    hint: "The band bends towards the pointer; click sends a pulse along it.",
    props: "brightness={0.4} bandSpread={0.7} noiseAmplitude={1.4} layerOffset={0.6} speed={0.35} bandHeight={0.64} mouseInfluence={0.15}",
    background: (preset) =>
      preset === "defaults" ? <SoftAurora className={LAYER} /> : <SoftAurora className={LAYER} brightness={0.4} bandSpread={0.7} noiseAmplitude={1.4} layerOffset={0.6} speed={0.35} bandHeight={0.64} mouseInfluence={0.15} />,
    content: () => <CloseBanner />,
  },
  {
    id: "Grainient",
    placement: "Client home masthead",
    fit: "Paper",
    hint: "The grain flows slowly. Stir and swirl are off in the placement preset.",
    props: "speed={0.5} grainAmount={0.05} silk={0.2} interactive={false} clickSwirl={false}",
    background: (preset) =>
      preset === "defaults" ? <Grainient className={LAYER} /> : <Grainient className={LAYER} speed={0.5} grainAmount={0.05} silk={0.2} interactive={false} clickSwirl={false} />,
    content: (theme) => (
      <Masthead
        eyebrow={theme === "paper" ? "Harbor & Vine Coffee Roasters" : "Client preview"}
        title="Good afternoon, Maya"
        sub="Two bills are ready for you to authorize. Everything else is being handled."
        stats={[
          ["Cash in the bank", "$74,783.03", "+$7.6k vs. 30 days ago"],
          ["Bills to pay", "$25,412.50", "Due in the next 7 days"],
          ["Waiting on you", "2", "Oldest 2h ago"],
        ]}
      />
    ),
  },
  {
    id: "CursorGrid",
    placement: "Console page mastheads",
    fit: "Console, paper",
    hint: "Cells light up behind the pointer and fade; click sends a ring through the grid.",
    props: "cellSize={44} radius={110} gridOpacity={0.07} fillOpacity={0.05} maxOpacity={0.7} holdTime={250} fadeDuration={700} edgeFade={0.25}",
    background: (preset) =>
      preset === "defaults" ? (
        <CursorGrid className={LAYER} />
      ) : (
        <CursorGrid className={LAYER} cellSize={44} radius={110} gridOpacity={0.07} fillOpacity={0.05} maxOpacity={0.7} holdTime={250} fadeDuration={700} edgeFade={0.25} />
      ),
    content: () => (
      <Masthead
        eyebrow="Employee portal"
        title="Command Center"
        sub="14 clients, 41 open workflows. Colour only says whose move it is."
        stats={[
          ["Decisions waiting", "3", "Oldest 2h ago"],
          ["Automation rate", "82%", "No human touch, last 30 days"],
          ["Blocked", "1", "Packline remit-to changed"],
        ]}
      />
    ),
  },
  {
    id: "LightRays",
    placement: "Landing hero, from the top",
    fit: "Console",
    hint: "The beam steers towards the pointer, which casts a soft shadow; click pulses the light.",
    props: 'raysOrigin="top-center" lightSpread={0.8} rayLength={1.5} intensity={0.75} haze={0.3} mouseInfluence={0.06}',
    background: (preset) =>
      preset === "defaults" ? (
        <LightRays className={LAYER} />
      ) : (
        <LightRays className={LAYER} raysOrigin="top-center" lightSpread={0.8} rayLength={1.5} intensity={0.75} haze={0.3} mouseInfluence={0.06} />
      ),
    content: () => (
      <Hero eyebrow="Arbor Ledger" title="Month-end, without" accent="the month-end." body="The close runs all month. By the last day there are three checks left, and you know which ones." cta="See the close" />
    ),
  },
];

function Stage({ theme, entry, preset, epoch }: { theme: ThemeName; entry: Entry; preset: Preset; epoch: number }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas p-8">
      <div className="mb-3 flex items-center justify-between">
        <p className="ui-label">
          Theme · {theme} · {entry.id}
        </p>
        <p className="ui-label">{preset === "defaults" ? "no props" : "placement preset"}</p>
      </div>
      <div data-stage={theme} className="relative h-[460px] overflow-hidden rounded-[var(--r-card)] border border-line bg-canvas">
        <div key={`${entry.id}-${preset}-${epoch}`} className="absolute inset-0">
          {entry.background(preset)}
        </div>
        <div className="pointer-events-none relative h-full select-none">{entry.content(theme)}</div>
      </div>
      <p className="ui-label mt-3">{entry.placement}</p>
      <p className="ui-mono mt-1 break-words text-xs text-ink-3">
        {"<"}
        {entry.id}
        {preset === "defaults" ? "" : ` ${entry.props}`}
        {" />"}
      </p>
    </ThemeScope>
  );
}

export default function ReactBitsBackgrounds2Page() {
  const [selected, setSelected] = useState(ENTRIES[0].id);
  const [preset, setPreset] = useState<Preset>("placement");
  const [noGl, setNoGl] = useState(false);
  const [epoch, setEpoch] = useState(0);
  // Swaps the theme of the two columns without remounting the backgrounds: each one must re-colour in place.
  const [swapped, setSwapped] = useState(false);
  const realGetContext = useRef<typeof HTMLCanvasElement.prototype.getContext | null>(null);
  const entry = ENTRIES.find((e) => e.id === selected) ?? ENTRIES[0];

  // Test bench only: makes canvases refuse WebGL2 so the CSS fallback of each background can be inspected.
  const toggleGl = () => {
    const proto = HTMLCanvasElement.prototype;
    if (!noGl) {
      const real = proto.getContext;
      realGetContext.current = real;
      proto.getContext = function (this: HTMLCanvasElement, kind: string, options?: unknown) {
        if (kind === "webgl2") return null;
        return (real as (this: HTMLCanvasElement, kind: string, options?: unknown) => RenderingContext | null).call(this, kind, options);
      } as typeof proto.getContext;
    } else if (realGetContext.current) {
      proto.getContext = realGetContext.current;
      realGetContext.current = null;
    }
    setNoGl(!noGl);
    setEpoch((value) => value + 1);
  };

  useEffect(
    () => () => {
      if (realGetContext.current) HTMLCanvasElement.prototype.getContext = realGetContext.current;
    },
    [],
  );

  return (
    <ThemeScope theme="console" root className="min-h-dvh bg-canvas">
      <header className="border-b border-line px-8 py-6">
        <p className="ui-label">Vendor · React Bits · rb-backgrounds-2</p>
        <h1 className="ui-title mt-2 text-2xl">WebGL backgrounds</h1>
        <p className="mt-1 max-w-3xl text-sm text-ink-2">
          Nine decorative layers, recoloured to the tokens. Each one is a WebGL context, so this page mounts only the selected background, once per theme. Every
          layer is pointer-events-none, pauses off screen and in a hidden tab, and holds a static frame under prefers-reduced-motion.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Background">
          {ENTRIES.map((e) => (
            <button
              key={e.id}
              type="button"
              role="tab"
              aria-selected={e.id === selected}
              data-pick={e.id}
              onClick={() => setSelected(e.id)}
              className={`ui-mono rounded-[var(--r-ctl)] border px-2.5 py-1.5 text-xs transition-colors ${
                e.id === selected ? "border-accent-line bg-accent-soft text-accent-fg" : "border-line text-ink-2 hover:bg-hover hover:text-ink"
              }`}
            >
              {e.id}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant={preset === "placement" ? "secondary" : "ghost"} data-preset="placement" aria-pressed={preset === "placement"} onClick={() => setPreset("placement")}>
              Placement preset
            </Button>
            <Button size="sm" variant={preset === "defaults" ? "secondary" : "ghost"} data-preset="defaults" aria-pressed={preset === "defaults"} onClick={() => setPreset("defaults")}>
              Theme defaults (no props)
            </Button>
            <Button size="sm" variant={noGl ? "secondary" : "ghost"} data-nogl aria-pressed={noGl} onClick={toggleGl}>
              Simulate no WebGL2
            </Button>
            <Button size="sm" variant={swapped ? "secondary" : "ghost"} data-swap aria-pressed={swapped} onClick={() => setSwapped(!swapped)}>
              Swap themes
            </Button>
          </div>
          <p className="text-xs text-ink-3">
            <span className="text-ink-2">{entry.fit}.</span> {entry.hint}
          </p>
        </div>
      </header>
      <div className="flex flex-col xl:flex-row">
        <Stage theme={swapped ? "console" : "paper"} entry={entry} preset={preset} epoch={epoch} />
        <Stage theme={swapped ? "paper" : "console"} entry={entry} preset={preset} epoch={epoch} />
      </div>
    </ThemeScope>
  );
}
