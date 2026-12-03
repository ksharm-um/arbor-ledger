"use client";

/**
 * Vendor showcase: React Bits "surfaces" set, rendered in both themes with Arbor Ledger content.
 * Test bench and reference for docs/vendor/reactbits-surfaces.md. Not linked from the product navigation.
 */
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bot,
  CalendarCheck,
  Check,
  FileText,
  Landmark,
  LockKeyhole,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { BorderGlow } from "@/components/vendor/reactbits/BorderGlow";
import { ClickSpark, type ClickSparkHandle } from "@/components/vendor/reactbits/ClickSpark";
import { Folder, type FolderEntry } from "@/components/vendor/reactbits/Folder";
import { GlareHover } from "@/components/vendor/reactbits/GlareHover";
import { GradualBlur } from "@/components/vendor/reactbits/GradualBlur";
import { MagicBento, type MagicBentoItem } from "@/components/vendor/reactbits/MagicBento";
import { Magnet } from "@/components/vendor/reactbits/Magnet";
import { SpotlightCard } from "@/components/vendor/reactbits/SpotlightCard";
import { StarBorder } from "@/components/vendor/reactbits/StarBorder";
import { ThemeScope, type ThemeName } from "@/lib/theme";

function Section({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-7">
      <div className="mb-4 flex items-baseline justify-between gap-6">
        <p className="ui-label shrink-0">{label}</p>
        {note ? <p className="max-w-[46ch] text-right text-xs leading-5 text-ink-3">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

// ───────────────────────────── SpotlightCard ─────────────────────────────
const BOT_CARDS = [
  { number: "04", name: "Accounting", role: "Categorize & reconcile", runs: "212 lines coded", waiting: "0 waiting" },
  { number: "05", name: "Cash Operations", role: "AP / AR & payments", runs: "3 bills queued", waiting: "1 needs you" },
  { number: "06", name: "Controller", role: "Verify & close", runs: "Close at 82%", waiting: "2 flags" },
];

function BotCards({ theme }: { theme: ThemeName }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {BOT_CARDS.map((bot) => (
        <SpotlightCard key={bot.number} data-demo={`${theme}-spot-${bot.number}`} className="flex min-h-36 flex-col">
          <div className="flex items-center justify-between">
            <span className="ui-mono text-xs text-ink-3">{bot.number}</span>
            <span className="h-1.5 w-1.5 rounded-[2px] bg-accent" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[0.9375rem] font-medium tracking-tight text-ink">{bot.name}</p>
          <p className="text-[0.8125rem] text-ink-3">{bot.role}</p>
          <div className="mt-auto flex items-center justify-between pt-4">
            <span className="ui-mono text-[0.6875rem] text-ink-2">{bot.runs}</span>
            <span className="ui-mono text-[0.6875rem] text-ink-3">{bot.waiting}</span>
          </div>
        </SpotlightCard>
      ))}
    </div>
  );
}

// ───────────────────────────── BorderGlow ─────────────────────────────
function DecisionCard({ theme, animated }: { theme: ThemeName; animated?: boolean }) {
  return (
    <BorderGlow animated={animated} className="w-full">
      <div data-demo={`${theme}-glow${animated ? "-sweep" : ""}`} className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="ui-label">{animated ? "Animated sweep" : "Needs a decision"}</p>
          <Badge tone="amber" dot>
            Employee review
          </Badge>
        </div>
        <p className="mt-3 text-[0.9375rem] font-medium tracking-tight text-ink">Great Lakes Restaurant Supply</p>
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">
          Walk-in cooler, $8,450.00. Above the $2,500 capitalization threshold: expense it or book it to 1500 Equipment?
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Button size="sm" icon={<Check />} onClick={() => undefined}>
            Capitalize
          </Button>
          <Button size="sm" variant="secondary" onClick={() => undefined}>
            Expense
          </Button>
          <span className="ui-mono ml-auto text-[0.6875rem] text-ink-3">WF-2016 · POL-B1</span>
        </div>
      </div>
    </BorderGlow>
  );
}

// ───────────────────────────── GlareHover ─────────────────────────────
const THUMBS = [
  { id: "INV-2291", vendor: "Great Lakes Supply", lines: [88, 72, 80, 46] },
  { id: "INV-0417", vendor: "Cordillera Coffee", lines: [70, 84, 58, 76] },
  { id: "RCPT-1124", vendor: "Packline Packaging", lines: [82, 60, 74, 52] },
];

function Thumbnails({ theme }: { theme: ThemeName }) {
  return (
    <div className="flex flex-wrap gap-3">
      {THUMBS.map((doc) => (
        <figure key={doc.id} className="w-[7.25rem]">
          <GlareHover
            width="100%"
            height="9.25rem"
            background="var(--raised)"
            borderColor="var(--line)"
            borderRadius="8px"
            className="place-items-stretch"
          >
            <div data-demo={`${theme}-thumb-${doc.id}`} className="flex h-full flex-col gap-1.5 p-3">
              <span className="ui-mono text-[0.5625rem] text-ink-3">{doc.id}</span>
              <span className="mb-1 h-1.5 w-2/3 rounded-full bg-ink-4" />
              {doc.lines.map((width, index) => (
                <span key={index} className="h-1 rounded-full bg-line-2" style={{ width: `${width}%` }} />
              ))}
              <span className="mt-auto flex items-center justify-between">
                <span className="h-1 w-8 rounded-full bg-line-2" />
                <span className="h-1.5 w-10 rounded-full bg-ink-3" />
              </span>
            </div>
          </GlareHover>
          <figcaption className="mt-1.5 truncate text-xs text-ink-3">{doc.vendor}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Voucher({ theme }: { theme: ThemeName }) {
  return (
    <GlareHover
      width="100%"
      background="var(--surface)"
      borderColor="var(--line-2)"
      glareAngle={-60}
      glareSize={24}
      className="place-items-stretch"
    >
      <div data-demo={`${theme}-voucher`} className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between">
          <p className="ui-label">Payment voucher</p>
          <span className="ui-mono text-[0.6875rem] text-ink-3">ACH-20261127-0071</span>
        </div>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[0.8125rem] text-ink-3">Pay to</p>
            <p className="text-[0.9375rem] font-medium tracking-tight text-ink">Great Lakes Restaurant Supply</p>
          </div>
          <p className="ui-figure text-3xl">$8,450.00</p>
        </div>
        <div className="flex items-center justify-between border-t border-dashed border-line-2 pt-3">
          <span className="ui-mono text-[0.6875rem] text-ink-3">Authorized by Maya Chen · Nov 27</span>
          <Badge tone="emerald" dot>
            Sent
          </Badge>
        </div>
      </div>
    </GlareHover>
  );
}

// ───────────────────────────── ClickSpark ─────────────────────────────
function Sparks({ theme }: { theme: ThemeName }) {
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const spark = useRef<ClickSparkHandle>(null);

  const authorize = () => {
    if (busy || sent) return;
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setSent(true);
      spark.current?.spark();
    }, 700);
  };

  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="ui-card ui-card-pad">
        <p className="ui-label mb-1">On press</p>
        <p className="mb-4 text-[0.8125rem] leading-5 text-ink-2">
          Wrap a quiet control. Sparks leave the pointer the moment it lands.
        </p>
        <ClickSpark className="inline-flex h-auto w-auto">
          <Button
            data-demo={`${theme}-approve`}
            variant="secondary"
            icon={approved ? <Check /> : undefined}
            onClick={() => setApproved((value) => !value)}
          >
            {approved ? "Approved" : "Approve bill"}
          </Button>
        </ClickSpark>
      </div>
      <div className="ui-card ui-card-pad">
        <p className="ui-label mb-1">On success</p>
        <p className="mb-4 text-[0.8125rem] leading-5 text-ink-2">
          Anchor it to a corner of a filled button and call spark() once the payment went out.
        </p>
        <span className="relative inline-flex">
          <Button
            data-demo={`${theme}-authorize`}
            variant="success"
            icon={<LockKeyhole />}
            loading={busy}
            onClick={authorize}
          >
            {sent ? "Authorized" : "Authorize $8,450.00"}
          </Button>
          {/* Zero-size anchor on the top-right corner: accent sparks cannot be seen over an accent-filled button. */}
          <ClickSpark
            ref={spark}
            sparkCount={5}
            spread={130}
            direction={45}
            className="pointer-events-none absolute right-0 top-0 h-0 w-0"
          />
        </span>
      </div>
    </div>
  );
}

// ───────────────────────────── GradualBlur ─────────────────────────────
const FEED = [
  ["14:02:11", "Cash Operations", "queued ACH-20261127-0071 · $8,450.00"],
  ["14:01:58", "Controller", "verified three-way match on INV-2291"],
  ["14:01:40", "Accounting", "coded INV-2291 to 1500 Equipment"],
  ["14:01:12", "Document Intelligence", "extracted 14 fields from INV-2291.pdf"],
  ["13:58:03", "Client Relations", "asked Maya for the receipt on $148.00"],
  ["13:57:41", "Accounting", "matched 22 bank lines to the ledger"],
  ["13:55:19", "Controller", "flagged a changed remit-to on Packline"],
  ["13:52:07", "Chief of Staff", "opened WF-2016 · pay bills due this week"],
  ["13:49:30", "Learning & Optimization", "promoted rule R-118 after 12 clean runs"],
  ["13:44:02", "Cash Operations", "sent reminder on AR-0932, 14 days overdue"],
  ["13:41:55", "Document Intelligence", "filed November bank statement"],
];

function LiveFeed({ theme }: { theme: ThemeName }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="ui-card relative h-60 overflow-hidden">
        <div data-demo={`${theme}-feed`} className="h-full overflow-y-auto px-4 py-3">
          <p className="ui-label mb-2">Live feed · bottom edge, autoHide</p>
          <ul className="space-y-2.5">
            {FEED.map(([time, bot, text]) => (
              <li key={time} className="flex gap-3 text-[0.8125rem] leading-5">
                <span className="ui-mono shrink-0 text-[0.6875rem] text-ink-3">{time}</span>
                <span className="min-w-0 text-ink-2">
                  <span className="font-medium text-ink">{bot}</span> {text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <GradualBlur position="bottom" height="4.5rem" tint="var(--surface)" autoHide />
      </div>

      <div className="ui-card relative h-60 overflow-hidden">
        <div data-demo={`${theme}-bills`} className="h-full overflow-y-auto">
          <div className="sticky top-0 z-[3] flex items-center justify-between border-b border-line bg-surface px-4 py-2.5">
            <p className="ui-label">Open bills · under a sticky header</p>
            <span className="ui-mono text-[0.6875rem] text-ink-3">11</span>
          </div>
          <ul className="px-4 py-1">
            {FEED.map(([time, bot], index) => (
              <li key={time} className="flex items-center justify-between border-b border-line py-2.5 text-[0.8125rem] last:border-b-0">
                <span className="text-ink">{bot}</span>
                <span className="ui-mono text-xs text-ink-2">{(1136.5 + index * 731.25).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
              </li>
            ))}
          </ul>
        </div>
        <GradualBlur position="top" height="2.5rem" strength={1} autoHide style={{ top: "2.3125rem" }} />
      </div>
    </div>
  );
}

// ───────────────────────────── MagicBento ─────────────────────────────
const GUARD = [
  { letter: "A", label: "Automate", bar: "bg-ok", share: 82 },
  { letter: "B", label: "Employee", bar: "bg-warn", share: 11 },
  { letter: "C", label: "Client", bar: "bg-info", share: 5 },
  { letter: "D", label: "Blocked", bar: "bg-danger", share: 2 },
];

const BENTO: MagicBentoItem[] = [
  {
    id: "bills",
    label: "Payables",
    icon: <FileText />,
    title: "Bills read, coded and queued",
    description: "Every invoice is extracted, matched to its PO and booked before anyone opens the inbox.",
    colSpan: 2,
    rowSpan: 2,
    visual: (
      <div className="flex flex-col justify-center gap-0 font-mono text-[0.6875rem]">
        {[
          ["Great Lakes Restaurant Supply", "1500", "8,450.00"],
          ["Cordillera Green Coffee", "5010", "4,024.00"],
          ["Packline Packaging", "5030", "1,136.50"],
          ["Lakeshore Utilities", "6110", "612.18"],
        ].map(([vendor, account, amount]) => (
          <div key={vendor} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
            <span className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-accent" />
            <span className="min-w-0 flex-1 truncate font-sans text-[0.8125rem] text-ink">{vendor}</span>
            <span className="text-ink-3">{account}</span>
            <span className="w-16 text-right text-ink-2">{amount}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "bots",
    label: "Workforce",
    icon: <Bot />,
    title: "Seven bots, one ledger",
    description: "Each has one job and hands off in the open.",
    colSpan: 2,
    visual: (
      <div className="flex items-center">
        {["01", "02", "03", "04", "05", "06", "07"].map((number, index) => (
          <div key={number} className="flex flex-1 items-center last:flex-none">
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-[5px] border font-mono text-[0.625rem] ${
                index < 5 ? "border-accent-line bg-accent-soft text-accent-fg" : "border-line-2 text-ink-3"
              }`}
            >
              {number}
            </span>
            {index < 6 ? <span className={`h-px flex-1 ${index < 4 ? "bg-accent-line" : "bg-line-2"}`} /> : null}
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "guard",
    label: "Guardrails",
    icon: <ShieldCheck />,
    title: "Human sign-off",
    visual: (
      <div className="flex flex-col justify-center gap-1.5">
        {GUARD.map((row) => (
          <div key={row.letter} className="flex items-center gap-2">
            <span className="w-3 font-mono text-[0.625rem] text-ink-3">{row.letter}</span>
            <span className="h-1 flex-1 overflow-hidden rounded-[2px] bg-line">
              <span className={`block h-full ${row.bar}`} style={{ width: `${Math.max(row.share, 4)}%` }} />
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "close",
    label: "Month-end",
    icon: <CalendarCheck />,
    title: "Closed in 3 days",
    visual: (
      <div className="flex items-end gap-1.5">
        <span className="ui-figure text-[2rem]">3.2</span>
        <span className="pb-0.5 font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-3">days · was 11</span>
      </div>
    ),
  },
  {
    id: "pay",
    label: "Payments",
    icon: <Landmark />,
    title: "Money moves on two keys",
    description: "A bot prepares the run. A person authorizes it.",
    colSpan: 2,
    visual: (
      <div className="flex items-center gap-3">
        <span className="ui-figure text-2xl">$13,610.50</span>
        <span className="h-px flex-1 border-t border-dashed border-line-2" />
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-3">3 bills · ACH</span>
      </div>
    ),
  },
  {
    id: "audit",
    label: "Audit trail",
    icon: <ScrollText />,
    title: "Every step on the record",
    description: "Who decided what, on which evidence.",
    colSpan: 2,
    visual: (
      <div className="flex flex-col justify-center gap-1 font-mono text-[0.625rem] leading-4 text-ink-3">
        <span>
          14:01:40 <span className="text-ink-2">accounting</span> coded INV-2291 → 1500
        </span>
        <span>
          14:01:58 <span className="text-ink-2">controller</span> verified 3-way match
        </span>
        <span>
          14:02:11 <span className="text-ink-2">maya.chen</span> authorized ACH-0071
        </span>
      </div>
    ),
  },
];

// ───────────────────────────── Folder ─────────────────────────────
const FOLDERS: { label: string; count: string; items: FolderEntry[] }[] = [
  {
    label: "Bills",
    count: "38 files",
    items: [
      { title: "INV-2291", description: "Great Lakes Restaurant Supply" },
      { title: "INV-0417", description: "Cordillera Green Coffee" },
      { title: "INV-7730", description: "Packline Packaging" },
    ],
  },
  {
    label: "Receipts",
    count: "112 files",
    items: [{ title: "RCPT-1124", description: "$148.00 · Nov 24" }, { title: "RCPT-1119" }, { title: "RCPT-1102" }],
  },
  {
    label: "Statements",
    count: "11 files",
    items: [{ title: "November", description: "Operating ·· 4471" }, { title: "October" }],
  },
  {
    label: "Contracts",
    count: "6 files",
    items: [{ title: "Lease 2026", description: "412 Wabash Ave" }, { title: "Roaster MSA" }, { title: "Payroll terms" }],
  },
];

function Folders({ theme }: { theme: ThemeName }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-4 gap-2 px-12 pb-2 pt-12">
      {FOLDERS.map((folder) => (
        <div key={folder.label} className={`flex flex-col items-center gap-3 ${open === folder.label ? "relative z-10" : ""}`}>
          <span data-demo={`${theme}-folder-${folder.label}`}>
            <Folder
              label={folder.label}
              items={folder.items}
              size={0.6}
              tabPosition="left"
              draggable={false}
              open={open === folder.label}
              onOpenChange={(next) => setOpen(next ? folder.label : null)}
            />
          </span>
          <span className="ui-mono text-[0.6875rem] text-ink-3">{folder.count}</span>
        </div>
      ))}
    </div>
  );
}

function FolderVariants({ theme }: { theme: ThemeName }) {
  return (
    <div className="mt-8 grid grid-cols-3 gap-2 border-t border-dashed border-line pt-8">
      {(
        [
          { caption: "variant=matte", props: { variant: "matte" as const } },
          { caption: "mode=book", props: { mode: "book" as const } },
          { caption: "variant=glass · WebGL2", props: { variant: "glass" as const } },
        ] as const
      ).map((entry) => (
        <div key={entry.caption} className="flex flex-col items-center gap-3">
          <span data-demo={`${theme}-folder-${entry.caption}`}>
            <Folder label="Bills" items={FOLDERS[0].items} size={0.6} tabPosition="left" draggable={false} {...entry.props} />
          </span>
          <span className="ui-label">{entry.caption}</span>
        </div>
      ))}
    </div>
  );
}

// ───────────────────────────── page ─────────────────────────────
function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 overflow-clip bg-canvas px-8 pb-16 pt-8">
      <header className="pb-7">
        <p className="ui-label">React Bits · surfaces · {theme}</p>
        <h1 className="ui-title mt-2 text-[calc(1.75rem*var(--title-scale))]">Light, glare and pull</h1>
        <p className="mt-2 max-w-[60ch] text-sm text-ink-2">
          Nine vendored surface effects with the product&apos;s own content. Every light is the accent; nothing here
          introduces a second hue.
        </p>
      </header>

      <Section label="SpotlightCard" note="Bot cards in AI Workforce, portal chooser on the landing page. Move the pointer across a card.">
        <BotCards theme={theme} />
      </Section>

      <Section label="BorderGlow" note="The one card on a page that needs a decision. The edge lights up as the pointer nears it.">
        <div className="grid sm:grid-cols-2 gap-3">
          <DecisionCard theme={theme} />
          <DecisionCard theme={theme} animated />
        </div>
      </Section>

      <Section label="StarBorder" note="Primary call to action and live items. One light, the accent, travelling the outline.">
        <div className="flex flex-wrap items-center gap-4">
          <StarBorder data-demo={`${theme}-star-cta`}>
            Open the console
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </StarBorder>
          <StarBorder
            as="div"
            hover="brighten"
            clickPulse={false}
            duration={6}
            className="flex-col items-start gap-1 px-4 py-3 text-left rounded-[var(--r-card)]"
          >
            <span className="ui-label">Live · month-end close</span>
            <span className="text-[0.8125rem] font-medium text-ink">Controller is reconciling 22 bank lines</span>
          </StarBorder>
          <StarBorder
            as="span"
            hover="none"
            clickPulse={false}
            duration={3}
            thickness={1}
            glow={0.4}
            className="rounded-full px-3 py-1 font-mono text-[0.65625rem] uppercase tracking-[0.08em]"
          >
            Live
          </StarBorder>
        </div>
      </Section>

      <Section label="GlareHover" note="Document thumbnails and the payment voucher. Hover to send the streak across.">
        <div className="grid md:grid-cols-[auto_minmax(0,1fr)] items-start gap-6">
          <Thumbnails theme={theme} />
          <Voucher theme={theme} />
        </div>
      </Section>

      <Section label="ClickSpark" note="A successful Approve or Authorize. Small, accent, gone in under half a second.">
        <Sparks theme={theme} />
      </Section>

      <Section label="Magnet" note="Landing call to action. The button leans toward the pointer inside a 60px field, 10px at most.">
        <div className="flex items-center gap-6 rounded-[var(--r-card)] border border-dashed border-line-2 px-6 py-8">
          <Magnet padding={60} magnetStrength={3} maxOffset={10} data-demo={`${theme}-magnet`}>
            <Button size="lg" iconRight={<ArrowRight />} onClick={() => undefined}>
              Enter as Maya
            </Button>
          </Magnet>
          <p className="max-w-[34ch] text-[0.8125rem] leading-5 text-ink-3">
            Pointer only. Touch input and reduced motion leave the button where it is.
          </p>
        </div>
      </Section>

      <Section label="GradualBlur" note="Bottom of the live feed, and the rows sliding under a sticky header. Scroll either panel.">
        <LiveFeed theme={theme} />
      </Section>

      <Section label="MagicBento" note="Landing page, what the firm does. Typed items with your own artwork; the edge light follows the pointer across the grid.">
        <div data-demo={`${theme}-bento`}>
          <MagicBento items={BENTO} rowHeight={168} />
        </div>
      </Section>

      <Section label="Folder" note="Client Documents. Hover to peek, click to open, click a sheet to bring it forward.">
        <Folders theme={theme} />
        <FolderVariants theme={theme} />
      </Section>
    </ThemeScope>
  );
}

export default function RbSurfacesShowcase() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
