"use client";

/**
 * Vendor reference: the React Bits text, reveal and stack components, in both themes.
 * Test bench for src/components/vendor/reactbits (set "rb-text"); usage notes live in docs/vendor/reactbits-text.md.
 * Not linked from the product navigation.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import { AnimatedContent } from "@/components/vendor/reactbits/AnimatedContent";
import { BlurText } from "@/components/vendor/reactbits/BlurText";
import { CardSwap, SwapCard, type CardSwapHandle } from "@/components/vendor/reactbits/CardSwap";
import { DecryptedText } from "@/components/vendor/reactbits/DecryptedText";
import { FoldText } from "@/components/vendor/reactbits/FoldText";
import { MaskedHeading } from "@/components/vendor/reactbits/MaskedHeading";
import { RotatingText } from "@/components/vendor/reactbits/RotatingText";
import { ScrambledText } from "@/components/vendor/reactbits/ScrambledText";
import { ScrollReveal } from "@/components/vendor/reactbits/ScrollReveal";
import { ScrollStack, ScrollStackItem } from "@/components/vendor/reactbits/ScrollStack";
import { ShinyText } from "@/components/vendor/reactbits/ShinyText";
import { SplitFlapText } from "@/components/vendor/reactbits/SplitFlapText";
import { TextType } from "@/components/vendor/reactbits/TextType";

/* ───────────────────────────── content ───────────────────────────── */

const NOW = ["BILL PAID", "BOOKS CLOSED", "RECEIPT MATCHED", "VENDOR VERIFIED"];

const BOARD: { no: string; bot: string; verb: string }[] = [
  { no: "03", bot: "Document Intelligence", verb: "EXTRACTING" },
  { no: "04", bot: "Accounting", verb: "CLASSIFYING" },
  { no: "06", bot: "Controller", verb: "VERIFYING" },
  { no: "05", bot: "Cash Operations", verb: "PAYING" },
];

type Move = "machine" | "employee" | "client";

const MOVES: Record<Move, { label: string; tone: string }> = {
  machine: { label: "Bots", tone: "ui-tone-emerald" },
  employee: { label: "Waiting on Jordan", tone: "ui-tone-amber" },
  client: { label: "Waiting on Maya", tone: "ui-tone-blue" },
};

const STEPS: { name: string; who: string; move: Move; line: string }[] = [
  { name: "Upload", who: "Maya", move: "client", line: "Maya drops the Great Lakes invoice into the portal. Nothing else is asked of her yet." },
  { name: "Extract", who: "Document Intelligence", move: "machine", line: "Vendor, invoice number, $8,450.00 and the Dec 12 due date are read off the PDF and kept as evidence." },
  { name: "Classify", who: "Accounting", move: "machine", line: "Coded to 1500 Equipment under POL-B1, because the amount is over the capitalization threshold." },
  { name: "Review", who: "Controller", move: "employee", line: "Unusual for this vendor, so it stops. Jordan approves the entry or corrects the account." },
  { name: "Authorize", who: "Maya", move: "client", line: "Money never moves on a bot's say-so. Maya authorizes the payment from her to-do list." },
  { name: "Execute", who: "Cash Operations", move: "machine", line: "ACH-20261127-0071 goes out against the verified remit-to on the vendor file." },
  { name: "Sync", who: "Chief of Staff", move: "machine", line: "Cash, payables and the audit trail update in both portals in the same moment." },
  { name: "Learn", who: "Learning & Optimization", move: "employee", line: "A tested rule is proposed for next time. It is published only after Jordan signs it off." },
];

const CLOSE: { name: string; move: Move; line: string }[] = [
  { name: "Bank reconciliation", move: "machine", line: "214 bank lines matched to the ledger. One $148.00 charge has no receipt." },
  { name: "Explain the unknown", move: "client", line: "Maya is asked what the Nov 24 charge was, in one tap." },
  { name: "Adjusting entries", move: "machine", line: "Accruals and depreciation are posted from the approved rules." },
  { name: "Sign-off", move: "employee", line: "Close checks pass. Jordan signs and the period locks." },
];

/* ───────────────────────────── scaffolding ───────────────────────────── */

function Section({
  name,
  hint,
  onReplay,
  children,
}: {
  name: string;
  hint?: string;
  onReplay?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line py-8">
      <div className="mb-5 flex min-h-7 items-center gap-3">
        <p className="ui-label text-ink-2">{name}</p>
        {hint ? <p className="truncate text-xs text-ink-3">{hint}</p> : null}
        {onReplay ? (
          <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost ml-auto" onClick={onReplay} aria-label={`Replay ${name}`}>
            <span className="ui-btn-icon">
              <RotateCcw />
            </span>
            Replay
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-[var(--r-card)] border border-line bg-surface p-5 shadow-card ${className}`}>{children}</div>;
}

function MoveBadge({ move }: { move: Move }) {
  return (
    <span className={`ui-badge ${MOVES[move].tone}`}>
      <span className="ui-badge-dot" />
      {MOVES[move].label}
    </span>
  );
}

function useReplay(): [number, () => void] {
  const [run, setRun] = useState(0);
  return [run, () => setRun((n) => n + 1)];
}

/* ───────────────────────────── specimens ───────────────────────────── */

function SplitFlapSpecimen() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 3200);
    return () => window.clearInterval(id);
  }, []);
  const active = tick % BOARD.length;

  return (
    <Section name="SplitFlapText" hint="Landing hero: what the firm is doing right now. Below it, a status board.">
      <Panel>
        <p className="ui-label mb-3">Right now</p>
        <SplitFlapText words={NOW} fontSize="clamp(16px, 5vw, 30px)" gap={3} padTo={15} cycleDelay={2600} />
      </Panel>
      <Panel className="mt-4 !p-0">
        {BOARD.map((row, i) => {
          const on = i === active;
          return (
            <div
              key={row.no}
              className={`flex items-center gap-3 border-b border-line px-5 py-2.5 last:border-b-0 ${on ? "bg-accent-soft" : ""}`}
            >
              <span className="ui-mono w-6 text-xs text-ink-3">{row.no}</span>
              <span className={`min-w-0 flex-1 truncate text-sm ${on ? "font-medium text-ink" : "text-ink-2"}`}>{row.bot}</span>
              <SplitFlapText
                text={on ? row.verb : i < active ? "DONE" : "QUEUED"}
                fontSize={15}
                gap={2}
                padTo={11}
                align="right"
                flipsPerChar={5}
                stagger={0.03}
                depth={0}
                intro={false}
                textColor={on ? "var(--accent-fg)" : "var(--ink-2)"}
              />
            </div>
          );
        })}
      </Panel>
      <div className="mt-4 flex items-center gap-4">
        <SplitFlapText words={["$74,783.03", "$66,333.03", "$62,309.03"]} charset="numeric" tileStyle="minimal" fontSize={28} gap={1} padTo={10} align="right" />
        <p className="text-xs text-ink-3">tileStyle=&quot;minimal&quot;: no tiles, for a figure inside running text.</p>
      </div>
    </Section>
  );
}

function BlurSpecimen({ theme }: { theme: ThemeName }) {
  const [run, replay] = useReplay();
  return (
    <Section name="BlurText" hint="Landing and page titles." onReplay={replay}>
      <BlurText
        key={`title-${run}`}
        as="h2"
        text={theme === "paper" ? "Good afternoon, Maya." : "Books that close themselves."}
        className="ui-title text-5xl"
        trigger="load"
        delay={110}
        blur={12}
        distance={28}
      />
      <BlurText
        key={`sub-${run}`}
        text="Seven bots keep the books. People sign at every judgment point."
        className="mt-3 max-w-md text-sm text-ink-2"
        trigger="load"
        direction="bottom"
        delay={35}
        blur={6}
        distance={10}
      />
      <BlurText
        key={`mono-${run}`}
        text="WF-2016 · BILL TO PAY"
        className="ui-label mt-4"
        trigger="load"
        animateBy="letters"
        effect="focus"
        delay={18}
        blur={4}
      />
    </Section>
  );
}

function RotatingSpecimen() {
  return (
    <Section name="RotatingText" hint="One rotating word in a headline.">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-3xl font-medium tracking-tight">
        <span>The bots are on</span>
        <RotatingText
          texts={["bill pay", "receivables", "reconciliation", "month-end close"]}
          highlight
          rotationInterval={3200}
          staggerDuration={0.012}
          effect="slide"
        />
      </p>
      <p className="mt-5 flex flex-wrap items-baseline gap-x-2 text-lg text-ink-2">
        <span>Waiting on</span>
        <RotatingText
          texts={["nobody.", "Jordan.", "Maya."]}
          effect="blur"
          rotationInterval={2000}
          splitBy="words"
          mainClassName="font-display text-2xl italic text-accent-fg"
        />
      </p>
    </Section>
  );
}

function DecryptedSpecimen() {
  const [run, replay] = useReplay();
  const row = "grid grid-cols-1 items-baseline gap-x-3 gap-y-1 sm:grid-cols-[4.5rem_minmax(0,1fr)] [&>*:last-child]:max-w-full [&>*:last-child]:overflow-x-auto border-b border-line py-2 last:border-b-0";
  return (
    <Section name="DecryptedText" hint="Bot ids, tool names, extracting states." onReplay={replay}>
      <Panel className="!py-2 font-mono text-[13px]">
        <div className={row}>
          <span className="ui-label">bot</span>
          <DecryptedText
            key={`a-${run}`}
            text="BOT-05 · cash_operations"
            animateOn="view"
            sequential
            speed={32}
            characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_"
            encryptedClassName="text-ink-3"
          />
        </div>
        <div className={row}>
          <span className="ui-label">tool</span>
          <DecryptedText
            key={`b-${run}`}
            text="execute_payment(ACH-20261127-0071)"
            animateOn="view"
            sequential
            revealDirection="center"
            speed={24}
            useOriginalCharsOnly
            scrambleColor="var(--accent-fg)"
          />
        </div>
        <div className={row}>
          <span className="ui-label">state</span>
          <DecryptedText
            text="extracting invoice fields"
            animateOn="view"
            effect="fade"
            sequential
            loop
            loopDelay={1600}
            speed={36}
            useOriginalCharsOnly
            className="text-ink-2"
            encryptedClassName="text-ink-2"
          />
        </div>
        <div className={row}>
          <span className="ui-label">hover</span>
          <DecryptedText text="Great Lakes Restaurant Supply" animateOn="hover" speed={40} maxIterations={8} encryptedClassName="text-ink-3" data-decrypt="hover" />
        </div>
        <div className={row}>
          <span className="ui-label">click</span>
          <DecryptedText
            text="Routing 072000326 · Account ····9026"
            animateOn="click"
            clickMode="toggle"
            sequential
            speed={22}
            characters="0123456789"
            encryptedClassName="text-ink-3"
            data-decrypt="click"
          />
        </div>
      </Panel>
    </Section>
  );
}

function ShinySpecimen() {
  return (
    <Section name="ShinyText" hint="The working label on a running step. Base ink-3, shine ink.">
      <div className="flex items-center gap-3 rounded-[var(--r-ctl)] border border-accent-line bg-surface px-3.5 py-3">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inset-0 animate-ping-slow rounded-full bg-accent" />
          <span className="relative h-2 w-2 rounded-full bg-accent" />
        </span>
        <span className="ui-mono text-xs text-ink-3">05</span>
        <ShinyText text="Working · matching the receipt to the bill" className="text-sm font-medium" speed={2.2} delay={0.4} />
        <span className="ui-mono ml-auto text-xs text-ink-3">00:14</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
        <ShinyText text="EXTRACTING" className="ui-label" speed={1.6} shineWidth={55} />
        <ShinyText text="Reconciling 214 bank lines" className="text-sm" color="var(--accent-fg)" shineColor="var(--ink)" speed={2.6} />
        <ShinyText text="Hover to sweep" className="text-sm" trigger="hover" />
        <ShinyText text="Disabled: base colour only" className="text-sm" disabled />
      </div>
    </Section>
  );
}

function MaskedSpecimen() {
  const [run, replay] = useReplay();
  return (
    <Section name="MaskedHeading" hint="Landing hero. The mesh is accent and leaf over ink, nothing else." onReplay={replay}>
      <MaskedHeading
        key={run}
        text="Books that close themselves"
        tag="h2"
        className="font-display"
        weight={400}
        tracking={-0.02}
        lineHeight={1}
        textScale={0.15}
        align="left"
        trigger="mount"
        duration={1.2}
        stagger={0.1}
      />
      <p className="mt-4 max-w-md text-sm text-ink-2">
        The lettering is a window onto a slow colour mesh. Move the pointer across it for parallax.
      </p>
    </Section>
  );
}

function FoldSpecimen() {
  const [run, replay] = useReplay();
  return (
    <Section name="FoldText" hint="Paper headlines and the plain-English monthly summary." onReplay={replay}>
      <Panel>
        <p className="ui-label mb-3">November close · summary</p>
        <h3 className="font-display text-[2.6rem] leading-[1.05] tracking-[-0.01em]">
          <FoldText key={`h-${run}`} text="November, in plain English" splitBy="word" stagger={0.09} duration={0.8} />
        </h3>
        <p className="mt-4 text-[0.9375rem] leading-7 text-ink-2">
          <FoldText
            key={`p-${run}`}
            splitBy="line"
            hinge="top"
            stagger={0.16}
            duration={0.75}
            foldAngle={86}
            text={
              "You brought in $48,210 and spent $41,730.\nGreen coffee cost rose faster than revenue.\nThree bills are waiting for your signature."
            }
          />
        </p>
        <p className="ui-mono mt-4 text-xs text-ink-3">
          <FoldText key={`m-${run}`} text="CLOSED NOV 30 · SIGNED BY JORDAN" splitBy="char" foldStyle="flip" stagger={0.02} duration={0.5} />
        </p>
      </Panel>
    </Section>
  );
}

function TypeSpecimen() {
  return (
    <Section name="TextType" hint="Assistant replies and terminal lines.">
      <Panel>
        <p className="ui-label mb-2">Client Relations bot</p>
        <div className="min-h-[4.5rem] text-sm leading-6 text-ink">
          <TextType
            as="p"
            text={[
              "Margin is down 5 points because green coffee cost rose faster than revenue this month.",
              "Packline changed its bank details. I have paused that payment until someone verifies it by phone.",
            ]}
            typingSpeed={24}
            deletingSpeed={6}
            deleteMode="select"
            pauseDuration={2600}
            cursorStyle="bar"
            cursorColor="var(--accent)"
          />
        </div>
      </Panel>
      <div className="mt-4 min-h-[3.25rem] rounded-[var(--r-card)] border border-line bg-well px-4 py-3 font-mono text-xs leading-6 text-ink-2">
        <TextType
          as="div"
          prefix="$ "
          prefixColor="var(--ink-4)"
          text={[
            "GET /brief/WF-2016  ->  act: cash_operations",
            "POST /tools/execute_payment  ->  200 ACH-20261127-0071",
            "POST /tools/sync_dashboards  ->  200",
          ]}
          typingSpeed={20}
          deletingSpeed={10}
          pauseDuration={1500}
          typeEffect="fade"
          cursorStyle="block"
          cursorColor="var(--accent)"
        />
      </div>
    </Section>
  );
}

function ScrollSpecimen() {
  return (
    <Section name="ScrollReveal + AnimatedContent" hint="Reveal on scroll inside an inner container, as the portals scroll.">
      <div
        data-scrollbox
        className="h-80 overflow-y-auto rounded-[var(--r-card)] border border-line bg-surface p-6 shadow-card"
        tabIndex={0}
        role="region"
        aria-label="Scroll reveal demo"
      >
        <p className="ui-label">Scroll inside this box</p>
        <AnimatedContent trigger="mount" distance={16} duration={0.6} stagger={0.07} className="mt-4 grid grid-cols-3 gap-3">
          {[
            ["Cash in the bank", "$74.8k"],
            ["Bills to pay", "$25.4k"],
            ["Automation rate", "82%"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[var(--r-ctl)] border border-line bg-raised p-3">
              <p className="ui-label">{label}</p>
              <p className="ui-figure mt-2 text-2xl">{value}</p>
            </div>
          ))}
        </AnimatedContent>
        <p className="mt-4 text-xs text-ink-3">
          Above: trigger=&quot;mount&quot;, staggered children. Below: both components found this box on their own.
        </p>

        <div className="h-28" />
        <ScrollReveal as="p" containerClassName="my-0" textClassName="text-2xl font-medium leading-snug tracking-tight" baseRotation={0} blurStrength={3}>
          Every payment is checked against the vendor file before a cent leaves the account.
        </ScrollReveal>

        <div className="h-16" />
        <AnimatedContent distance={28} duration={0.7} stagger={0.09} threshold={0.15} className="space-y-2">
          {["Remit-to matches the vendor file", "Amount within the approved limit", "Client authorization on record"].map((line) => (
            <div key={line} className="flex items-center gap-3 rounded-[var(--r-ctl)] border border-line bg-raised px-3 py-2.5 text-sm">
              <span className="h-1.5 w-1.5 rounded-[2px] bg-ok" />
              {line}
              <span className="ui-mono ml-auto text-xs text-ink-3">PASS</span>
            </div>
          ))}
        </AnimatedContent>

        <div className="h-16" />
        <ScrollReveal
          as="p"
          mode="enter"
          effect="rise"
          splitBy="lines"
          enableBlur={false}
          baseOpacity={0}
          baseRotation={0}
          stagger={0.12}
          duration={0.7}
          containerClassName="my-0"
          textClassName="font-display text-3xl font-normal leading-tight"
        >
          Then, and only then, the books close.
        </ScrollReveal>

        <div className="h-16" />
        <p className="ui-mono text-xs text-ink-3" data-fold-scroll>
          <FoldText text="CLOSE PACKAGE PUBLISHED · NOV 30" trigger="scroll" splitBy="word" stagger={0.07} duration={0.6} />
        </p>
        <p className="mt-2 text-xs text-ink-3">FoldText with trigger=&quot;scroll&quot; resolves the same container.</p>
        <div className="h-6" />
      </div>
    </Section>
  );
}

function ScrambledSpecimen() {
  return (
    <Section name="ScrambledText" hint="Scramble near the pointer; click sends a ripple.">
      <Panel>
        <p className="ui-label mb-3">Audit trail · hover the line</p>
        <ScrambledText className="text-[13px] leading-6 text-ink-2" radius={70} duration={0.9} speed={0.5} scrambleChars=".:" scrambleColor="var(--accent-fg)">
          WF-2016 · Great Lakes Restaurant Supply · 8,450.00 · due Dec 12 · approved by Jordan 14:02:11 · authorized by Maya 14:06:40 · ACH-20261127-0071
        </ScrambledText>
      </Panel>
    </Section>
  );
}

function PortalCard({ theme }: { theme: ThemeName }) {
  const paper = theme === "paper";
  return (
    <SwapCard>
      <ThemeScope theme={theme} className="flex h-full flex-col bg-surface p-4">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-[2px] bg-accent" />
          <p className="ui-label">{paper ? "Client portal · Maya" : "Employee console · Jordan"}</p>
        </div>
        {paper ? (
          <>
            <p className="font-display mt-3 text-[1.75rem] leading-none">Good afternoon, Maya</p>
            <p className="ui-figure mt-4 text-3xl">$74,783.03</p>
            <p className="mt-1 text-xs text-ink-3">Cash in the bank</p>
            <div className="mt-auto flex items-center justify-between rounded-[var(--r-ctl)] border border-info-line bg-info-soft px-3 py-2 text-xs text-info-fg">
              <span>1 payment needs your signature</span>
              <span className="ui-mono">$8,450.00</span>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-xl font-medium tracking-tight">Command Center</p>
            <div className="mt-3 space-y-1.5 text-xs">
              {[
                ["WF-2016", "Great Lakes Restaurant Supply", "bg-warn"],
                ["WF-2015", "Cordillera Green Coffee", "bg-info"],
                ["WF-2014", "Packline Packaging", "bg-danger"],
              ].map(([id, vendor, dot]) => (
                <div key={id} className="flex items-center gap-2 rounded-[var(--r-ctl)] border border-line bg-raised px-2.5 py-1.5">
                  <span className={`h-1.5 w-1.5 rounded-[2px] ${dot}`} />
                  <span className="ui-mono text-ink-3">{id}</span>
                  <span className="truncate text-ink-2">{vendor}</span>
                </div>
              ))}
            </div>
            <p className="ui-mono mt-auto text-[11px] text-ink-3">3 decisions waiting · oldest 2h</p>
          </>
        )}
      </ThemeScope>
    </SwapCard>
  );
}

function CardSwapSpecimen() {
  const deck = useRef<CardSwapHandle>(null);
  const [front, setFront] = useState(0);
  const names = ["Client portal", "Employee console", "Audit trail"];
  return (
    <Section name="CardSwap" hint="Landing: the two portals' screens. Drag the front card, click one behind, or use the arrow keys.">
      <div className="relative h-[21rem] overflow-clip">
        <CardSwap
          ref={deck}
          width={330}
          height={212}
          cardDistance={44}
          verticalDistance={46}
          depth={80}
          skewAmount={4}
          delay={4200}
          onChange={setFront}
          ariaLabel="Portal screens"
        >
          <PortalCard theme="paper" />
          <PortalCard theme="console" />
          <SwapCard>
            <div className="flex h-full flex-col p-4">
              <p className="ui-label">Audit trail · WF-2016</p>
              <div className="ui-mono mt-3 space-y-1.5 text-[11px] leading-5 text-ink-2">
                <p>14:01:52 document_intelligence extract</p>
                <p>14:01:58 accounting classify 1500</p>
                <p>14:02:11 jordan approve</p>
                <p>14:06:40 maya authorize</p>
                <p className="text-accent-fg">14:06:44 cash_operations execute_payment</p>
              </div>
              <p className="mt-auto text-xs text-ink-3">Every step is signed by a bot or a person.</p>
            </div>
          </SwapCard>
        </CardSwap>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="ui-iconbtn ui-iconbtn-sm ui-iconbtn-outline" aria-label="Previous card" onClick={() => deck.current?.prev()}>
          <span className="ui-btn-icon">
            <ArrowLeft />
          </span>
        </button>
        <button type="button" className="ui-iconbtn ui-iconbtn-sm ui-iconbtn-outline" aria-label="Next card" onClick={() => deck.current?.next()}>
          <span className="ui-btn-icon">
            <ArrowRight />
          </span>
        </button>
        <p className="ui-label ml-2" data-front>
          Front · {names[front]}
        </p>
      </div>
    </Section>
  );
}

function ScrollStackSpecimen() {
  const [done, setDone] = useState(false);
  return (
    <Section name="ScrollStack" hint="Landing: the eight workflow steps. Scroll inside the frame.">
      <div data-stackbox className="h-[30rem] overflow-hidden rounded-[var(--r-card)] border border-line bg-well">
        <ScrollStack
          itemDistance={56}
          itemStackDistance={14}
          stackPosition="7%"
          itemScale={0.025}
          baseScale={0.86}
          dimAmount={0.16}
          holdDistance={60}
          onStackComplete={() => setDone(true)}
        >
          {STEPS.map((step, i) => (
            <ScrollStackItem key={step.name} itemClassName="h-48 p-6">
              <div className="flex h-full flex-col">
                <div className="flex items-center gap-3">
                  <span className="ui-mono text-xs text-ink-3">0{i + 1} / 08</span>
                  <MoveBadge move={step.move} />
                  <span className="ui-label ml-auto">{step.who}</span>
                </div>
                <p className="ui-title mt-4 text-3xl">{step.name}</p>
                <p className="mt-2 max-w-md text-sm text-ink-2">{step.line}</p>
              </div>
            </ScrollStackItem>
          ))}
        </ScrollStack>
      </div>
      <p className="ui-label mt-3" data-stack-state>
        {done ? "onStackComplete fired" : "8 cards · self-scrolling frame"}
      </p>

      <p className="ui-label mb-3 mt-8 text-ink-2">scrollContainer=&quot;nearest&quot; · inside a page that already scrolls</p>
      <div
        data-outerbox
        className="h-80 overflow-y-auto rounded-[var(--r-card)] border border-line bg-surface"
        tabIndex={0}
        role="region"
        aria-label="Month-end close, stacked inside a scrolling page"
      >
        <div className="px-6 pt-6">
          <p className="ui-title text-2xl">Month-end close</p>
          <p className="mt-1 max-w-md text-sm text-ink-2">
            This box stands in for a portal page. The stack below pins against it instead of scrolling on its own.
          </p>
        </div>
        <ScrollStack
          scrollContainer="nearest"
          smoothScroll={false}
          stackPosition={20}
          itemDistance={28}
          itemStackDistance={10}
          itemScale={0.03}
          baseScale={0.9}
          dimAmount={0.14}
          holdDistance={40}
          className="mt-5"
        >
          {CLOSE.map((step, i) => (
            <ScrollStackItem key={step.name} itemClassName="h-28 bg-raised p-4">
              <div className="flex items-center gap-3">
                <span className="ui-mono text-xs text-ink-3">0{i + 1}</span>
                <p className="text-sm font-medium text-ink">{step.name}</p>
                <span className="ml-auto">
                  <MoveBadge move={step.move} />
                </span>
              </div>
              <p className="mt-2 max-w-md text-sm text-ink-2">{step.line}</p>
            </ScrollStackItem>
          ))}
        </ScrollStack>
        <p className="px-6 pb-6 pt-2 text-sm text-ink-3">The page carries on below the stack: the package is published to Maya.</p>
        <div className="h-40" />
      </div>
    </Section>
  );
}

/* ───────────────────────────── page ───────────────────────────── */

function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-8 pb-16 pt-8">
      <header className="pb-8">
        <p className="ui-label">Vendor · React Bits · theme {theme}</p>
        <h1 className="ui-title mt-2 text-4xl">Text, reveal and stack</h1>
        <p className="mt-2 max-w-lg text-sm text-ink-2">
          Thirteen vendored components on the Arbor Ledger tokens. Every colour below resolves from this column&apos;s theme.
        </p>
      </header>
      <SplitFlapSpecimen />
      <BlurSpecimen theme={theme} />
      <RotatingSpecimen />
      <DecryptedSpecimen />
      <ShinySpecimen />
      <MaskedSpecimen />
      <FoldSpecimen />
      <TypeSpecimen />
      <ScrollSpecimen />
      <ScrambledSpecimen />
      <CardSwapSpecimen />
      <ScrollStackSpecimen />
    </ThemeScope>
  );
}

export default function ReactBitsTextPage() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
