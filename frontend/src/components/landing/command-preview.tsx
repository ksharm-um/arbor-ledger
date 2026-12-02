"use client";

/**
 * The hero's product preview: a composed, static miniature of the employee Command Center (rail, command bar,
 * status strip, the Chief of Staff briefing, the three-lane board, the live handoff feed), drawn at a fixed design
 * size and scaled to the frame like a screenshot. Below 640px it switches to the portal's phone layout, so the
 * preview stays legible. A light travels the frame's border: the bots are at work.
 * It is a picture: inert, hidden from screen readers, described in the figure caption. The data is fictional.
 */
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  Bot,
  CalendarCheck,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  Search,
  Settings,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { BotAvatar, GuardrailBadge, Marker } from "@/components/domain";
import { SegmentBar, ToolCall, WhoseMove, type MeterTone, type WhoseMoveProps } from "@/components/fx";
import { ArborMark } from "@/components/shell/Logo";
import { BorderBeam } from "@/components/vendor/magicui/border-beam";
import type { BotId, GuardrailClass } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Design sizes of the two layouts; the miniature is scaled from these to the frame's width. The wide window is cropped
 * like a screenshot: the board's second row and the feed run on past its bottom edge, so the rail (pinned to the
 * bottom, as in the portal) keeps an ordinary gap under its nav instead of a tall empty band.
 */
const WIDE = { width: 1240, height: 650 } as const;
const COMPACT = { width: 600, height: 604 } as const;
/** Below this frame width the phone layout is used. */
const COMPACT_BELOW = 640;

// ───────────────────────────── rail ─────────────────────────────
const NAV: { group: string; items: { label: string; icon: LucideIcon; active?: boolean; count?: number }[] }[] = [
  {
    group: "Operate",
    items: [
      { label: "Command Center", icon: LayoutDashboard, active: true },
      { label: "Clients", icon: Users },
      { label: "Workflows", icon: Workflow, count: 2 },
    ],
  },
  {
    group: "Fleet",
    items: [
      { label: "AI Workforce", icon: Bot },
      { label: "Knowledge & Learning", icon: BookOpen },
    ],
  },
  {
    group: "Firm",
    items: [
      { label: "Messages", icon: MessagesSquare },
      { label: "Firm admin", icon: Settings },
    ],
  },
];

function Rail() {
  return (
    <div className="flex w-[216px] shrink-0 flex-col border-r border-line">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
        <ArborMark size={20} />
        <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink">Arbor Ledger</span>
      </div>
      <div className="flex-1 space-y-5 px-2.5 py-4">
        {NAV.map((section) => (
          <div key={section.group}>
            <p className="px-2.5 pb-1.5 text-[11.5px] font-medium text-ink-3">{section.group}</p>
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={cn(
                    "relative flex h-8 items-center gap-2.5 rounded-[7px] px-2.5 text-[13px]",
                    item.active ? "bg-hover font-medium text-ink" : "text-ink-2",
                  )}
                >
                  {item.active ? <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" /> : null}
                  <Icon className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.count ? <span className="font-mono text-[11px] text-warn-fg">{item.count}</span> : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {/* the portal's status rows: 32px rows with hairlines between them */}
      <div className="divide-y divide-line border-t border-line px-5 py-1 text-[12px]">
        {[
          ["Period", "November 2026"],
          ["AI mode", "Simulation"],
          ["Date", "Mon, Nov 30, 2026"],
        ].map(([label, value]) => (
          <div key={label} className="flex h-8 items-center justify-between gap-3">
            <span className="font-medium text-ink-3">{label}</span>
            <span className="flex items-center gap-1.5 text-ink-2">
              {label === "AI mode" ? <Marker /> : null}
              {value}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line-2 text-[11px] font-medium text-ink-2">
          JR
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-medium text-ink">Jordan Reyes</span>
          <span className="block text-[11.5px] text-ink-3">Controller</span>
        </span>
      </div>
    </div>
  );
}

// ───────────────────────────── page parts ─────────────────────────────
const STATS: { label: string; value: string; tone?: "warn" | "danger" | "info" }[] = [
  { label: "Decisions waiting", value: "2", tone: "warn" },
  { label: "Blocked", value: "1", tone: "danger" },
  { label: "Waiting on clients", value: "1", tone: "info" },
  { label: "Active workflows", value: "4" },
  { label: "Auto-completed", value: "6" },
  { label: "Hours saved (30d)", value: "10.9h" },
  { label: "Automation rate", value: "64%" },
];

const STAT_TONE = { warn: "text-warn-fg", danger: "text-danger-fg", info: "text-info-fg" } as const;

function StatusStrip({ count }: { count: number }) {
  return (
    <div
      className="grid divide-x divide-line rounded-[10px] border border-line bg-surface"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {STATS.slice(0, count).map((stat) => (
        <div key={stat.label} className="min-w-0 px-4 py-3">
          <p className="truncate text-[11.5px] text-ink-3">{stat.label}</p>
          <p
            className={cn(
              "mt-2 text-[24px] font-medium leading-none tracking-[-0.04em] tabular-nums",
              stat.tone ? STAT_TONE[stat.tone] : "text-ink",
            )}
          >
            {stat.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function PageHead({ action }: { action: boolean }) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[12px] text-ink-3">
          <span className="size-1.5 rounded-[2px] bg-accent" />
          November 2026
        </p>
        <p className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.03em] text-ink">Command Center</p>
        <p className="mt-1 text-[13px] text-ink-3">
          Mon, Nov 30, 2026 · Signed in as <span className="text-ink-2">Jordan Reyes</span>, Controller
        </p>
      </div>
      {action ? (
        <span className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[7px] bg-invert px-3.5 text-[13px] font-medium text-on-invert">
          <CalendarCheck className="size-4" strokeWidth={1.75} />
          Start month-end close
        </span>
      ) : null}
    </div>
  );
}

function Briefing() {
  return (
    <div className="rounded-[10px] border border-line bg-surface px-5 py-4">
      <p className="flex items-center gap-2 text-[12px] text-ink-3">
        Morning briefing
        <BotAvatar bot="chief_of_staff" size="xs" />
        Chief of Staff
      </p>
      <p className="mt-1.5 text-[15px] font-medium text-ink">Two decisions need you, and one payment is blocked.</p>
      <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-ink-2">
        <li className="flex items-center gap-2">
          <GuardrailBadge klass="D" compact />
          <span className="truncate">Kerrytown Coffee Roasters: verify Packline Supply Co.&apos;s new bank details by phone</span>
        </li>
        <li className="flex items-center gap-2">
          <GuardrailBadge klass="B" compact />
          <span className="truncate">Review the entry for Great Lakes Restaurant Supply, $8,450.00</span>
        </li>
        <li className="flex items-center gap-2">
          <span className="grid size-4 shrink-0 place-items-center">
            <Marker />
          </span>
          <span className="truncate">November close not started for 3 clients</span>
        </li>
      </ul>
    </div>
  );
}

interface CardSpec {
  id: string;
  client: string;
  title: string;
  step: number;
  tone: MeterTone;
  who: WhoseMoveProps["who"];
  label: string;
  klass?: GuardrailClass;
  bot?: BotId;
}

const LANES: { title: string; marker: "amber" | "teal" | "blue"; cards: CardSpec[] }[] = [
  {
    title: "Needs you",
    marker: "amber",
    cards: [
      {
        id: "WF-2017",
        client: "Kerrytown Coffee",
        title: "Review entry: Great Lakes Restaurant Supply, $8,450.00",
        step: 3,
        tone: "warn",
        who: "employee",
        label: "Needs you",
        klass: "B",
      },
      {
        id: "WF-2016",
        client: "Huron Valley HVAC",
        title: "Approve rule: Ann Arbor Sign Co. to 6400 Marketing",
        step: 7,
        tone: "warn",
        who: "employee",
        label: "Needs you",
        klass: "B",
      },
    ],
  },
  {
    title: "Running",
    marker: "teal",
    cards: [
      {
        id: "WF-2020",
        client: "Northside Dental",
        title: "Henry Schein Dental, INV-7730, $2,318.40",
        step: 1,
        tone: "accent",
        who: "bot",
        label: "Document Intelligence",
        bot: "document_intelligence",
      },
    ],
  },
  {
    title: "Waiting on client / blocked",
    marker: "blue",
    cards: [
      {
        id: "WF-2018",
        client: "Kerrytown Coffee",
        title: "Mitten Coffee Importers, MC-5582, $4,024.00",
        step: 4,
        tone: "info",
        who: "client",
        label: "Waiting on Maya Okafor",
        klass: "C",
      },
      {
        id: "WF-2019",
        client: "Kerrytown Coffee",
        title: "Packline Supply Co., PL-88417, $1,136.50",
        step: 3,
        tone: "danger",
        who: "blocked",
        label: "Bank details changed",
        klass: "D",
      },
    ],
  },
];

function WorkflowCard({ card }: { card: CardSpec }) {
  const working = card.who === "bot";
  return (
    <div className={cn("rounded-[8px] border bg-surface p-3", working ? "border-accent-line" : "border-line")}>
      <div className="flex items-center gap-2 text-[11px] leading-4">
        <span className="font-mono text-ink-3">{card.id}</span>
        {card.klass ? <GuardrailBadge klass={card.klass} compact /> : null}
        <span className="ml-auto truncate text-ink-3">{card.client}</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-[12.5px] font-medium leading-[1.35] text-ink">{card.title}</p>
      <SegmentBar className="mt-2.5" size="xs" total={8} value={card.step} activeIndex={card.step} tone={card.tone} />
      <div className="mt-2 flex items-center gap-2">
        {card.bot ? <BotAvatar bot={card.bot} size="xs" state="working" /> : null}
        <WhoseMove who={card.who} label={card.label} className="text-[11.5px] leading-4" />
      </div>
    </div>
  );
}

function Lane({ lane, limit }: { lane: (typeof LANES)[number]; limit?: number }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 pb-2 text-[12px] font-medium text-ink-2">
        <Marker tone={lane.marker} />
        <span className="truncate">{lane.title}</span>
        <span className="font-mono text-[11px] text-ink-3">{lane.cards.length}</span>
      </p>
      <div className="space-y-2">
        {lane.cards.slice(0, limit).map((card) => (
          <WorkflowCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}

/** One story, newest first: the Packline invoice from upload to the class D pause. The window crops below the fourth. */
const FEED: { time: string; actor: string; bot?: BotId; title: string; tool?: string; node: "plain" | "danger" }[] = [
  { time: "now", actor: "Controller bot", bot: "controller", title: "Paused the Packline Supply Co. payment: bank details changed", node: "danger" },
  { time: "1m", actor: "Accounting bot", bot: "accounting", title: "Proposed JE-00512, Dr 5020 Packaging $1,136.50", tool: "propose_journal_entry", node: "plain" },
  { time: "1m", actor: "Document Intelligence bot", bot: "document_intelligence", title: "Extracted invoice PL-88417 from Packline Supply Co.", tool: "submit_extraction", node: "plain" },
  { time: "4m", actor: "Maya Okafor", title: "Uploaded packline-bank-change.pdf", node: "plain" },
];

const NODE = { plain: "rounded-full bg-ink-4", danger: "rounded-[2px] bg-danger" } as const;

function Feed() {
  return (
    <div className="rounded-[10px] border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-[13px] font-semibold text-ink">Live handoffs</span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-ink-3">
          <Marker tone="teal" />
          Live
        </span>
      </div>
      <ol className="px-4 py-1.5">
        {FEED.map((event) => (
          <li key={`${event.time}-${event.title}`} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-2">
            <span className="pt-2.5 font-mono text-[10.5px] text-ink-3">{event.time}</span>
            <div className="relative border-l border-line py-2 pl-3">
              <span className={cn("absolute -left-[3.5px] top-[0.9rem] size-1.5", NODE[event.node])} />
              <p className="flex items-center gap-1.5 text-[11px] leading-4 text-ink-3">
                <BotAvatar bot={event.bot ?? event.actor} size="xs" />
                <span className="truncate">{event.actor}</span>
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] leading-[1.35] text-ink">{event.title}</p>
              {event.tool ? <ToolCall name={event.tool} className="mt-1.5 max-w-full" /> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ───────────────────────────── the two layouts ─────────────────────────────
function WideConsole() {
  return (
    <div className="flex h-full w-full bg-canvas text-ink">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-8">
          <span className="flex h-8 w-[360px] items-center gap-2 rounded-[7px] border border-line bg-field px-2.5 text-[13px] text-ink-4">
            <Search className="size-4 text-ink-3" strokeWidth={1.75} />
            Search clients, workflows, bills…
            <span className="ui-kbd ml-auto">⌘K</span>
          </span>
          <span className="ml-auto grid size-8 place-items-center text-ink-3">
            <Bell className="size-4" strokeWidth={1.75} />
          </span>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-line-2 px-3 text-[13px] font-medium text-ink">
            <Marker tone="teal" />
            Ask Grok
          </span>
        </div>

        <div className="min-h-0 flex-1 px-8 pt-6">
          <PageHead action />
          <div className="mt-5">
            <StatusStrip count={7} />
          </div>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_272px] gap-6">
            <div className="min-w-0">
              <Briefing />
              <div className="mt-4 grid grid-cols-3 gap-3">
                {LANES.map((lane) => (
                  <Lane key={lane.title} lane={lane} />
                ))}
              </div>
            </div>
            <Feed />
          </div>
        </div>
      </div>
    </div>
  );
}

function CompactConsole() {
  return (
    <div className="flex h-full w-full flex-col bg-canvas text-ink">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-5">
        <Menu className="size-4 text-ink-2" strokeWidth={1.75} />
        <ArborMark size={18} />
        <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink">Arbor Ledger</span>
        <span className="ml-auto grid size-8 place-items-center text-ink-3">
          <Search className="size-4" strokeWidth={1.75} />
        </span>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-line-2 px-3 text-[13px] font-medium text-ink">
          <Marker tone="teal" />
          Ask Grok
        </span>
      </div>
      <div className="min-h-0 flex-1 space-y-4 px-5 pt-5">
        <PageHead action={false} />
        <StatusStrip count={3} />
        <Briefing />
        <div className="grid grid-cols-2 gap-3">
          <Lane lane={LANES[0]} limit={1} />
          <Lane lane={LANES[1]} limit={1} />
        </div>
      </div>
    </div>
  );
}

export function CommandPreview({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const observer = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const compact = width > 0 && width < COMPACT_BELOW;
  const design = compact ? COMPACT : WIDE;
  const scale = width > 0 ? width / design.width : 0;

  return (
    <figure className={cn("relative", className)}>
      {/* overflow-hidden: the travelling light is a 160px square centred on the border, so half of it hangs outside
          the frame. The beam's mask hides it, but unclipped it still widens the page (sideways scroll on phones). */}
      <div className="relative overflow-hidden rounded-[16px] border border-line-2 bg-surface/60 p-1.5 shadow-float">
        <BorderBeam size={160} duration={14} />
        <div className="overflow-hidden rounded-[11px] border border-line bg-canvas">
          <div
            ref={box}
            aria-hidden="true"
            inert
            className="relative w-full overflow-hidden"
            style={{ aspectRatio: `${design.width} / ${design.height}` }}
          >
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{ width: design.width, height: design.height, transform: `scale(${scale})`, visibility: scale > 0 ? undefined : "hidden" }}
            >
              {compact ? <CompactConsole /> : <WideConsole />}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        Preview of the employee Command Center: decisions waiting on the controller, work the bots are running, workflows
        waiting on clients or blocked, and the live feed of bot handoffs. Fictional data.
      </figcaption>
    </figure>
  );
}
