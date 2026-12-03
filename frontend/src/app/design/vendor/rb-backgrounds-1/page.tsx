"use client";

/**
 * Vendor test bench: React Bits backgrounds, set 1 (Topography, Dither, Threads, LineWaves, Scanner, Radar,
 * GradientASCII). Each one owns a WebGL2 context and browsers allow only a handful per page, so the picker mounts
 * exactly ONE component at a time, once per theme (two contexts). Not linked from the product navigation.
 * Usage reference: docs/vendor/reactbits-backgrounds-1.md
 */
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Check, FileText, ShieldAlert } from "lucide-react";
import { Badge, Button, Switch } from "@/components/ui";
import Dither from "@/components/vendor/reactbits/Dither";
import GradientASCII from "@/components/vendor/reactbits/GradientASCII";
import LineWaves from "@/components/vendor/reactbits/LineWaves";
import Radar from "@/components/vendor/reactbits/Radar";
import Scanner from "@/components/vendor/reactbits/Scanner";
import Threads from "@/components/vendor/reactbits/Threads";
import Topography from "@/components/vendor/reactbits/Topography";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import { useTokenColors } from "@/lib/theme-colors";

type SpecimenId = "topography" | "dither" | "threads" | "linewaves" | "scanner" | "radar" | "ascii";

interface Variant {
  id: string;
  label: string;
  /** the props that differ from the defaults, as an engineer would type them */
  props: string;
}

interface Specimen {
  id: SpecimenId;
  name: string;
  placement: string;
  variants: Variant[];
}

const SPECIMENS: Specimen[] = [
  {
    id: "topography",
    name: "Topography",
    placement: "Landing hero: contour lines as tree rings / ledger lines",
    variants: [
      { id: "default", label: "Default", props: "<Topography />" },
      { id: "rings", label: "Tree rings", props: '<Topography tilt={90} lineCount={30} speed={0.08} morph={0.35} depthOfField={0} glow={0.3} hoverEffect="trace" />' },
      { id: "quiet", label: "Quiet", props: "<Topography glow={0} depthOfField={0} speed={0.12} mouseInteraction={false} brightness={0.7} />" },
    ],
  },
  {
    id: "dither",
    name: "Dither",
    placement: "Hero candidate, section dividers",
    variants: [
      { id: "default", label: "Default", props: "<Dither />" },
      { id: "halftone", label: "Halftone", props: '<Dither ditherMode="halftone" pixelSize={3} colorNum={3} />' },
      { id: "divider", label: "Divider band", props: '<Dither ditherMode="lines" pixelSize={2} scale={1.6} waveColor={tokens["ink-4"]} enableMouseInteraction={false} clickRipple={false} />' },
    ],
  },
  {
    id: "threads",
    name: "Threads",
    placement: "Hero candidate; quiet band behind a page masthead",
    variants: [
      { id: "default", label: "Default", props: "<Threads />" },
      { id: "masthead", label: "Masthead", props: '<Threads color={tokens["ink-4"]} accentColor={tokens.accent} lineCount={48} amplitude={1.1} angle={8} fade={0.35} />' },
      { id: "parting", label: "Parting", props: "<Threads enableMouseInteraction parting={0.8} lineCount={120} thickness={0.4} />" },
    ],
  },
  {
    id: "linewaves",
    name: "LineWaves",
    placement: "Fine flowing lines with a band of light",
    variants: [
      { id: "default", label: "Default", props: "<LineWaves />" },
      { id: "quiet", label: "Quiet", props: "<LineWaves lineCount={44} glow={0.2} edgeFade={0.7} enableMouseInteraction={false} clickRipple={false} />" },
      { id: "level", label: "Level", props: "<LineWaves rotation={0} lineCount={36} warpIntensity={0.6} highlightWidth={1.6} />" },
    ],
  },
  {
    id: "scanner",
    name: "Scanner",
    placement: "Behind the document that Document Intelligence is reading",
    variants: [
      { id: "default", label: "Default", props: "<Scanner />" },
      { id: "horizontal", label: "Horizontal", props: '<Scanner scanDirection="horizontal" bandDensity={16} sweepSpeed={0.18} />' },
      { id: "quiet", label: "Quiet", props: '<Scanner scanline={false} grain={false} glow={0.3} ripple={0.08} mouseInteraction={false} clickEffect="none" />' },
    ],
  },
  {
    id: "radar",
    name: "Radar",
    placement: "AI Workforce: watching for exceptions",
    variants: [
      { id: "default", label: "Default", props: "<Radar />" },
      { id: "pulse", label: "Pulse", props: '<Radar mode="pulse" targets={4} clutter={0.15} />' },
      { id: "tilted", label: "Tilted", props: "<Radar tilt={58} scale={1.25} centerY={0.6} ringCount={8} ticks={false} fade={0.3} />" },
    ],
  },
  {
    id: "ascii",
    name: "GradientASCII",
    placement: "Hero candidate: glows drawn in ledger characters",
    variants: [
      { id: "default", label: "Horizon", props: "<GradientASCII />" },
      { id: "rise", label: "Rise", props: '<GradientASCII shape="rise" characters=" .:-=+*$#" cellSize={14} />' },
      { id: "pinch", label: "Pinch", props: '<GradientASCII shape="pinch" characters=" 0123456789$" cellSize={16} glow={0.1} />' },
      { id: "eclipse", label: "Eclipse", props: '<GradientASCII shape="eclipse" gradientOpacity={0.15} />' },
    ],
  },
];

/* ─────────────────────────── WebGL2 kill switch (tests the CSS fallback) ─────────────────────────── */

let nativeGetContext: typeof HTMLCanvasElement.prototype.getContext | null = null;

/** Makes canvas.getContext("webgl2") return null, as it does in a browser without WebGL2. Test bench only. */
function setWebgl2Blocked(blocked: boolean) {
  const proto = HTMLCanvasElement.prototype;
  if (blocked && !nativeGetContext) {
    const native = proto.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown;
    nativeGetContext = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === "webgl2" ? null : native.call(this, type, ...rest);
    } as typeof proto.getContext;
  } else if (!blocked && nativeGetContext) {
    proto.getContext = nativeGetContext;
    nativeGetContext = null;
  }
}

/* ─────────────────────────── the backgrounds ─────────────────────────── */

/** Renders the selected background. Lives inside a <ThemeScope>, so token overrides follow the theme. */
function Backdrop({ id, variant }: { id: SpecimenId; variant: string }) {
  const tokens = useTokenColors();
  const key = `${id}/${variant}`;
  switch (key) {
    case "topography/default":
      return <Topography />;
    case "topography/rings":
      return <Topography tilt={90} lineCount={30} speed={0.08} morph={0.35} depthOfField={0} glow={0.3} hoverEffect="trace" />;
    case "topography/quiet":
      return <Topography glow={0} depthOfField={0} speed={0.12} mouseInteraction={false} brightness={0.7} />;

    case "dither/default":
      return <Dither />;
    case "dither/halftone":
      return <Dither ditherMode="halftone" pixelSize={3} colorNum={3} />;
    case "dither/divider":
      return <Dither ditherMode="lines" pixelSize={2} scale={1.6} waveColor={tokens["ink-4"]} enableMouseInteraction={false} clickRipple={false} />;

    case "threads/default":
      return <Threads />;
    case "threads/masthead":
      return <Threads color={tokens["ink-4"]} accentColor={tokens.accent} lineCount={48} amplitude={1.1} angle={8} fade={0.35} />;
    case "threads/parting":
      return <Threads enableMouseInteraction parting={0.8} lineCount={120} thickness={0.4} />;

    case "linewaves/default":
      return <LineWaves />;
    case "linewaves/quiet":
      return <LineWaves lineCount={44} glow={0.2} edgeFade={0.7} enableMouseInteraction={false} clickRipple={false} />;
    case "linewaves/level":
      return <LineWaves rotation={0} lineCount={36} warpIntensity={0.6} highlightWidth={1.6} />;

    case "scanner/default":
      return <Scanner />;
    case "scanner/horizontal":
      return <Scanner scanDirection="horizontal" bandDensity={16} sweepSpeed={0.18} />;
    case "scanner/quiet":
      return <Scanner scanline={false} grain={false} glow={0.3} ripple={0.08} mouseInteraction={false} clickEffect="none" />;

    case "radar/default":
      return <Radar />;
    case "radar/pulse":
      return <Radar mode="pulse" targets={4} clutter={0.15} />;
    case "radar/tilted":
      return <Radar tilt={58} scale={1.25} centerY={0.6} ringCount={8} ticks={false} fade={0.3} />;

    case "ascii/default":
      return <GradientASCII />;
    case "ascii/rise":
      return <GradientASCII shape="rise" characters=" .:-=+*$#" cellSize={14} />;
    case "ascii/pinch":
      return <GradientASCII shape="pinch" characters=" 0123456789$" cellSize={16} glow={0.1} />;
    case "ascii/eclipse":
      return <GradientASCII shape="eclipse" gradientOpacity={0.15} />;

    default:
      return null;
  }
}

/* ─────────────────────────── realistic foregrounds ─────────────────────────── */

function HeroCopy() {
  return (
    <div className="relative z-10 flex h-full flex-col justify-between p-8">
      <div>
        <p className="ui-label">Arbor Ledger · AI-native accounting firm</p>
        <h2 className="ui-title mt-5 max-w-[13ch] text-4xl sm:text-6xl leading-[0.98]">Books that close themselves.</h2>
        <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-2">
          Seven bots read every bill, match every payment and bring you only the decisions that need a person.
        </p>
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <Button iconRight={<ArrowRight />}>Enter as Maya</Button>
        <Button variant="secondary">Watch a close run</Button>
      </div>
    </div>
  );
}

function MastheadCopy() {
  return (
    <div className="relative z-10 flex h-full flex-col justify-between p-8">
      <div>
        <p className="ui-label">Month-end close · November 2026</p>
        <h2 className="ui-title mt-3 text-4xl">Larkspur Coffee Roasters</h2>
        <p className="mt-2 max-w-md text-sm text-ink-2">
          41 of 46 steps finished without a person. Five are waiting, three of them on you.
        </p>
      </div>
      <dl className="grid max-w-lg grid-cols-3 gap-6">
        {[
          ["Reconciled", "1,284", "transactions"],
          ["Open bills", "$25,410.50", "due in 7 days"],
          ["Close ETA", "Dec 03", "2 days early"],
        ].map(([label, value, sub]) => (
          <div key={label}>
            <dt className="ui-label">{label}</dt>
            <dd className="ui-figure mt-2 text-2xl">{value}</dd>
            <dd className="mt-1 text-xs text-ink-3">{sub}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function DividerCopy({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-10 flex h-full flex-col">
      <div className="bg-canvas p-8 pb-6">
        <p className="ui-label">01 · Capture</p>
        <h3 className="ui-title mt-2 text-2xl">Every bill is read the minute it arrives</h3>
        <p className="mt-2 max-w-md text-sm text-ink-2">
          Document Intelligence pulls vendor, amount, due date and remit-to from the PDF and files the evidence.
        </p>
      </div>
      <div className="relative min-h-0 flex-1 border-y border-line">{children}</div>
      <div className="bg-canvas p-8 pt-6">
        <p className="ui-label">02 · Decide</p>
        <h3 className="ui-title mt-2 text-2xl">Only judgment calls reach a person</h3>
        <p className="mt-2 max-w-md text-sm text-ink-2">
          Cash Operations queues the payment run; the Controller holds anything that breaks a policy.
        </p>
      </div>
    </div>
  );
}

const FIELDS: [string, string, "done" | "reading" | "todo"][] = [
  ["Vendor", "Great Lakes Restaurant Supply", "done"],
  ["Invoice no.", "INV-20418", "done"],
  ["Invoice date", "Nov 24, 2026", "done"],
  ["Due date", "Dec 12, 2026", "done"],
  ["Amount", "$8,450.00", "done"],
  ["Remit-to", "ACH ···· 9026", "reading"],
  ["GL account", "1500 Equipment", "todo"],
];

function DocumentCopy() {
  return (
    <div className="relative z-10 flex h-full items-center justify-center p-8">
      <div className="w-full max-w-sm rounded-[var(--r-card)] border border-line bg-surface shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <FileText className="size-4 text-ink-3" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">great-lakes-INV-20418.pdf</p>
            <p className="ui-mono text-xs text-ink-3">WF-2016 · extract_document · page 1 of 2</p>
          </div>
          <Badge tone="emerald" dot>
            Reading
          </Badge>
        </div>
        <dl className="divide-y divide-line">
          {FIELDS.map(([label, value, state]) => (
            <div key={label} className="flex items-center justify-between gap-4 px-4 py-2">
              <dt className="ui-label">{label}</dt>
              <dd
                className={
                  state === "todo"
                    ? "ui-mono text-xs text-ink-3"
                    : state === "reading"
                      ? "ui-mono text-xs text-accent-fg"
                      : "ui-mono flex items-center gap-1.5 text-xs text-ink"
                }
              >
                {state === "done" ? <Check className="size-3 text-ok-fg" aria-hidden="true" /> : null}
                {state === "todo" ? "pending" : value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const BOTS: [string, string, string, "ok" | "warn" | "danger"][] = [
  ["01", "Chief of Staff", "Routing 3 workflows", "ok"],
  ["02", "Client Relations", "Drafted 2 replies", "ok"],
  ["03", "Document Intelligence", "Reading INV-20418", "ok"],
  ["04", "Accounting", "Categorized 212 lines", "ok"],
  ["05", "Cash Operations", "Payment run needs review", "warn"],
  ["06", "Controller", "Bank details changed", "danger"],
  ["07", "Learning & Optimization", "Evaluating rule POL-B1", "ok"],
];

const DOT: Record<"ok" | "warn" | "danger", string> = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger" };

function WorkforceCopy() {
  return (
    <div className="relative z-10 flex h-full items-stretch justify-end p-6">
      <div className="flex w-[17.5rem] flex-col rounded-[var(--r-card)] border border-line bg-surface shadow-pop">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="ui-label">AI workforce · live</p>
          <span className="ui-mono text-xs text-ink-3">7 / 7</span>
        </div>
        <ul className="flex-1 divide-y divide-line">
          {BOTS.map(([number, name, status, tone]) => (
            <li key={number} className="flex items-center gap-3 px-4 py-2">
              <span className="ui-mono text-xs text-ink-3">{number}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">{name}</p>
                <p className="truncate text-xs text-ink-3">{status}</p>
              </div>
              <span className={`size-1.5 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-danger-fg">
          <ShieldAlert className="size-3.5" aria-hidden="true" />
          1 exception held by the Controller
        </div>
      </div>
    </div>
  );
}

/** Where the background sits and what is laid over it, per specimen. */
function Stage({ id, variant, bare, epoch }: { id: SpecimenId; variant: string; bare: boolean; epoch: number }) {
  const backdrop = <Backdrop key={`${id}/${variant}/${epoch}`} id={id} variant={variant} />;
  const frame = "relative h-[30rem] overflow-hidden rounded-[var(--r-card)] border border-line bg-canvas";

  // Copy sits on the left: a canvas-coloured scrim keeps it readable without hiding the background on the right.
  const scrim = <div className="absolute inset-0 bg-linear-to-r from-canvas from-20% to-transparent to-75%" aria-hidden="true" />;

  if (bare) {
    return (
      <div className={frame} data-stage>
        <div className="absolute inset-0">{backdrop}</div>
      </div>
    );
  }

  if (id === "dither" && variant === "divider") {
    return (
      <div className={frame} data-stage>
        <DividerCopy>
          <div className="absolute inset-0">{backdrop}</div>
        </DividerCopy>
      </div>
    );
  }
  if (id === "scanner") {
    return (
      <div className={frame} data-stage>
        <div className="absolute inset-0">{backdrop}</div>
        <DocumentCopy />
      </div>
    );
  }
  if (id === "radar") {
    return (
      <div className={frame} data-stage>
        <div className="absolute inset-y-0 left-0 right-[18rem]">{backdrop}</div>
        <WorkforceCopy />
      </div>
    );
  }
  if (id === "threads" || id === "linewaves") {
    return (
      <div className={frame} data-stage>
        <div className="absolute inset-0">{backdrop}</div>
        {scrim}
        <MastheadCopy />
      </div>
    );
  }
  return (
    <div className={frame} data-stage>
      <div className="absolute inset-0">{backdrop}</div>
      {scrim}
      <HeroCopy />
    </div>
  );
}

function Column({
  theme,
  specimen,
  variant,
  bare,
  epoch,
}: {
  theme: ThemeName;
  specimen: Specimen;
  variant: Variant;
  bare: boolean;
  epoch: number;
}) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas p-8 transition-colors duration-300" data-column={theme}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <p className="ui-label">
          {specimen.name} · {variant.label} · theme {theme}
        </p>
        <p className="ui-label text-ink-3">{theme === "paper" ? "Client portal" : "Employee portal, landing"}</p>
      </div>
      <Stage id={specimen.id} variant={variant.id} bare={bare} epoch={epoch} />
      <p className="ui-label mt-4">Placement</p>
      <p className="mt-1 text-sm text-ink-2">{specimen.placement}</p>
      <p className="ui-label mt-4">Props</p>
      <pre className="ui-mono mt-1 overflow-x-auto whitespace-pre-wrap rounded-[var(--r-ctl)] border border-line bg-well px-3 py-2 text-xs text-ink-2">
        {variant.props}
      </pre>
    </ThemeScope>
  );
}

export default function RbBackgrounds1Page() {
  const [pick, setPick] = useState<SpecimenId>("topography");
  const [variantId, setVariantId] = useState("default");
  const [bare, setBare] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const [epoch, setEpoch] = useState(0);

  // Never leave the patched getContext behind when navigating away from the bench.
  useEffect(() => () => setWebgl2Blocked(false), []);

  const specimen = SPECIMENS.find((s) => s.id === pick) ?? SPECIMENS[0];
  const variant = specimen.variants.find((v) => v.id === variantId) ?? specimen.variants[0];

  const choose = (id: SpecimenId) => {
    setPick(id);
    setVariantId("default");
  };
  const toggleBlocked = (next: boolean) => {
    setWebgl2Blocked(next);
    setBlocked(next);
    setEpoch((value) => value + 1); // remount so the components ask for a context again
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <ThemeScope theme="console" className="border-b border-line bg-surface px-8 py-5">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div>
            <p className="ui-label">Vendor bench · React Bits · backgrounds 1</p>
            <h1 className="ui-title mt-1 text-2xl">WebGL backgrounds</h1>
            <p className="mt-1 max-w-xl text-sm text-ink-2">
              One component is mounted at a time, once per theme. Colours come from the tokens; nothing here blocks
              clicks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Switch checked={bare} onChange={setBare} label="Background only" />
            <Switch checked={swapped} onChange={setSwapped} label="Swap themes live" />
            <Switch checked={blocked} onChange={toggleBlocked} label="Simulate no WebGL2" />
          </div>
        </div>

        <div role="tablist" aria-label="Component" className="mt-5 flex flex-wrap gap-1.5">
          {SPECIMENS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === specimen.id}
              data-pick={s.id}
              onClick={() => choose(s.id)}
              className={
                s.id === specimen.id
                  ? "rounded-[var(--r-ctl)] border border-accent-line bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  : "rounded-[var(--r-ctl)] border border-line px-3 py-1.5 text-sm text-ink-2 outline-none hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
              }
            >
              {s.name}
            </button>
          ))}
        </div>

        <div role="tablist" aria-label="Variant" className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="ui-label mr-2">Variant</span>
          {specimen.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={v.id === variant.id}
              data-variant={v.id}
              onClick={() => setVariantId(v.id)}
              className={
                v.id === variant.id
                  ? "ui-mono rounded-[var(--r-ctl)] bg-invert px-2.5 py-1 text-xs text-on-invert outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  : "ui-mono rounded-[var(--r-ctl)] px-2.5 py-1 text-xs text-ink-3 outline-none hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
              }
            >
              {v.label}
            </button>
          ))}
        </div>
      </ThemeScope>

      <div className="flex flex-1 flex-col xl:flex-row">
        {/* Swapping changes the theme prop of two mounted columns (no remount): the canvases must re-colour in place. */}
        <Column theme={swapped ? "console" : "paper"} specimen={specimen} variant={variant} bare={bare} epoch={epoch} />
        <Column theme={swapped ? "paper" : "console"} specimen={specimen} variant={variant} bare={bare} epoch={epoch} />
      </div>
    </div>
  );
}
