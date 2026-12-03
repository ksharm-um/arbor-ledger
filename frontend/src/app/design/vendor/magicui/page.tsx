"use client";

/**
 * Vendor bench: every Magic UI component vendored into components/vendor/magicui, in both themes side by side.
 * Not linked from the product navigation. Usage reference: docs/vendor/magicui.md
 */
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { AnimatedBeam } from "@/components/vendor/magicui/animated-beam";
import { AnimatedCircularProgressBar } from "@/components/vendor/magicui/animated-circular-progress-bar";
import { AnimatedGridPattern } from "@/components/vendor/magicui/animated-grid-pattern";
import { AnimatedList } from "@/components/vendor/magicui/animated-list";
import { AnimatedShinyText } from "@/components/vendor/magicui/animated-shiny-text";
import { AvatarCircles } from "@/components/vendor/magicui/avatar-circles";
import { Backlight } from "@/components/vendor/magicui/backlight";
import { BlurFade } from "@/components/vendor/magicui/blur-fade";
import { BorderBeam } from "@/components/vendor/magicui/border-beam";
import { Confetti, type ConfettiRef } from "@/components/vendor/magicui/confetti";
import { DiaTextReveal } from "@/components/vendor/magicui/dia-text-reveal";
import { DotPattern } from "@/components/vendor/magicui/dot-pattern";
import { FlickeringGrid } from "@/components/vendor/magicui/flickering-grid";
import { GlyphMatrix } from "@/components/vendor/magicui/glyph-matrix";
import { GridPattern } from "@/components/vendor/magicui/grid-pattern";
import { Highlighter } from "@/components/vendor/magicui/highlighter";
import { HyperText } from "@/components/vendor/magicui/hyper-text";
import { InteractiveHoverButton } from "@/components/vendor/magicui/interactive-hover-button";
import { KineticText } from "@/components/vendor/magicui/kinetic-text";
import { LightRays } from "@/components/vendor/magicui/light-rays";
import { MagicCard } from "@/components/vendor/magicui/magic-card";
import { Marquee } from "@/components/vendor/magicui/marquee";
import { NoiseTexture } from "@/components/vendor/magicui/noise-texture";
import { NumberTicker } from "@/components/vendor/magicui/number-ticker";
import { OrbitingCircles } from "@/components/vendor/magicui/orbiting-circles";
import { ProgressiveBlur } from "@/components/vendor/magicui/progressive-blur";
import { Ripple } from "@/components/vendor/magicui/ripple";
import { RippleButton } from "@/components/vendor/magicui/ripple-button";
import { Safari } from "@/components/vendor/magicui/safari";
import { ScrollVelocityContainer, ScrollVelocityRow } from "@/components/vendor/magicui/scroll-based-velocity";
import { ScrollProgress } from "@/components/vendor/magicui/scroll-progress";
import { ShimmerButton } from "@/components/vendor/magicui/shimmer-button";
import { ShineBorder } from "@/components/vendor/magicui/shine-border";
import { StripedPattern } from "@/components/vendor/magicui/striped-pattern";
import { AnimatedSpan, Terminal, TypingAnimation as TerminalTyping } from "@/components/vendor/magicui/terminal";
import { TextAnimate } from "@/components/vendor/magicui/text-animate";
import { TextReveal } from "@/components/vendor/magicui/text-reveal";
import { TypingAnimation } from "@/components/vendor/magicui/typing-animation";
import { WordRotate } from "@/components/vendor/magicui/word-rotate";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import { cn } from "@/lib/utils";

/* ───────────────────────────── bench furniture ───────────────────────────── */

function Bench({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <section data-bench={name} className="border-t border-line py-6">
      <div className="mb-4 flex items-baseline justify-between gap-6">
        <p className="ui-label text-ink-2">{name}</p>
        {note ? <p className="max-w-[26rem] text-right text-xs text-ink-3">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Tile({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("relative h-32 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface", className)}>
      {children}
      <p className="ui-label absolute bottom-2.5 left-3 z-20 rounded-[4px] bg-surface px-1.5">{label}</p>
    </div>
  );
}

/* ───────────────────────────── animated-beam ───────────────────────────── */

type Whose = "machine" | "employee" | "client";

const WHOSE_DOT: Record<Whose, string> = { machine: "bg-accent", employee: "bg-warn", client: "bg-info" };

function Node({
  nodeRef,
  code,
  name,
  whose,
  side = false,
}: {
  nodeRef: RefObject<HTMLDivElement | null>;
  code: string;
  name: string;
  whose: Whose;
  /** label beside the node instead of under it (for a vertical chain) */
  side?: boolean;
}) {
  return (
    <div className={cn("z-10 flex shrink-0 items-center gap-2", side ? "w-full" : "w-24 flex-col text-center")}>
      <div
        ref={nodeRef}
        className="relative flex size-12 shrink-0 items-center justify-center rounded-[var(--r-ctl)] border border-line-2 bg-raised font-mono text-[11px] font-medium text-ink shadow-card"
      >
        {code}
        <span className={cn("absolute -top-1 -right-1 size-2 rounded-[2px]", WHOSE_DOT[whose])} />
      </div>
      <p className="text-[11px] leading-tight text-ink-2">{name}</p>
    </div>
  );
}

/** One beam per handoff. Staggered delays make the light read as a relay from left to right. */
const relay = (step: number) => ({ curvature: step % 2 ? -22 : 22, duration: 4.2, delay: step * 0.55, pathWidth: 2 });

function Handoffs() {
  const container = useRef<HTMLDivElement>(null);
  const client = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLDivElement>(null);
  const acct = useRef<HTMLDivElement>(null);
  const ctrl = useRef<HTMLDivElement>(null);
  const you = useRef<HTMLDivElement>(null);
  const cash = useRef<HTMLDivElement>(null);
  const paid = useRef<HTMLDivElement>(null);

  const column = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const mid = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_11rem] gap-4">
      {/* The beams' container sits INSIDE the scroller and is as wide as the content, so the light crosses all of it. */}
      <div data-scroller="beam" className="flex items-center overflow-x-auto rounded-[var(--r-card)] border border-line bg-surface">
        <div ref={container} className="relative flex min-w-[820px] flex-1 items-start justify-between px-5 py-8">
          <Node nodeRef={client} code="CL" name="Client uploads a bill" whose="client" />
          <Node nodeRef={doc} code="03" name="Document Intelligence" whose="machine" />
          <Node nodeRef={acct} code="04" name="Accounting" whose="machine" />
          <Node nodeRef={ctrl} code="06" name="Controller" whose="machine" />
          <Node nodeRef={you} code="YOU" name="Maya reviews" whose="employee" />
          <Node nodeRef={cash} code="05" name="Cash Operations" whose="machine" />
          <Node nodeRef={paid} code="CL" name="Client authorizes" whose="client" />
          <AnimatedBeam {...relay(0)} containerRef={container} fromRef={client} toRef={doc} />
          <AnimatedBeam {...relay(1)} containerRef={container} fromRef={doc} toRef={acct} />
          <AnimatedBeam {...relay(2)} containerRef={container} fromRef={acct} toRef={ctrl} />
          <AnimatedBeam {...relay(3)} containerRef={container} fromRef={ctrl} toRef={you} />
          <AnimatedBeam {...relay(4)} containerRef={container} fromRef={you} toRef={cash} />
          <AnimatedBeam {...relay(5)} containerRef={container} fromRef={cash} toRef={paid} />
        </div>
      </div>

      <div ref={column} className="relative flex flex-col gap-7 rounded-[var(--r-card)] border border-line bg-surface p-4">
        <Node side nodeRef={top} code="06" name="Controller" whose="machine" />
        <Node side nodeRef={mid} code="YOU" name="Maya signs off" whose="employee" />
        <Node side nodeRef={bottom} code="05" name="Cash Operations" whose="machine" />
        <AnimatedBeam containerRef={column} fromRef={top} toRef={mid} duration={3} />
        <AnimatedBeam containerRef={column} fromRef={mid} toRef={bottom} duration={3} delay={0.9} />
      </div>
    </div>
  );
}

/* ───────────────────────────── scroll-driven pieces ───────────────────────────── */

const LEDGER = [
  ["Nov 27", "Great Lakes Restaurant Supply", "8,450.00"],
  ["Nov 27", "Cordillera Green Coffee", "4,024.00"],
  ["Nov 26", "Packline Packaging", "1,136.50"],
  ["Nov 26", "Harbor Street Landlord LLC", "6,200.00"],
  ["Nov 25", "Northwind Dairy Co-op", "2,318.40"],
  ["Nov 25", "Square payout", "-3,912.16"],
  ["Nov 24", "City of Chicago · water", "214.09"],
  ["Nov 24", "Gusto payroll journal", "18,640.22"],
  ["Nov 23", "Sysco", "1,902.75"],
  ["Nov 22", "ComEd", "688.31"],
  ["Nov 21", "Brightline Linen", "356.00"],
  ["Nov 20", "Square payout", "-4,480.02"],
];

function LedgerScroll() {
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <div className="relative h-56 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
      <div ref={scroller} data-scroller="ledger" className="relative h-full overflow-y-auto">
        <ScrollProgress container={scroller} className="sticky z-30 h-0.5" />
        <ul className="px-4">
          {LEDGER.map(([date, payee, amount], i) => (
            <li key={i} className="flex items-center gap-4 border-b border-line py-2.5 text-[13px] last:border-b-0">
              <span className="ui-mono w-14 shrink-0 text-xs text-ink-3">{date}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{payee}</span>
              <span className="ui-mono text-ink-2">{amount}</span>
            </li>
          ))}
        </ul>
      </div>
      <ProgressiveBlur height="34%" position="bottom" />
    </div>
  );
}

function RevealScroll() {
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <div ref={scroller} data-scroller="reveal" className="relative h-96 overflow-y-auto rounded-[var(--r-card)] border border-line bg-surface">
      <TextReveal container={scroller} className="h-[768px]">
        Every bill read, coded, checked and paid.
      </TextReveal>
    </div>
  );
}

/* ───────────────────────────── the specimen ───────────────────────────── */

const FEED: { id: string; who: string; whose: Whose; text: string; at: string }[] = [
  { id: "a", who: "03 Doc", whose: "machine", text: "Read INV-20418.pdf from Great Lakes Restaurant Supply", at: "14:02:11" },
  { id: "b", who: "04 Acct", whose: "machine", text: "Coded $8,450.00 to 1500 Equipment", at: "14:02:14" },
  { id: "c", who: "06 Ctrl", whose: "machine", text: "Over the POL-B1 threshold, sent to review", at: "14:02:15" },
  { id: "d", who: "Maya", whose: "employee", text: "Approved with note: capitalise, 5 year life", at: "14:09:40" },
  { id: "e", who: "05 Cash", whose: "machine", text: "Queued ACH-20261127-0071 for client authorisation", at: "14:09:42" },
  { id: "f", who: "Client", whose: "client", text: "Authorised the payment run of $13,610.50", at: "14:31:05" },
];

const WORK = ["Bill pay", "Receivables", "Bank reconciliation", "Payroll journals", "Sales tax", "Month-end close", "1099s", "Cash forecast"];

const STATUS = [
  ["WF-2016", "execute_payment", "ok"],
  ["WF-2017", "categorize", "ok"],
  ["WF-2018", "employee_review", "warn"],
  ["WF-2019", "client_authorize", "info"],
  ["WF-2020", "bank_change", "danger"],
  ["WF-2021", "reconcile", "ok"],
] as const;

const STATUS_DOT = { ok: "bg-ok", warn: "bg-warn", info: "bg-info", danger: "bg-danger" } as const;

const BOT_CHIPS = ["CoS", "CR", "Doc", "Acct", "Cash", "Ctrl", "Learn"];

function Specimen({ theme }: { theme: ThemeName }) {
  // Bumping `run` remounts the entrance pieces so they can be watched again.
  const [run, setRun] = useState(0);
  const [closed, setClosed] = useState(6);
  const [published, setPublished] = useState(false);
  const [approved, setApproved] = useState(0);
  const confetti = useRef<ConfettiRef>(null);
  const steps = 9;

  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-8 pt-8 pb-16">
      <header className="mb-6 flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div>
          <p className="ui-label">Vendor bench · Magic UI · theme {theme}</p>
          <h1 className="ui-title mt-2 text-[calc(1.75rem*var(--title-scale))]">Motion and texture, on tokens</h1>
          <p className="mt-2 max-w-md text-sm text-ink-2">
            39 components from magicui.design, recoloured to the ledger tokens. Colour still only says whose move it is.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRun((n) => n + 1)}
          className="ui-btn ui-btn-secondary ui-btn-sm"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Replay entrances
        </button>
      </header>

      <Bench name="animated-beam" note="Bot handoffs. The wide chain lives in a horizontal scroller; the short one runs top to bottom (the sweep axis follows the path).">
        <Handoffs />
      </Bench>

      <Bench name="border-beam · shine-border" note="Beam: a bot is working on it now. Shine: it waits on a person, in that person's colour.">
        <div className="grid grid-cols-3 gap-4">
          <div className="relative rounded-[var(--r-card)] border border-line bg-surface p-4">
            <BorderBeam size={70} duration={7} />
            <p className="ui-label text-accent-fg">Working · 03 Doc</p>
            <p className="mt-2 text-sm font-medium text-ink">Reading INV-20418.pdf</p>
            <p className="mt-1 text-xs text-ink-3">Great Lakes Restaurant Supply · 3 pages</p>
          </div>
          <div className="relative rounded-[var(--r-card)] border border-line bg-surface p-4">
            <ShineBorder shineColor="var(--warn)" duration={10} />
            <p className="ui-label text-warn-fg">Waiting on Maya</p>
            <p className="mt-2 text-sm font-medium text-ink">Approve $8,450.00</p>
            <p className="mt-1 text-xs text-ink-3">Over the capitalisation threshold</p>
          </div>
          <div className="relative rounded-[var(--r-card)] border border-line bg-surface p-4">
            <ShineBorder shineColor="var(--info)" duration={10} />
            <p className="ui-label text-info-fg">Waiting on the client</p>
            <p className="mt-2 text-sm font-medium text-ink">Authorise the payment run</p>
            <p className="mt-1 text-xs text-ink-3">4 bills · $13,610.50</p>
          </div>
        </div>
      </Bench>

      <Bench name="number-ticker · animated-circular-progress-bar" note="KPIs tick to their value; the ring is close progress and extraction confidence.">
        <div key={run} className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_auto_auto] items-center gap-6">
          <div>
            <p className="ui-label">Cash in the bank</p>
            <p className="ui-figure mt-2 text-4xl">
              $<NumberTicker value={74783.03} decimalPlaces={2} className="ui-figure" />
            </p>
          </div>
          <div>
            <p className="ui-label">Automation rate</p>
            <p className="ui-figure mt-2 text-4xl">
              <NumberTicker value={82} delay={0.2} className="ui-figure" />%
            </p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <AnimatedCircularProgressBar
              aria-label="October close progress"
              value={closed}
              max={steps}
              className="size-24 font-mono text-lg font-medium"
            />
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-sm"
              onClick={() => setClosed((n) => (n >= steps ? 3 : n + 1))}
            >
              Close a step · {closed}/{steps}
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <AnimatedCircularProgressBar
              aria-label="Extraction confidence"
              value={62}
              gaugePrimaryColor="var(--warn)"
              className="size-24 font-mono text-lg font-medium"
            />
            <p className="ui-label py-2">Confidence · review</p>
          </div>
        </div>
      </Bench>

      <Bench name="animated-list · terminal" note="Left: the live handoff feed. Right: one workflow, from webhook to the wait for a human.">
        <div key={run} className="grid grid-cols-2 gap-4">
          <div className="h-80 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface p-3">
            <AnimatedList delay={1100} className="gap-2">
              {FEED.map((item) => (
                <div key={item.id} className="flex items-start gap-3 rounded-[var(--r-ctl)] border border-line bg-raised px-3 py-2">
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-[2px]", WHOSE_DOT[item.whose])} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-ink">{item.text}</p>
                    <p className="ui-mono mt-0.5 text-[11px] text-ink-3">
                      {item.who} · {item.at}
                    </p>
                  </div>
                </div>
              ))}
            </AnimatedList>
          </div>
          <Terminal className="h-80 max-h-none max-w-none text-ink-2">
            <TerminalTyping duration={22} className="text-xs text-ink">
              POST /webhooks/bills 202 Accepted
            </TerminalTyping>
            <AnimatedSpan className="text-xs text-ink-3">brief INV-20418 · Great Lakes · $8,450.00</AnimatedSpan>
            <AnimatedSpan className="text-xs text-accent-fg">ok doc.extract confidence=0.96</AnimatedSpan>
            <AnimatedSpan className="text-xs text-accent-fg">ok accounting.categorize account=1500</AnimatedSpan>
            <AnimatedSpan className="text-xs text-accent-fg">ok controller.verify policy=POL-B1</AnimatedSpan>
            <TerminalTyping duration={22} className="text-xs text-warn-fg">
              hold waiting on Maya · class B review
            </TerminalTyping>
          </Terminal>
        </div>
      </Bench>

      <Bench name="marquee" note="Landing: the kinds of work handled. Console: a status ticker (reverse, pause on hover).">
        <div className="space-y-3">
          <Marquee className="mask-fade-x py-1 [--duration:36s] [--gap:2.5rem]">
            {WORK.map((w) => (
              <span key={w} className="text-2xl font-medium tracking-tight text-ink">
                {w}
              </span>
            ))}
          </Marquee>
          <Marquee reverse pauseOnHover className="mask-fade-x rounded-[var(--r-ctl)] border border-line bg-surface py-2 [--duration:28s] [--gap:2rem]">
            {STATUS.map(([id, step, tone]) => (
              <span key={id} className="ui-mono flex items-center gap-2 text-xs text-ink-2">
                <span className={cn("size-1.5 rounded-[2px]", STATUS_DOT[tone])} />
                {id} <span className="text-ink-3">{step}</span>
              </span>
            ))}
          </Marquee>
        </div>
      </Bench>

      <Bench name="orbiting-circles · ripple · avatar-circles" note="Seven bots around the person who signs off; rings behind a node that is listening; who is on a client.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="relative flex h-80 items-center justify-center overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <div className="z-10 rounded-[var(--r-ctl)] border border-warn-line bg-warn-soft px-3 py-1.5 text-center">
              <p className="text-[13px] font-medium text-ink">Maya</p>
              <p className="ui-label text-warn-fg">signs off</p>
            </div>
            <OrbitingCircles radius={118} iconSize={44} duration={42}>
              {BOT_CHIPS.map((chip, i) => (
                <span
                  key={chip}
                  className="flex size-11 flex-col items-center justify-center rounded-full border border-line-2 bg-raised font-mono leading-none text-ink shadow-card"
                >
                  <span className="text-[9px] text-accent-fg">0{i + 1}</span>
                  <span className="mt-0.5 text-[10px]">{chip}</span>
                </span>
              ))}
            </OrbitingCircles>
          </div>
          <div className="grid grid-rows-[1fr_auto] gap-4">
            <div className="relative flex items-center justify-center overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
              <Ripple className="text-accent" mainCircleSize={96} numCircles={6} />
              <div className="z-10 rounded-[var(--r-ctl)] border border-accent-line bg-raised px-3 py-2 text-center shadow-card">
                <p className="ui-label text-accent-fg">Listening</p>
                <p className="ui-mono mt-1 text-xs text-ink">/webhooks/bills</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-[var(--r-card)] border border-line bg-surface px-4 py-3">
              <div>
                <p className="text-sm font-medium text-ink">Lakeshore Coffee Roasters</p>
                <p className="text-xs text-ink-3">People on this client</p>
              </div>
              <AvatarCircles
                className="-space-x-3"
                numPeople={2}
                avatarUrls={[{ name: "Maya Chen" }, { name: "Daniel Okafor" }, { name: "Priya Raman" }]}
              />
            </div>
          </div>
        </div>
      </Bench>

      <Bench name="textures" note="dot-pattern (glow) · grid-pattern · flickering-grid · animated-grid-pattern · striped-pattern · noise-texture · glyph-matrix · light-rays">
        <div className="grid grid-cols-3 gap-3">
          <Tile label="dot-pattern · glow">
            <DotPattern glow width={16} height={16} cr={1.6} className="mask-radial text-ink-2" />
          </Tile>
          <Tile label="grid-pattern">
            <GridPattern width={28} height={28} squares={[[2, 1], [5, 2], [7, 0], [3, 3]]} className="mask-fade-b" />
          </Tile>
          <Tile label="flickering-grid">
            <FlickeringGrid className="absolute inset-0" squareSize={3} gridGap={5} maxOpacity={0.28} />
          </Tile>
          <Tile label="animated-grid-pattern">
            <AnimatedGridPattern width={28} height={28} numSquares={14} maxOpacity={0.5} duration={2.4} className="text-accent" />
          </Tile>
          <Tile label="striped-pattern · held">
            <StripedPattern className="text-warn" width={9} height={9} />
          </Tile>
          <Tile label="noise-texture · grain">
            <NoiseTexture frequency={0.7} className="opacity-25 dark:opacity-20" />
          </Tile>
          <Tile label="glyph-matrix" className="col-span-2">
            <GlyphMatrix className="absolute inset-0" cellSize={13} />
            <p className="ui-figure absolute top-4 right-5 z-10 rounded-[4px] bg-surface px-2 py-1 text-3xl">$74.8k</p>
          </Tile>
          <Tile label="glyph-matrix · accent">
            <GlyphMatrix className="absolute inset-0" color="var(--accent)" glyphs="0123456789$." cellSize={13} />
          </Tile>
          <Tile label="light-rays" className="col-span-3 h-48 bg-canvas">
            <LightRays length="15rem" count={6} blur={28} />
            <p className="ui-title absolute inset-x-0 top-14 z-10 text-center text-[calc(1.9rem*var(--title-scale))]">
              Books that close themselves.
            </p>
          </Tile>
        </div>
      </Bench>

      <Bench name="blur-fade" note="Page sections arrive staggered (delay 0.08s apart).">
        <div key={run} className="grid grid-cols-3 gap-3">
          {[
            ["Decisions waiting", "3", "Oldest 2h ago"],
            ["Bills to pay", "$25.4k", "Due in 7 days"],
            ["Close", "Day 3", "6 of 9 steps"],
          ].map(([label, value, sub], i) => (
            <BlurFade key={label} delay={0.08 * i} inView>
              <div className="rounded-[var(--r-card)] border border-line bg-surface p-4">
                <p className="ui-label">{label}</p>
                <p className="ui-figure mt-2 text-3xl">{value}</p>
                <p className="mt-1 text-xs text-ink-3">{sub}</p>
              </div>
            </BlurFade>
          ))}
        </div>
      </Bench>

      <Bench name="text motion" note="text-animate · word-rotate · dia-text-reveal · typing-animation · animated-shiny-text · hyper-text · kinetic-text (hover it)">
        <div key={run} className="grid grid-cols-2 gap-x-8 gap-y-6">
          <div>
            <p className="ui-label mb-2">text-animate · blurInUp by word</p>
            <TextAnimate animation="blurInUp" by="word" once className="ui-title text-[calc(1.45rem*var(--title-scale))]">
              Books that close themselves.
            </TextAnimate>
          </div>
          <div>
            <p className="ui-label mb-2">word-rotate</p>
            <div className="ui-title flex items-baseline gap-2 text-[calc(1.6rem*var(--title-scale))] whitespace-nowrap">
              <span>Arbor handles</span>
              <WordRotate as="span" className="block text-accent-fg" words={["bill pay", "receivables", "the close", "payroll"]} />
            </div>
          </div>
          <div>
            <p className="ui-label mb-2">dia-text-reveal</p>
            <p className="ui-title text-[calc(1.6rem*var(--title-scale))]">
              <DiaTextReveal text="Closed in 3 days, not 12." duration={1.8} />
            </p>
          </div>
          <div>
            <p className="ui-label mb-2">typing-animation · working label</p>
            <TypingAnimation
              className="font-mono text-[13px] leading-6 tracking-normal text-ink-2"
              words={["Reading INV-20418.pdf", "Matching to PO-7731", "Posting to 1500 Equipment"]}
              loop
              duration={45}
              pauseDelay={900}
            />
          </div>
          <div>
            <p className="ui-label mb-2">animated-shiny-text · working label</p>
            <AnimatedShinyText className="mx-0 text-sm">Controller is verifying the October close</AnimatedShinyText>
          </div>
          <div>
            <p className="ui-label mb-2">hyper-text · hover to scramble</p>
            <HyperText as="p" className="py-0 text-lg font-medium text-ink">
              Month-end close
            </HyperText>
          </div>
          <div className="col-span-2">
            <p className="ui-label mb-2">kinetic-text</p>
            <KineticText as="p" text="Every number has a paper trail" className="text-4xl tracking-tight text-ink" />
          </div>
        </div>
      </Bench>

      <Bench name="scroll-based-velocity" note="Two rows drifting in opposite directions; scrolling the page speeds them up.">
        <ScrollVelocityContainer className="mask-fade-x font-mono text-xl tracking-tight text-ink-3 uppercase">
          <ScrollVelocityRow baseVelocity={3} direction={1}>
            {WORK.slice(0, 4).map((w) => (
              <span key={w} className="mx-5">
                {w}
              </span>
            ))}
          </ScrollVelocityRow>
          <ScrollVelocityRow baseVelocity={3} direction={-1} className="mt-1 text-ink-3">
            {WORK.slice(4).map((w) => (
              <span key={w} className="mx-5">
                {w}
              </span>
            ))}
          </ScrollVelocityRow>
        </ScrollVelocityContainer>
      </Bench>

      <Bench name="highlighter" note="Paper: a leaf marker behind the key figure. Console: an accent underline (the default action follows the theme).">
        <p className="ui-title max-w-xl text-[calc(1.45rem*var(--title-scale))] leading-snug">
          You have <Highlighter>$74,783</Highlighter> in the bank, and bills worth{" "}
          <Highlighter action="underline" color="var(--warn)">
            $25,400
          </Highlighter>{" "}
          are due this week.
        </p>
      </Bench>

      <Bench name="confetti" note="One burst when a month-end close is published. Accent, leaf and ink only.">
        <div className="relative flex h-44 items-center justify-between overflow-hidden rounded-[var(--r-card)] border border-line bg-surface px-6">
          <Confetti ref={confetti} manualstart className="absolute inset-0 size-full" />
          <div>
            <p className="ui-label">{published ? "Published" : "Ready to publish"}</p>
            <p className="ui-title mt-2 text-[calc(1.4rem*var(--title-scale))]">October close</p>
            <p className="mt-1 text-xs text-ink-3">9 of 9 steps signed off · reviewed by Maya</p>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn-primary ui-btn-md z-10"
            onClick={() => {
              setPublished(true);
              void confetti.current?.fire({ particleCount: 90, spread: 75, startVelocity: 32, origin: { x: 0.78, y: 0.62 } });
            }}
          >
            <Check className="size-4" aria-hidden="true" />
            Publish the close
          </button>
        </div>
      </Bench>

      <Bench name="scroll-progress · progressive-blur" note="A reading bar pinned to the top of the scroll area, and a blurred bottom edge.">
        <LedgerScroll />
      </Bench>

      <Bench name="text-reveal" note="Scroll inside the box: the words fill in as you read.">
        <RevealScroll />
      </Bench>

      <Bench name="safari" note="A browser frame for the landing page. Children render live inside the screen.">
        <Safari url="app.arborledger.com/client/bills">
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-3">
              <div>
                <p className="ui-label">Lakeshore Coffee Roasters</p>
                <p className="mt-1 text-sm font-medium text-ink">Open bills</p>
              </div>
              <span className="ui-badge ui-tone-amber">
                <span className="ui-badge-dot" />3 need review
              </span>
            </div>
            <ul className="flex-1 bg-canvas px-5">
              {LEDGER.slice(0, 6).map(([date, payee, amount], i) => (
                <li key={i} className="flex items-center gap-4 border-b border-line py-2.5 text-[13px]">
                  <span className="ui-mono w-14 shrink-0 text-xs text-ink-3">{date}</span>
                  <span className="min-w-0 flex-1 truncate text-ink">{payee}</span>
                  <span className="ui-mono text-ink-2">{amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </Safari>
      </Bench>

      <Bench name="backlight · magic-card" note="Backlight glows in the colours of whatever it wraps. Magic card: move the pointer over it (gradient, then orb).">
        <div className="grid grid-cols-3 items-center gap-6">
          <Backlight blur={16} className="px-3 py-5">
            <div className="rounded-[var(--r-card)] border border-line bg-surface p-4">
              <p className="ui-label">Cash, 6 weeks</p>
              <div className="mt-3 flex h-16 items-end gap-1.5">
                {[38, 52, 46, 64, 58, 82].map((h, i) => (
                  <span key={i} className="flex-1 rounded-[2px] bg-accent" style={{ height: `${h}%`, opacity: 0.45 + i * 0.11 }} />
                ))}
              </div>
            </div>
          </Backlight>
          <MagicCard className="rounded-[var(--r-card)]">
            <div className="p-4">
              <p className="ui-label text-accent-fg">04 Accounting</p>
              <p className="mt-2 text-sm font-medium text-ink">412 transactions coded</p>
              <p className="mt-1 text-xs text-ink-3">97.3% without a human touch</p>
            </div>
          </MagicCard>
          <MagicCard mode="orb" glowSize={240} glowBlur={48} className="rounded-[var(--r-card)]">
            <div className="p-4">
              <p className="ui-label text-accent-fg">05 Cash Operations</p>
              <p className="mt-2 text-sm font-medium text-ink">$13,610.50 queued</p>
              <p className="mt-1 text-xs text-ink-3">Waiting for authorisation</p>
            </div>
          </MagicCard>
        </div>
      </Bench>

      <Bench name="interactive-hover-button · shimmer-button · ripple-button" note="Landing calls to action. Hover or focus the first, watch the second, click the third.">
        <div className="flex flex-wrap items-center gap-4">
          <InteractiveHoverButton type="button">Start the close</InteractiveHoverButton>
          <ShimmerButton type="button" className="gap-2 text-sm font-medium">
            Book a walkthrough
            <ArrowRight className="size-4" aria-hidden="true" />
          </ShimmerButton>
          <RippleButton type="button" className="text-sm font-medium" onClick={() => setApproved((n) => n + 1)}>
            Approve payment{approved ? ` · ${approved}` : ""}
          </RippleButton>
        </div>
      </Bench>
    </ThemeScope>
  );
}

export default function MagicUiVendorPage() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
