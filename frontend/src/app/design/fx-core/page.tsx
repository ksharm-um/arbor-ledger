"use client";

/**
 * Design-system reference: the structural building blocks (components/fx: figure, meters, layout, effects).
 * Two composed mocks first (a client-home header on paper, a command-center status strip on the console), then
 * every component in every state in both themes. Not linked from the product navigation. Docs: docs/FRONTEND_FX.md
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, CalendarCheck, FileText, Inbox, Plug, RefreshCw, RotateCcw, Upload } from "lucide-react";
import { Button, DeltaMark, Stat, StatStrip, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { GlowCard, ScanOverlay, WorkingBorder } from "@/components/fx/effects";
import { Figure, type FigureFormat } from "@/components/fx/figure";
import {
  EmptyLine,
  KeyValueStrip,
  LiveDot,
  Masthead,
  Panel,
  RefText,
  Reveal,
  RevealGroup,
  Rule,
  Section,
  Texture,
} from "@/components/fx/layout";
import { DotMeter, Ring, SegmentBar, Sparkbars, SplitBar, type MeterTone } from "@/components/fx/meters";
import { money, moneyCompact, pct } from "@/lib/format";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import type {
  AgingBucket,
  Bill,
  BillStatus,
  Client,
  CommandCenter,
  FinancialOverview,
  Invoice,
  PortfolioRow,
  Workflow,
  WorkflowStep,
} from "@/lib/types";

// ───────────────────────────── content (fictional, shaped like the API) ─────────────────────────────
const CLIENT: Pick<
  Client,
  "name" | "industry" | "city" | "owner_name" | "controller_name" | "monthly_fee" | "fiscal_year_end" | "onboarded_at"
> = {
  name: "Kerrytown Coffee Roasters",
  industry: "Coffee roaster & cafe",
  city: "Ann Arbor, MI",
  owner_name: "Maya Okafor",
  controller_name: "Jordan Reyes",
  monthly_fee: 1850,
  fiscal_year_end: "Dec 31",
  onboarded_at: "2025-03-03",
};

const OVERVIEW: Pick<
  FinancialOverview,
  | "period_label"
  | "cash"
  | "cash_change_30d"
  | "revenue_mtd"
  | "revenue_prior"
  | "net_income_mtd"
  | "net_income_prior"
  | "gross_margin"
  | "gross_margin_prior"
  | "ar_open"
  | "ar_overdue"
  | "ap_open"
  | "ap_due_7d"
> = {
  period_label: "November 2026",
  cash: 74783.03,
  cash_change_30d: 7596.13,
  revenue_mtd: 81600,
  revenue_prior: 79400,
  net_income_mtd: 13213.51,
  net_income_prior: 12862.06,
  gross_margin: 0.57,
  gross_margin_prior: 0.62,
  ar_open: 24626,
  ar_overdue: 10400,
  ap_open: 25400,
  ap_due_7d: 25400,
};

/** cash at month end, December to November */
const CASH_BY_MONTH = [52140, 49870, 51230, 55410, 54980, 57320, 58210, 61480, 60125, 66940, 67186.9, 74783.03];
/** what a live refresh could bring next */
const CASH_FEED = [74783.03, 66333.03, 97549.24, 74783.03];

const AR_AGING: AgingBucket[] = [
  { label: "Current", amount: 14226, count: 5 },
  { label: "1-30 days", amount: 4300, count: 1 },
  { label: "31-60 days", amount: 3600, count: 1 },
  { label: "61+ days", amount: 2500, count: 1 },
];
const AGING_TONE: MeterTone[] = ["muted", "info", "warn", "danger"];

const INVOICES: Pick<Invoice, "number" | "customer_name" | "balance" | "days_overdue">[] = [
  { number: "INV-1058", customer_name: "Liberty Street Bagels", balance: 4180, days_overdue: 0 },
  { number: "INV-1057", customer_name: "Huron River Bakehouse", balance: 3925, days_overdue: 0 },
  { number: "INV-1055", customer_name: "Kerrytown Market Cafe", balance: 2640, days_overdue: 0 },
  { number: "INV-1054", customer_name: "Main Street Provisions", balance: 1981, days_overdue: 0 },
  { number: "INV-1052", customer_name: "Northside Grind", balance: 1500, days_overdue: 0 },
  { number: "INV-1049", customer_name: "Depot Town Diner", balance: 4300, days_overdue: 12 },
  { number: "INV-1041", customer_name: "Ypsi Daybreak Diner", balance: 3600, days_overdue: 34 },
  { number: "INV-1033", customer_name: "Packard Catering Co.", balance: 2500, days_overdue: 67 },
];
const invoiceTone = (days: number): MeterTone => (days > 60 ? "danger" : days > 30 ? "warn" : days > 0 ? "info" : "muted");
const INVOICE_DOTS = INVOICES.map((invoice) => ({
  tone: invoiceTone(invoice.days_overdue),
  label: `${invoice.number} · ${invoice.customer_name} · ${money(invoice.balance)}${invoice.days_overdue > 0 ? ` · ${invoice.days_overdue} days late` : ""}`,
}));

const BILLS: Pick<Bill, "vendor_name" | "amount" | "status">[] = [
  { vendor_name: "Cordillera Green Coffee", amount: 9480, status: "awaiting_authorization" },
  { vendor_name: "Great Lakes Restaurant Supply", amount: 8450, status: "in_review" },
  { vendor_name: "Lakeview Creamery Co-op", amount: 4024, status: "approved" },
  { vendor_name: "Sunrise Bakehouse Wholesale", amount: 2309.5, status: "approved" },
  { vendor_name: "Packline Packaging", amount: 1136.5, status: "blocked" },
];
const BILL_TONE: Record<BillStatus, MeterTone> = {
  processing: "accent",
  in_review: "warn",
  awaiting_authorization: "info",
  approved: "accent",
  paid: "muted",
  blocked: "danger",
  rejected: "muted",
};
const BILL_WORDS: Record<BillStatus, string> = {
  processing: "being read",
  in_review: "in review at the firm",
  awaiting_authorization: "waiting for your authorization",
  approved: "approved, queued for payment",
  paid: "paid",
  blocked: "blocked",
  rejected: "rejected",
};
const BILL_DOTS = BILLS.map((bill) => ({
  tone: BILL_TONE[bill.status],
  label: `${bill.vendor_name} · ${money(bill.amount)} · ${BILL_WORDS[bill.status]}`,
}));

const STATS: CommandCenter["stats"] = {
  pending_decisions: 3,
  active_workflows: 5,
  blocked: 1,
  waiting_on_clients: 2,
  auto_completed_today: 14,
  clients: 3,
  hours_saved_30d: 10.6,
  auto_rate: 0.82,
};

const AP_STEPS: Pick<WorkflowStep, "key" | "label">[] = [
  { key: "upload", label: "Upload" },
  { key: "extract", label: "Extract" },
  { key: "classify", label: "Classify" },
  { key: "review", label: "Review" },
  { key: "authorize", label: "Authorize" },
  { key: "execute", label: "Execute" },
  { key: "sync", label: "Sync" },
  { key: "learn", label: "Learn" },
];

type LaneCard = Pick<Workflow, "id" | "title" | "client_name" | "amount" | "status" | "stage_label"> & {
  /** steps finished, and the 0-based step that is open */
  done: number;
  line: string;
  updated: string;
};

const LANES: { title: string; tone: MeterTone; cards: LaneCard[] }[] = [
  {
    title: "Needs you",
    tone: "warn",
    cards: [
      {
        id: "WF-2031",
        title: "Great Lakes Restaurant Supply",
        client_name: "Kerrytown Coffee Roasters",
        amount: 8450,
        status: "awaiting_employee",
        stage_label: "Review",
        done: 3,
        line: "Capitalize or expense? The espresso grinder is over the $2,500 threshold in POL-B1.",
        updated: "14:02",
      },
    ],
  },
  {
    title: "Running",
    tone: "accent",
    cards: [
      {
        id: "WF-2034",
        title: "Lakeview Creamery Co-op",
        client_name: "Kerrytown Coffee Roasters",
        amount: 4024,
        status: "running",
        stage_label: "Classify",
        done: 2,
        line: "Accounting bot is coding the bill to 5010 Dairy and milk.",
        updated: "14:06",
      },
      {
        id: "WF-2036",
        title: "November close",
        client_name: "Huron Valley HVAC",
        amount: null,
        status: "running",
        stage_label: "Reconcile",
        done: 1,
        line: "Accounting bot is matching 214 bank lines.",
        updated: "14:05",
      },
    ],
  },
  {
    title: "Waiting on client or blocked",
    tone: "info",
    cards: [
      {
        id: "WF-2029",
        title: "Cordillera Green Coffee",
        client_name: "Kerrytown Coffee Roasters",
        amount: 9480,
        status: "awaiting_client",
        stage_label: "Authorize",
        done: 4,
        line: "Maya Okafor has been asked to authorize the payment.",
        updated: "11:40",
      },
      {
        id: "WF-2027",
        title: "Packline Packaging",
        client_name: "Kerrytown Coffee Roasters",
        amount: 1136.5,
        status: "blocked",
        stage_label: "Authorize",
        done: 4,
        line: "Blocked: the remit-to account ends 4471, the vendor file says 9026.",
        updated: "Yesterday",
      },
    ],
  },
];

const CARD_TONE: Partial<Record<Workflow["status"], MeterTone>> = {
  running: "accent",
  awaiting_employee: "warn",
  awaiting_client: "info",
  blocked: "danger",
};

const PORTFOLIO: (Pick<PortfolioRow, "cash" | "gross_margin" | "open_workflows"> & {
  name: string;
  revenue: number[];
  net_income: number[];
})[] = [
  {
    name: "Kerrytown Coffee Roasters",
    cash: 74783.03,
    gross_margin: 0.57,
    open_workflows: 4,
    revenue: [68200, 71450, 70100, 74800, 79400, 81600],
    net_income: [9840, 11210, 8930, 12050, 12862, 13214],
  },
  {
    name: "Huron Valley HVAC",
    cash: 27667.9,
    gross_margin: 0.573,
    open_workflows: 1,
    revenue: [121400, 118900, 126300, 112750, 104200, 108825],
    net_income: [14200, 9100, 11800, -2400, -6150, 8448],
  },
  {
    name: "Northside Dental Studio",
    cash: 74672.88,
    gross_margin: 0.832,
    open_workflows: 0,
    revenue: [98400, 99100, 101250, 100800, 101900, 102500],
    net_income: [24100, 24600, 25050, 24900, 25480, 25666],
  },
];

const noop = () => undefined;

// ───────────────────────────── composed: client home (paper) ─────────────────────────────
function ClientHomeMock() {
  const [tick, setTick] = useState(0);
  const cash = CASH_FEED[tick % CASH_FEED.length];
  const change = OVERVIEW.cash_change_30d + (cash - OVERVIEW.cash);
  return (
    <RevealGroup className="space-y-10 sm:space-y-12">
      <Masthead
        eyebrow={OVERVIEW.period_label}
        title="Good afternoon, Maya"
        subtitle={`Here is where ${CLIENT.name} stands as of Monday, November 30.`}
        actions={
          <>
            <Button variant="secondary" icon={<Upload />} onClick={noop}>
              Upload a document
            </Button>
            <Button onClick={noop}>Ask Grok</Button>
          </>
        }
      >
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div className="min-w-0">
            <p className="ui-label">Cash in the bank</p>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <Figure value={cash} dimCents intro className="ui-figure text-5xl sm:text-6xl" />
              <span className="flex items-baseline gap-2">
                <DeltaMark
                  delta={{ value: `${change >= 0 ? "+" : ""}${money(change)}`, direction: change >= 0 ? "up" : "down" }}
                  className="text-[0.8125rem]"
                />
                <span className="text-[0.8125rem] text-ink-3">vs. 30 days ago</span>
              </span>
            </div>
          </div>
          <div className="flex items-end gap-3">
            <Sparkbars values={CASH_BY_MONTH} height={36} tone="accent" label="Cash at month end over 12 months: rising" />
            <p className="text-xs leading-4 text-ink-3">
              Cash at month end
              <br />
              Dec to Nov
            </p>
          </div>
        </div>
        <StatStrip className="mt-6">
          <Stat
            bare
            label="Revenue this month"
            value={<Figure value={OVERVIEW.revenue_mtd} format="compact" />}
            delta={{ value: "+2.8%", direction: "up" }}
            sub={`${moneyCompact(OVERVIEW.revenue_prior)} in October`}
          />
          <Stat
            bare
            label="Profit this month"
            value={<Figure value={OVERVIEW.net_income_mtd} format="compact" />}
            delta={{ value: "+2.7%", direction: "up" }}
            sub={`${moneyCompact(OVERVIEW.net_income_prior)} in October`}
          />
          <Stat
            bare
            label="Gross margin"
            value={<Figure value={OVERVIEW.gross_margin} format="percent" />}
            delta={{ value: "-5.0 pts", direction: "down" }}
            sub={`${pct(OVERVIEW.gross_margin_prior)} in October`}
          />
          <Stat
            bare
            label="Owed to you"
            value={<Figure value={OVERVIEW.ar_open} format="compact" />}
            visual={<DotMeter items={INVOICE_DOTS} size="md" label="8 open invoices, 3 of them late" />}
            sub="8 invoices, 3 late"
          />
          <Stat
            bare
            label="Bills to pay"
            value={<Figure value={OVERVIEW.ap_open} format="compact" />}
            visual={<DotMeter items={BILL_DOTS} size="md" label="5 bills: 1 waiting for you, 1 in review, 2 queued, 1 blocked" />}
            sub="5 bills, all due within 7 days"
          />
        </StatStrip>
      </Masthead>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Section
          title="Needs you"
          count={3}
          contentClassName="pt-0"
          action={
            <Button size="sm" variant="ghost" className="-mr-2.5" iconRight={<ArrowRight />} onClick={noop}>
              All to-dos
            </Button>
          }
        >
          <ul className="divide-y divide-line">
            <TodoRow
              tone="info"
              title="Authorize a $9,480.00 payment to Cordillera Green Coffee"
              detail={
                <>
                  Due Dec 4 · reviewed by Jordan Reyes · <RefText>WF-2029</RefText>
                </>
              }
              action={
                <Button size="sm" onClick={noop}>
                  Review and authorize
                </Button>
              }
            />
            <TodoRow
              tone="info"
              title="Send us the receipt for a $148.00 card charge"
              detail={
                <>
                  Huron Waste and Recycling · Nov 24 · <RefText>WF-2012</RefText>
                </>
              }
              action={
                <Button size="sm" variant="secondary" icon={<Upload />} onClick={noop}>
                  Upload receipt
                </Button>
              }
            />
            <TodoRow
              tone="muted"
              title="Reconnect InvoiceDock"
              detail="The billing connection stopped syncing on Nov 27."
              action={
                <Button size="sm" variant="secondary" icon={<Plug />} onClick={noop}>
                  Reconnect
                </Button>
              }
            />
          </ul>
        </Section>

        <div className="space-y-10">
          <Section
            title="Owed to you"
            description="8 open invoices. Reminders go out by themselves from day 7."
            action={
              <Button size="sm" variant="ghost" className="-mr-2.5" onClick={noop}>
                View invoices
              </Button>
            }
          >
            <SplitBar
              format={money}
              parts={AR_AGING.map((bucket, index) => ({ value: bucket.amount, tone: AGING_TONE[index], label: bucket.label }))}
            />
          </Section>
          <Section title="Work in progress" count={0} contentClassName="pt-1.5">
            <EmptyLine icon={<Inbox />}>Nothing is in progress. Upload a bill and you can follow it here, step by step.</EmptyLine>
          </Section>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={() => setTick((n) => n + 1)}>
          Simulate a live refresh
        </Button>
        <p className="text-xs text-ink-3">The cash figure rolls to its new value. The other figures got the same numbers back and stay still.</p>
      </div>
    </RevealGroup>
  );
}

function TodoRow({ tone, title, detail, action }: { tone: MeterTone; title: string; detail: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3.5">
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
        <span
          aria-hidden="true"
          className={`mt-[0.4375rem] h-1.5 w-1.5 shrink-0 rounded-[2px] ${tone === "info" ? "bg-info" : "bg-ink-4"}`}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium leading-5 text-ink">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-ink-3">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-[1.125rem] sm:pl-0">{action}</div>
    </li>
  );
}

// ───────────────────────────── composed: command center (console) ─────────────────────────────
function CommandCenterMock() {
  const [stats, setStats] = useState(STATS);
  const refresh = () =>
    setStats((s) => ({
      ...s,
      pending_decisions: s.pending_decisions === 3 ? 4 : 3,
      auto_completed_today: s.auto_completed_today + 1,
      hours_saved_30d: Math.round((s.hours_saved_30d + 0.2) * 10) / 10,
    }));
  return (
    <RevealGroup className="space-y-8">
      <Masthead
        eyebrow={
          <>
            {OVERVIEW.period_label}
            <Rule vertical className="h-3 self-center" />
            <LiveDot label="Live" />
          </>
        }
        title="Command Center"
        subtitle="Monday, November 30 · signed in as Jordan Reyes, Controller"
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw />} onClick={refresh}>
              Simulate a live refresh
            </Button>
            <Button icon={<CalendarCheck />} onClick={noop}>
              Start month-end close
            </Button>
          </>
        }
      >
        <StatStrip>
          <Stat
            bare
            label="Decisions waiting"
            value={<Figure value={stats.pending_decisions} format="int" className={stats.pending_decisions > 0 ? "text-warn-fg" : undefined} />}
            sub="Oldest 2h ago"
          />
          <Stat
            bare
            label="Blocked"
            value={<Figure value={stats.blocked} format="int" className={stats.blocked > 0 ? "text-danger-fg" : undefined} />}
            sub="1 guardrail block"
          />
          <Stat
            bare
            label="Waiting on clients"
            value={<Figure value={stats.waiting_on_clients} format="int" className={stats.waiting_on_clients > 0 ? "text-info-fg" : undefined} />}
            sub="1 authorization, 1 receipt"
          />
          <Stat bare label="Active workflows" value={<Figure value={stats.active_workflows} format="int" />} sub={`Across ${stats.clients} clients`} />
          <Stat bare label="Auto-completed today" value={<Figure value={stats.auto_completed_today} format="int" />} sub="Class A, no human touch" />
          <Stat
            bare
            label="Hours saved"
            value={<Figure value={stats.hours_saved_30d} format={(n) => `${n.toFixed(1)}h`} />}
            sub="Last 30 days"
          />
          <Stat
            bare
            label="Automation rate"
            value={<Figure value={stats.auto_rate} format={(n) => pct(n, 0)} />}
            visual={<SegmentBar total={10} value={Math.round(stats.auto_rate * 10)} size="xs" label="Automation rate, in tenths" />}
          />
        </StatStrip>
      </Masthead>

      <div className="grid gap-x-6 gap-y-8 lg:grid-cols-3">
        {LANES.map((lane) => (
          <Section key={lane.title} title={lane.title} count={lane.cards.length}>
            <div className="space-y-3">
              {lane.cards.map((card) => (
                <WorkflowCard key={card.id} card={card} />
              ))}
            </div>
          </Section>
        ))}
      </div>
    </RevealGroup>
  );
}

function WorkflowCard({ card }: { card: LaneCard }) {
  const tone = CARD_TONE[card.status] ?? "muted";
  const working = card.status === "running";
  const body = (
    <Panel tone={working ? undefined : tone} className="p-3.5 sm:p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[0.8125rem] font-medium leading-5 text-ink">{card.title}</p>
        {card.amount === null ? null : <span className="ui-num shrink-0 text-ink">{money(card.amount)}</span>}
      </div>
      <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-xs leading-5 text-ink-3">
        <RefText href="/design/fx-core">{card.id}</RefText>
        <span aria-hidden="true">·</span>
        <span className="truncate">{card.client_name}</span>
      </p>
      <div className="mt-3 flex items-center gap-3">
        <SegmentBar total={AP_STEPS.length} value={card.done} activeIndex={card.done} tone={tone} size="xs" label={card.title} />
        <span className="shrink-0 text-xs leading-4 text-ink-2">
          {card.stage_label} <span className="font-mono text-ink-3">{card.done + 1}/8</span>
        </span>
      </div>
      <p className="mt-2.5 text-xs leading-5 text-ink-2">{card.line}</p>
    </Panel>
  );
  return <WorkingBorder active={working}>{body}</WorkingBorder>;
}

// ───────────────────────────── catalog: every piece, every state ─────────────────────────────
function Row({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-center gap-x-6 gap-y-1.5 py-2.5 sm:grid-cols-[10.5rem_minmax(0,1fr)]">
      <div className="text-xs leading-5 text-ink-3">{name}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`divide-y divide-line ${className ?? ""}`}>{children}</div>;
}

const agingParts = () => AR_AGING.map((bucket, index) => ({ value: bucket.amount, tone: AGING_TONE[index], label: bucket.label }));

const FORMATS: { format: FigureFormat; value: number; note: string }[] = [
  { format: "money", value: 74783.03, note: "money(n)" },
  { format: "money0", value: 74783.03, note: "no cents" },
  { format: "compact", value: 74783.03, note: "moneyCompact(n)" },
  { format: "percent", value: 0.57, note: "pct(n), a ratio" },
  { format: "points", value: -0.05, note: "two ratios apart" },
  { format: "int", value: 1284, note: "whole number" },
];

function FigureSection() {
  const [tick, setTick] = useState(0);
  const [round, setRound] = useState(0);
  const cash = CASH_FEED[tick % CASH_FEED.length];
  const waiting = [3, 4, 12, 9][tick % 4];
  return (
    <Section
      title="Figure"
      description="The headline number. The real value is there on the first paint. It rolls to a new value, and stays still when a refresh brings the same one back."
      action={
        <>
          <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={() => setTick((n) => n + 1)}>
            Change the values
          </Button>
          <Button size="sm" variant="ghost" className="-mr-2.5" icon={<RotateCcw />} onClick={() => setRound((n) => n + 1)}>
            Replay first view
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-x-12 gap-y-6">
        <div>
          <p className="ui-label">Cash in the bank · dimCents, intro</p>
          <Figure key={round} value={cash} dimCents intro className="ui-figure mt-3 text-5xl" />
        </div>
        <div>
          <p className="ui-label">Decisions waiting · int</p>
          <Figure value={waiting} format="int" className="ui-figure mt-3 text-5xl text-warn-fg" />
        </div>
      </div>
      <Rows className="mt-6">
        {FORMATS.map((item) => (
          <Row
            key={item.format}
            name={
              <>
                <span className="font-mono text-ink-2">{item.format}</span> · {item.note}
              </>
            }
          >
            <Figure
              value={item.format === "money" || item.format === "money0" || item.format === "compact" ? cash : item.value}
              format={item.format}
              className="ui-figure text-2xl"
            />
          </Row>
        ))}
        <Row name="A function · hours">
          <Figure value={10.6 + tick * 0.4} format={(n) => `${n.toFixed(1)}h`} className="ui-figure text-2xl" />
        </Row>
        <Row name="Negative money">
          <Figure value={-1204.5 - tick * 310.25} className="ui-figure text-2xl" />
        </Row>
        <Row name="No value yet (null)">
          <Figure value={null} className="ui-figure text-2xl" />
        </Row>
        <Row name="animate = false, in mono">
          <Figure value={cash} animate={false} className="font-mono text-[0.8125rem] text-ink" />
        </Row>
        <Row name="Takes the type around it">
          <p className="text-sm text-ink-2">
            You have <Figure value={cash} className="font-medium text-ink" /> in the bank today.
          </p>
        </Row>
      </Rows>
    </Section>
  );
}

function SegmentBarSection() {
  const [step, setStep] = useState(3);
  return (
    <Section
      title="SegmentBar"
      description="Discrete progress. Filled cells are done; the lighter, breathing cell is the step in progress."
      action={
        <Button size="sm" variant="secondary" onClick={() => setStep((n) => (n + 1) % 9)}>
          Advance the workflow
        </Button>
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium text-ink">
          Bill to Pay · <RefText>WF-2031</RefText>
        </p>
        <p className="text-xs text-ink-3">
          {step < 8 ? (
            <>
              Step {step + 1} of 8 · <span className="text-ink-2">{AP_STEPS[step].label}</span>
            </>
          ) : (
            "All 8 steps done"
          )}
        </p>
      </div>
      <SegmentBar className="mt-2.5" size="md" total={8} value={step} activeIndex={step < 8 ? step : null} label="Bill to Pay" />
      <div className="mt-2 hidden grid-cols-8 gap-1 text-[0.6875rem] leading-4 text-ink-3 sm:grid">
        {AP_STEPS.map((s, index) => (
          <span key={s.key} className={index === step ? "font-medium text-ink" : undefined}>
            {s.label}
          </span>
        ))}
      </div>
      <Rows className="mt-5">
        <Row name="xs · not started">
          <SegmentBar className="max-w-56" size="xs" total={8} value={0} />
        </Row>
        <Row name="sm · step 4 in progress">
          <SegmentBar className="max-w-56" total={8} value={3} activeIndex={3} />
        </Row>
        <Row name="md · complete">
          <SegmentBar className="max-w-56" size="md" total={8} value={8} />
        </Row>
        <Row name="warn · waiting on the firm">
          <SegmentBar className="max-w-56" total={8} value={3} activeIndex={3} tone="warn" />
        </Row>
        <Row name="info · waiting on the client">
          <SegmentBar className="max-w-56" total={8} value={4} activeIndex={4} tone="info" />
        </Row>
        <Row name="danger · blocked at step 5">
          <SegmentBar className="max-w-56" total={8} value={4} activeIndex={4} tone="danger" />
        </Row>
        <Row name="ok · test run">
          <div className="flex items-center gap-3">
            <SegmentBar className="max-w-56" total={11} value={11} tone="ok" label="Test run" />
            <span className="shrink-0 font-mono text-xs text-ink-3">11 / 11</span>
          </div>
        </Row>
        <Row name="muted · confidence">
          <div className="flex items-center gap-3">
            <SegmentBar className="w-20" total={5} value={4} tone="muted" label="Extraction confidence" />
            <span className="shrink-0 font-mono text-xs text-ink-3">0.87</span>
          </div>
        </Row>
        <Row name="Large totals share cells">
          <div className="flex items-center gap-3">
            <SegmentBar className="max-w-56" size="xs" total={214} value={150} label="Bank lines matched" />
            <span className="shrink-0 font-mono text-xs text-ink-3">150 / 214</span>
          </div>
        </Row>
      </Rows>
    </Section>
  );
}

function DotMeterSection() {
  const many = Array.from({ length: 30 }, (_, index) => ({
    tone: (index < 19 ? "muted" : index < 26 ? "accent" : index < 29 ? "warn" : "danger") as MeterTone,
    label: `BILL-${2100 + index}`,
  }));
  return (
    <Section title="DotMeter" description="One dot per item, coloured by its state. Hover a dot for the item." contentClassName="pt-1.5">
      <Rows>
        <Row name="sm · 8 open invoices">
          <DotMeter items={INVOICE_DOTS} label="8 open invoices, 3 of them late" />
        </Row>
        <Row name="md · 5 bills to pay">
          <DotMeter items={BILL_DOTS} size="md" label="5 bills to pay" />
        </Row>
        <Row name="max 12 of 30">
          <DotMeter items={many} max={12} label="30 bills this month" />
        </Row>
        <Row name="No items">
          <DotMeter items={[]} label="No open bills" />
        </Row>
      </Rows>
    </Section>
  );
}

function SplitBarSection() {
  return (
    <Section title="SplitBar" description="One bar split in proportion, with the exact values under it. Receivables aging.">
      <SplitBar format={money} parts={agingParts()} />
      <Rows className="mt-6">
        <Row name="legend = false">
          <SplitBar legend={false} format={money} className="max-w-72" parts={agingParts()} />
        </Row>
        <Row name="Two parts · counts">
          <SplitBar
            className="max-w-72"
            parts={[
              { value: 41, tone: "accent", label: "Coded by a bot" },
              { value: 9, tone: "warn", label: "Reviewed by a person" },
            ]}
          />
        </Row>
        <Row name="Nothing to split">
          <SplitBar legend={false} className="max-w-72" parts={[{ value: 0, tone: "muted", label: "Current" }]} />
        </Row>
      </Rows>
    </Section>
  );
}

function RingSample({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      {children}
      <span className="text-xs text-ink-3">{caption}</span>
    </div>
  );
}

function RingSection() {
  return (
    <Section title="Ring" description="A ring gauge for a share, with a short reading in the middle.">
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
        <RingSample caption="November close">
          <Ring value={6 / 9} size={56} stroke={5} label="November close">
            6/9
          </Ring>
        </RingSample>
        <RingSample caption="Confidence">
          <Ring value={0.87} size={56} stroke={5} tone="ok" label="Extraction confidence">
            87%
          </Ring>
        </RingSample>
        <RingSample caption="Waiting on you">
          <Ring value={0.4} size={56} stroke={5} tone="warn" label="Sign-off checklist">
            2/5
          </Ring>
        </RingSample>
        <RingSample caption="Blocked · size 48">
          <Ring value={0.25} tone="danger" label="Payment run" />
        </RingSample>
        <RingSample caption="Not started · size 32">
          <Ring value={0} size={32} stroke={3} label="December close" />
        </RingSample>
        <RingSample caption="Done · muted">
          <Ring value={1} size={32} stroke={3} tone="muted" label="October close" />
        </RingSample>
      </div>
    </Section>
  );
}

function SparkbarsSection() {
  return (
    <Section title="Sparkbars" description="A tiny trend for a table cell. The latest month is the strong bar." contentClassName="pt-0">
      <Table>
        <THead>
          <Tr>
            <Th>Client</Th>
            <Th>Revenue</Th>
            <Th>Net income</Th>
            <Th numeric>Cash</Th>
            <Th numeric>Margin</Th>
          </Tr>
        </THead>
        <TBody>
          {PORTFOLIO.map((row) => (
            <Tr key={row.name}>
              <Td className="font-medium text-ink">{row.name}</Td>
              <Td>
                <Sparkbars values={row.revenue} label={`Revenue over 6 months, latest ${money(row.revenue[5], { cents: false })}`} />
              </Td>
              <Td>
                <Sparkbars
                  values={row.net_income}
                  tone={row.net_income.some((n) => n < 0) ? "warn" : "accent"}
                  label={`Net income over 6 months, latest ${money(row.net_income[5], { cents: false })}`}
                />
              </Td>
              <Td numeric>{money(row.cash)}</Td>
              <Td numeric>{pct(row.gross_margin)}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <Rows className="border-t border-line">
        <Row name="height 32 · 12 months">
          <Sparkbars values={CASH_BY_MONTH} height={32} tone="accent" label="Cash at month end over 12 months: rising" />
        </Row>
        <Row name="Flat, falling, none">
          <div className="flex items-end gap-6">
            <Sparkbars values={[4, 4, 4, 4, 4, 4]} />
            <Sparkbars values={[9100, 8800, 8200, 7400, 6900, 6100]} tone="danger" />
            <Sparkbars values={[]} />
          </div>
        </Row>
      </Rows>
    </Section>
  );
}

function MastheadSection() {
  return (
    <Section title="Masthead" description="The top of a top-level page. The texture is optional and very faint; the default is none.">
      <div className="space-y-8">
        <Masthead
            texture="dots"
          eyebrow="November 2026"
          title="Finances"
          subtitle="Your numbers in plain English, down to every journal entry."
          actions={
            <Button variant="secondary" size="sm" onClick={noop}>
              Export CSV
            </Button>
          }
        />
        <Rule />
        <Masthead
            texture="grid"
          eyebrow={
            <>
              AI Workforce
              <Rule vertical className="h-3 self-center" />
              <LiveDot label="7 bots online" />
            </>
          }
          title="Seven bots, one ledger"
          actions={
            <Button variant="secondary" size="sm" onClick={noop}>
              Pause all
            </Button>
          }
        >
          <KeyValueStrip
            items={[
              { label: "Driver", value: "Grok API" },
              { label: "Tasks today", value: <span className="font-mono text-[0.8125rem]">146</span> },
              { label: "Waiting on people", value: <span className="font-mono text-[0.8125rem]">5</span> },
            ]}
          />
        </Masthead>
        <Rule />
        <Masthead title="Messages" />
      </div>
    </Section>
  );
}

function SectionSection() {
  return (
    <Section
      label="Receivables"
      title="Section"
      count={8}
      description="The default page container: a small title, an optional count and description, an action on the right, a hairline, then the content. No surface."
      action={
        <Button size="sm" variant="ghost" className="-mr-2.5" iconRight={<ArrowRight />} onClick={noop}>
          View all
        </Button>
      }
    >
      <p className="text-sm leading-6 text-ink-2">
        Content sits straight on the page. Pass <span className="font-mono text-[0.8125rem] text-ink">contentClassName=&quot;pt-0&quot;</span> when a ruled
        list or a table should start on the hairline.
      </p>
      <div className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2">
        <Section title="Without a rule" rule={false}>
          <p className="text-[0.8125rem] leading-5 text-ink-3">For a block that brings its own frame, such as a card or a chart.</p>
        </Section>
        <Section title="Title and count" count={0} contentClassName="pt-1.5">
          <EmptyLine>Nothing here yet.</EmptyLine>
        </Section>
      </div>
    </Section>
  );
}

function PanelSection() {
  return (
    <Section title="Panel" description="A surface for an object you act on. The bar on the left says whose move it is; the words inside say it too.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Panel>
          <p className="ui-label">Plain</p>
          <p className="mt-2 text-sm text-ink-2">A self-contained object: a form, a chart, a payment.</p>
        </Panel>
        <Panel tone="warn">
          <p className="ui-label">Waiting on the firm</p>
          <p className="mt-2 text-sm text-ink-2">Capitalize the espresso grinder? Jordan Reyes decides.</p>
        </Panel>
        <Panel tone="info">
          <p className="ui-label">Waiting on the client</p>
          <p className="mt-2 text-sm text-ink-2">Maya Okafor authorizes $9,480.00 to Cordillera.</p>
        </Panel>
        <Panel tone="danger">
          <p className="ui-label">Blocked</p>
          <p className="mt-2 text-sm text-ink-2">Bank details changed. Verify Packline by phone.</p>
        </Panel>
        <Panel tone="accent">
          <p className="ui-label">A bot has it</p>
          <p className="mt-2 text-sm text-ink-2">Cash Operations pays the approved batch at 16:00.</p>
        </Panel>
        <Panel padded={false}>
          <p className="border-b border-line px-4 py-2.5 text-[0.8125rem] font-medium text-ink">padded = false</p>
          <p className="px-4 py-3 text-sm text-ink-2">Edge-to-edge content, such as a table.</p>
        </Panel>
      </div>
    </Section>
  );
}

function EmptyLineSection() {
  return (
    <Section title="EmptyLine" description="The quiet one-line empty state." contentClassName="pt-1.5">
      <div className="divide-y divide-line">
        <EmptyLine>No decisions are waiting on you.</EmptyLine>
        <EmptyLine icon={<Inbox />}>Nothing is blocked. No guardrail has stopped a workflow.</EmptyLine>
        <EmptyLine
          icon={<FileText />}
          action={
            <Button size="sm" variant="secondary" icon={<Upload />} onClick={noop}>
              Upload a bill
            </Button>
          }
        >
          No documents this month yet.
        </EmptyLine>
      </div>
    </Section>
  );
}

function KeyValueStripSection() {
  return (
    <Section title="KeyValueStrip" description="A ruled strip of label and value pairs. It folds into a ruled grid as its own width shrinks.">
      <div className="space-y-6">
        <KeyValueStrip
          items={[
            { label: "Industry", value: CLIENT.industry },
            { label: "City", value: CLIENT.city },
            { label: "Owner", value: CLIENT.owner_name },
            { label: "Controller", value: CLIENT.controller_name },
            { label: "Monthly fee", value: <span className="font-mono text-[0.8125rem]">{money(CLIENT.monthly_fee, { cents: false })}</span> },
            { label: "Fiscal year end", value: CLIENT.fiscal_year_end },
            { label: "Client since", value: "Mar 3, 2025" },
            { label: "Close", value: "November in progress" },
          ]}
        />
        <KeyValueStrip
          items={[
            { label: "Workflow", value: <RefText href="/design/fx-core">WF-2031</RefText> },
            { label: "Vendor", value: "Great Lakes Restaurant Supply" },
            { label: "Amount", value: <span className="font-mono text-[0.8125rem]">{money(8450)}</span> },
            { label: "Payment ref", value: null },
          ]}
        />
      </div>
    </Section>
  );
}

const TEXTURES = [
  ["dots", "radial"],
  ["grid", "b"],
  ["ledger", "r"],
  ["hatch", "x"],
  ["dots", "t"],
  ["grid", "y"],
  ["ledger", "none"],
  ["hatch", "none"],
] as const;

function TextureSection() {
  return (
    <Section title="Texture" description="Decorative grounds for the landing page and large empty areas. Four kinds, six fades.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TEXTURES.map(([kind, fade]) => (
          <div key={`${kind}-${fade}`} className="relative h-20 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <Texture kind={kind} fade={fade} />
            <p className="ui-label absolute bottom-2.5 left-3">
              {kind} · {fade}
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function RevealSection() {
  const [round, setRound] = useState(0);
  return (
    <Section
      title="Reveal and RevealGroup"
      description="A short fade and lift when a section mounts, staggered 50ms. A refresh does not replay it. With reduced motion there is none."
      action={
        <Button size="sm" variant="secondary" icon={<RotateCcw />} onClick={() => setRound((n) => n + 1)}>
          Replay
        </Button>
      }
    >
      <RevealGroup key={round} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {["Needs you", "Running", "Waiting on client", "Done today"].map((name, index) => (
          <Panel key={name} className="p-3.5 sm:p-3.5">
            <p className="ui-label truncate">{name}</p>
            <p className="ui-figure mt-2 text-2xl">{[3, 5, 2, 14][index]}</p>
          </Panel>
        ))}
      </RevealGroup>
      <Reveal key={`solo-${round}`} delay={250} className="mt-3">
        <p className="text-xs text-ink-3">A single Reveal, delay 250.</p>
      </Reveal>
    </Section>
  );
}

function DetailsSection({ theme }: { theme: ThemeName }) {
  return (
    <Section title="LiveDot, RefText, Rule" description="Quiet details." contentClassName="pt-1.5">
      <Rows>
        <Row name="LiveDot">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <LiveDot label="Live" />
            <LiveDot tone="warn" label="2 waiting on you" />
            <LiveDot tone="info" label="Waiting on Maya" />
            <LiveDot tone="danger" label="Paused" pulse={false} />
            <LiveDot tone="muted" label="Offline" pulse={false} />
            <LiveDot />
          </div>
        </Row>
        <Row name="RefText · plain">
          <p className="text-sm text-ink-2">
            Posted as <RefText>JE-00411</RefText> from <RefText>INV-20418</RefText>, paid by <RefText>ACH-20261127-0071</RefText>.
          </p>
        </Row>
        <Row name="RefText · link, button">
          <p className="text-sm text-ink-2">
            Open <RefText href="/design/fx-core">WF-2016</RefText> or the entry{" "}
            <RefText onClick={noop} title="Open the journal entry">
              JE-00411
            </RefText>
            .
          </p>
        </Row>
        <Row name="Rule">
          <Rule />
        </Row>
        <Row name="Rule · fade">
          <Rule fade />
        </Row>
        <Row name="Rule · vertical">
          <div className="flex h-5 items-center gap-3 text-xs text-ink-3">
            <span>Nov 30</span>
            <Rule vertical />
            <span>14:02</span>
            <Rule vertical />
            <span>{theme}</span>
          </div>
        </Row>
      </Rows>
    </Section>
  );
}

function WorkingBorderSection() {
  const [working, setWorking] = useState(true);
  return (
    <Section
      title="WorkingBorder"
      description="A light travelling the border means a bot is working on this right now. It is an overlay: switching it never moves the card."
      action={
        <Button size="sm" variant="secondary" onClick={() => setWorking((on) => !on)}>
          {working ? "Stop the bot" : "Start the bot"}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <WorkingBorder active={working}>
          <Panel>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[0.8125rem] font-medium text-ink">Lakeview Creamery Co-op</p>
              <span className="ui-num text-ink">{money(4024)}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-ink-3">
              {working ? "Accounting bot is coding the bill to 5010 Dairy and milk." : "Coded to 5010 Dairy and milk. Waiting for review."}
            </p>
            <SegmentBar className="mt-3" size="xs" total={8} value={working ? 2 : 3} activeIndex={working ? 2 : null} label="Bill to Pay" />
          </Panel>
        </WorkingBorder>
        <WorkingBorder active={false}>
          <Panel>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[0.8125rem] font-medium text-ink">Sunrise Bakehouse Wholesale</p>
              <span className="ui-num text-ink">{money(2309.5)}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-ink-3">Not active: the same wrapper, no light.</p>
            <SegmentBar className="mt-3" size="xs" total={8} value={8} label="Bill to Pay" />
          </Panel>
        </WorkingBorder>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex items-center gap-3">
          <WorkingBorder active={working} size={20} duration={3} className="rounded-[var(--r-ctl)]" label="Accounting bot is working">
            <span className="flex h-9 w-9 items-center justify-center rounded-[var(--r-ctl)] border border-line bg-surface font-mono text-xs text-ink">
              04
            </span>
          </WorkingBorder>
          <span className="text-xs text-ink-3">A tile · size 20</span>
        </div>
        <div className="flex items-center gap-3">
          <WorkingBorder active tone="warn" size={28} duration={4} className="rounded-[var(--r-ctl)]">
            <span className="flex h-9 items-center rounded-[var(--r-ctl)] border border-line bg-surface px-3 text-xs text-ink-2">Waiting on Jordan</span>
          </WorkingBorder>
          <span className="text-xs text-ink-3">tone warn</span>
        </div>
      </div>
    </Section>
  );
}

function ScanOverlaySection() {
  const [reading, setReading] = useState(true);
  return (
    <Section
      title="ScanOverlay"
      description="A slow line and a small label over a document while it is being read."
      action={
        <Button size="sm" variant="secondary" onClick={() => setReading((on) => !on)}>
          {reading ? "Finish reading" : "Read again"}
        </Button>
      }
    >
      <div className="flex flex-wrap items-start gap-6">
        {/* A document page is white in both themes, so it is its own paper scope and the overlay takes paper tokens. */}
        <ThemeScope theme="paper" className="relative w-48 shrink-0 overflow-hidden rounded-[6px] border border-line-2 bg-white px-4 pb-12 pt-4 shadow-card">
          <InvoicePage />
          <ScanOverlay active={reading} label="Reading the invoice" />
        </ThemeScope>
        <div className="relative h-28 w-44 shrink-0 overflow-hidden rounded-[var(--r-card)] border border-dashed border-line-2 bg-surface">
          <p className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs leading-5 text-ink-3">
            {reading ? "Reading 2 files" : "Drop a bill or receipt"}
          </p>
          <ScanOverlay active={reading} />
        </div>
        <div className="min-w-0 flex-1 basis-56 space-y-2 text-[0.8125rem] leading-5">
          <p className="font-medium text-ink">{reading ? "Document Intelligence is reading the invoice" : "Read in 3.2 seconds"}</p>
          <p className="text-ink-3">
            The overlay fills its positioned parent, lets clicks through and is announced once when it appears. Without a label it shows the line only.
          </p>
        </div>
      </div>
    </Section>
  );
}

/** A plain white page: a document is paper in both themes, so it is drawn in literal black on white. */
function InvoicePage() {
  return (
    <div aria-hidden="true" className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="h-2 w-16 rounded-[1px] bg-black/80" />
        <span className="h-1.5 w-8 rounded-[1px] bg-black/25" />
      </div>
      <div className="space-y-1.5 pt-1">
        <span className="block h-1 w-24 rounded-[1px] bg-black/20" />
        <span className="block h-1 w-20 rounded-[1px] bg-black/20" />
      </div>
      <div className="space-y-1.5 border-t border-black/10 pt-2.5">
        {[78, 60, 70, 52].map((width) => (
          <div key={width} className="flex items-center justify-between">
            <span className="h-1 rounded-[1px] bg-black/25" style={{ width }} />
            <span className="h-1 w-7 rounded-[1px] bg-black/25" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-black/10 pt-2.5">
        <span className="h-1.5 w-10 rounded-[1px] bg-black/40" />
        <span className="h-1.5 w-12 rounded-[1px] bg-black/80" />
      </div>
    </div>
  );
}

function GlowCardSection() {
  return (
    <Section title="GlowCard" description="The hairline lights softly near the pointer. For the landing page and the one card that needs a decision.">
      <GlowCard className="max-w-md">
        <p className="ui-label">Needs a decision</p>
        <p className="mt-2 text-[0.9375rem] font-medium tracking-tight text-ink">Capitalize the espresso grinder?</p>
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
          Great Lakes Restaurant Supply · {money(8450)} · over the $2,500 threshold in POL-B1.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={noop}>
            Capitalize
          </Button>
          <Button size="sm" variant="secondary" onClick={noop}>
            Expense it
          </Button>
        </div>
      </GlowCard>
    </Section>
  );
}

function NestedSection({ theme }: { theme: ThemeName }) {
  const inner: ThemeName = theme === "console" ? "paper" : "console";
  return (
    <Section
      title="Nested theme"
      description={
        theme === "console"
          ? "The employee portal previews the client's view in the paper theme. Every piece takes the tokens of the nearest scope."
          : "The same pieces inside a console scope nested in paper."
      }
    >
      <ThemeScope theme={inner} className="rounded-[var(--r-card)] border border-line bg-canvas p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="ui-label">Cash in the bank</p>
            <Figure value={OVERVIEW.cash} dimCents className="ui-figure mt-2.5 text-4xl" />
          </div>
          <LiveDot label="Live" />
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <WorkingBorder active>
            <Panel>
              <p className="text-[0.8125rem] font-medium text-ink">Lakeview Creamery Co-op</p>
              <p className="mt-1 text-xs leading-5 text-ink-3">Accounting bot is coding the bill.</p>
              <SegmentBar className="mt-3" size="xs" total={8} value={2} activeIndex={2} label="Bill to Pay" />
            </Panel>
          </WorkingBorder>
          <Panel tone="info">
            <p className="text-[0.8125rem] font-medium text-ink">Cordillera Green Coffee</p>
            <p className="mt-1 text-xs leading-5 text-ink-3">
              Waiting for your authorization · <RefText>WF-2029</RefText>
            </p>
            <SegmentBar className="mt-3" size="xs" total={8} value={4} activeIndex={4} tone="info" label="Bill to Pay" />
          </Panel>
        </div>
        <SplitBar className="mt-5" format={money} parts={agingParts()} />
      </ThemeScope>
    </Section>
  );
}

function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-4 py-10 sm:px-8 sm:py-12">
      <p className="ui-label mb-8 flex items-center gap-2">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-[2px] bg-accent" />
        Every piece · {theme}
      </p>
      {/* RevealGroup staggers its direct children, so every section is one. */}
      <RevealGroup className="space-y-14">
        <FigureSection />
        <SegmentBarSection />
        <DotMeterSection />
        <SplitBarSection />
        <RingSection />
        <SparkbarsSection />
        <MastheadSection />
        <SectionSection />
        <PanelSection />
        <EmptyLineSection />
        <KeyValueStripSection />
        <TextureSection />
        <RevealSection />
        <DetailsSection theme={theme} />
        <WorkingBorderSection />
        <ScanOverlaySection />
        <GlowCardSection />
        <NestedSection theme={theme} />
      </RevealGroup>
    </ThemeScope>
  );
}

export default function FxCorePage() {
  return (
    <div className="min-h-dvh">
      <ThemeScope theme="console" root className="border-b border-line bg-canvas px-4 py-5 sm:px-8">
        <p className="ui-label mb-2">Arbor Ledger design system · structure</p>
        <p className="max-w-3xl text-[0.8125rem] leading-5 text-ink-2">
          The building blocks every page is made of: the headline figure, the meters, page structure and the three effects. Two composed pages come first,
          then every piece in every state. Import them from <span className="font-mono text-xs text-ink">@/components/fx</span>.{" "}
          <Link href="/design" className="-my-1.5 inline-block py-1.5 text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink-3">
            Back to the reference
          </Link>
        </p>
      </ThemeScope>

      <ThemeScope theme="paper" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-12">
          <ClientHomeMock />
        </div>
      </ThemeScope>

      <ThemeScope theme="console" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-[100rem] px-4 py-8 sm:px-8 sm:py-10">
          <CommandCenterMock />
        </div>
      </ThemeScope>

      <div className="flex flex-col xl:flex-row">
        <Specimen theme="paper" />
        <Specimen theme="console" />
      </div>
    </div>
  );
}
