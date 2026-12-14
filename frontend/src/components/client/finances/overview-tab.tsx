"use client";

import { useId } from "react";
import { ArrowRight, Scale } from "lucide-react";
import { Button, Card, ErrorState, LinkButton, LoadingBlock, Skeleton } from "@/components/ui";
import { StatusChip, StatusText } from "@/components/domain";
import { EmptyLine, Figure, RevealGroup, Section, SegmentBar } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
// The owner numbers and the six-month chart are the very same pieces Home uses, so a fact looks the same on both pages.
import { KpiTiles, KpiTilesSkeleton } from "@/components/client/home/kpi-tiles";
import { CashAtMonthEnd, MonthlyChart, monthlyTitle } from "@/components/client/home/monthly-chart";
import { useFollowUpNote } from "@/components/client/home/plain-english";
import { clientApi } from "@/lib/api";
import { cn, dateFull, dateLong, money, readableText, toDate } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ClosePeriod, CloseStatus, FinancialOverview, TodoItem } from "@/lib/types";
import { MarkerLine } from "./parts";

type JumpTarget = "pnl" | "ar" | "ap";

// ───────────────────────────── the last six months ─────────────────────────────
/** "Last 6 months" framed as on Home: the title outside, the chart in a card, month-end cash beside the title. */
function TrendSection({ overview }: { overview: FinancialOverview }) {
  return (
    <Section
      title={monthlyTitle(overview)}
      description="Revenue, costs and profit for each month"
      action={<CashAtMonthEnd overview={overview} />}
    >
      <Card>
        <MonthlyChart overview={overview} height={260} />
      </Card>
    </Section>
  );
}

// ───────────────────────────── in plain English ─────────────────────────────
/** the first amount or percentage in a sentence: "$81,600.00", "-$1,204.50", "57.0%" */
const AMOUNT_IN_TEXT = /-?\$\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?%/;

/** The sentence as written by the API (any ISO date read the interface's way), its first figure set in ink. */
function Sentence({ text: raw }: { text: string }) {
  const text = readableText(raw);
  const match = AMOUNT_IN_TEXT.exec(text);
  if (!match) return <>{text}</>;
  const end = match.index + match[0].length;
  return (
    <>
      {text.slice(0, match.index)}
      <span className="font-medium text-ink">{match[0]}</span>
      {text.slice(end)}
    </>
  );
}

function PlainEnglish({ overview }: { overview: FinancialOverview }) {
  const bullets = (overview.plain_english ?? []).filter((line) => line && line.trim());
  const followUp = useFollowUpNote();
  return (
    <Section title="In plain English" description={`What your numbers say for ${overview.period_label}`} contentClassName="pt-0">
      {bullets.length === 0 ? (
        <EmptyLine className="border-b border-line py-2.5">
          There is not enough activity this month to summarize yet. Upload a bill or connect an account and this will fill in.
        </EmptyLine>
      ) : (
        <ul className="divide-y divide-line border-b border-line">
          {bullets.map((line, i) => (
            <li key={i} className="py-3 text-sm leading-6 text-ink-2">
              <Sentence text={line} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3">
        <AskGrokButton size="sm">
          Ask a follow-up
        </AskGrokButton>
        <p className="text-xs text-ink-3">{followUp}</p>
      </div>
    </Section>
  );
}

// ───────────────────────────── month-end close ─────────────────────────────
const ROW = "px-4 py-4 sm:px-5";

/**
 * A stamp the API makes with the real clock, read on the demo's pinned calendar: anything from the pinned day on
 * happened "today" (the portal's top bar shows the pinned day), anything earlier keeps its date.
 */
function onDemoDay(stamp: string | null | undefined, today: string): string {
  const d = toDate(stamp);
  if (!d) return "";
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return today && day >= today ? "today" : `on ${dateLong(stamp)}`;
}

/** What the close is waiting on, from the client's open to-dos that belong to it. */
function waitingOn(asks: TodoItem[]): { mark: string; what: string } {
  const questions = asks.filter((item) => item.approval.kind === "transaction_explanation").length;
  const documents = asks.filter((item) => item.approval.kind === "missing_document").length;
  const others = asks.length - questions - documents;
  const parts: string[] = [];
  if (questions > 0) {
    parts.push(questions === 1 ? "your answer to a question about a transaction" : `your answers to ${questions} questions about transactions`);
  }
  if (documents > 0) parts.push(documents === 1 ? "a document from you" : `${documents} documents from you`);
  if (others > 0) parts.push(others === 1 ? "a decision from you" : `${others} decisions from you`);
  return {
    mark: questions > 0 && documents === 0 && others === 0 ? "Waiting on your answer" : "Waiting on you",
    what: parts.join(" and "),
  };
}

function openSentence(status: CloseStatus, label: string, controller: string, asks: TodoItem[]): string {
  if (asks.length > 0) {
    return `The books for ${label} are still open: the month-end close has started and is waiting on ${waitingOn(asks).what}.`;
  }
  if (status === "in_progress") {
    return `The books for ${label} are still open: the month-end close is under way, and we are matching your bank feed to the books and preparing the month's adjustments.`;
  }
  if (status === "awaiting_signoff") {
    return `The books for ${label} are still open: the close is prepared and is waiting for ${controller} to review and sign it off.`;
  }
  return `The books for ${label} are still open: we are recording transactions as they come in and will start the month-end close once the month is over.`;
}

const MONTH_GRID = "grid grid-cols-2 gap-px bg-line @2xl:grid-cols-4";
const MONTH_CELL = "min-w-0 bg-surface px-4 py-4 sm:px-5";

/** Revenue / costs / profit / margin of the selected month, straight from that month's P&L. */
function MonthNumbers({ period }: { period: string | undefined }) {
  const { data: pnl, error, loading, refresh } = useApi(() => clientApi.pnl(period), {
    deps: [period],
    topics: ["finance"],
    keepPrevious: false,
  });
  if (loading && !pnl) {
    return (
      <div className={MONTH_GRID} role="status" aria-busy="true">
        <span className="sr-only">Loading the month&apos;s numbers…</span>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={cn(MONTH_CELL, "flex flex-col gap-2.5")} aria-hidden="true">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    );
  }
  if (error && !pnl) {
    return (
      <div className={ROW}>
        <ErrorState error={error} onRetry={() => void refresh()} />
      </div>
    );
  }
  if (!pnl) return null;
  const items = [
    { label: "Revenue", value: pnl.total_revenue, format: "money" as const, hint: "Everything you sold" },
    { label: "Costs", value: pnl.total_cogs + pnl.total_expenses, format: "money" as const, hint: "Product costs plus running costs" },
    { label: "Profit", value: pnl.net_income, format: "money" as const, hint: "What was left", negative: pnl.net_income < 0 },
    { label: "Gross margin", value: pnl.gross_margin, format: "percent" as const, hint: "Kept from each sales dollar" },
  ];
  return (
    <dl className={MONTH_GRID}>
      {items.map((item) => (
        <div key={item.label} className={MONTH_CELL}>
          <dt className="ui-label">{item.label}</dt>
          <dd className={cn("mt-1.5 text-lg font-medium leading-6 tracking-tight", item.negative ? "text-danger-fg" : "text-ink")}>
            <Figure value={item.value} format={item.format} />
          </dd>
          <dd className="mt-0.5 text-xs leading-4 text-ink-3">{item.hint}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The difference left between the bank statement and the books, or 0 when they match to the cent. */
function unreconciled(close: ClosePeriod | null): number {
  const difference = close?.reconciliation?.difference ?? 0;
  return Math.abs(difference) < 0.005 ? 0 : difference;
}

function ClosedDetails({ close, label }: { close: ClosePeriod; label: string }) {
  const commentary = (close.commentary ?? []).filter((line) => line && line.trim());
  const rec = close.reconciliation;
  const difference = unreconciled(close);
  return (
    <div className={cn(ROW, "space-y-4")}>
      {/* a month whose bank statement and books disagree is signed off, but it is not final */}
      <p className="text-sm leading-6 text-ink-2">
        {difference
          ? `Your bank statement and your books differ by ${money(Math.abs(difference))}, so the ${label} numbers are not final yet. They can still change while your accounting team resolves the difference.`
          : `The books for ${label} are final. The numbers below will not change unless your controller reopens the month.`}
      </p>
      {commentary.length > 0 ? (
        <div>
          <p className="ui-label mb-2">What happened in {label}</p>
          {/* plain bullets: the lines mix good news and nudges ("$3,600.00 of customer invoices are past due") */}
          <ul className="list-disc space-y-1 pl-5 marker:text-ink-4">
            {commentary.map((line, i) => (
              <li key={i} className="pl-0.5 text-sm leading-6 text-ink-2">
                {readableText(line)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {rec ? (
        <p className="flex items-start gap-2 text-xs leading-5 text-ink-3">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Bank statement <span className="ui-mono text-ink-2">{money(rec.bank_balance)}</span> · books{" "}
            <span className="ui-mono text-ink-2">{money(rec.book_balance)}</span> ·{" "}
            {Math.abs(rec.difference) < 0.005 ? "they match to the cent" : `difference ${money(rec.difference)}`} · {rec.matched}{" "}
            transactions matched
          </span>
        </p>
      ) : null}
    </div>
  );
}

function OpenDetails({
  close,
  status,
  label,
  controller,
  asks,
}: {
  close: ClosePeriod | null;
  status: CloseStatus;
  label: string;
  controller: string;
  /** the client's open to-dos that belong to this close */
  asks: TodoItem[];
}) {
  const checks = close?.checklist ?? [];
  const passed = checks.filter((check) => check.status === "pass").length;
  const exceptions = (close?.exceptions ?? []).filter((x) => x.status === "open" && x.kind !== "variance" && x.kind !== "duplicate").length;
  const waitingOnYou = Math.max(exceptions, asks.length);
  // one waiting to-do opens straight on it; several open the list
  const todoHref = asks.length === 1 ? `/client/todo#${encodeURIComponent(asks[0].approval.id)}` : "/client/todo";
  return (
    <>
      <div className={cn(ROW, "space-y-4")}>
        <p className="text-sm leading-6 text-ink-2">{openSentence(status, label, controller, asks)}</p>
        {checks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-[0.8125rem] font-medium text-ink-2">Close checks passed</span>
            <SegmentBar className="w-40 max-w-full" total={checks.length} value={passed} tone="ok" label="Close checks passed" />
            <span className="font-mono text-xs tabular-nums text-ink-3">
              {passed} of {checks.length}
            </span>
          </div>
        ) : null}
      </div>
      {waitingOnYou > 0 ? (
        <div className={cn(ROW, "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6")}>
          <div className="min-w-0">
            <MarkerLine tone="blue" className="text-sm font-medium text-info-fg">
              {waitingOnYou} {waitingOnYou === 1 ? "item needs" : "items need"} a quick answer from you
            </MarkerLine>
            <p className="mt-1 pl-3.5 text-[0.8125rem] leading-5 text-ink-2">
              We found transactions we cannot explain on our own. Your answer lets us finish the month.
            </p>
          </div>
          <LinkButton href={todoHref} size="sm" iconRight={<ArrowRight />} className="self-start sm:self-center">
            Open To-do
          </LinkButton>
        </div>
      ) : null}
    </>
  );
}

/**
 * Whose move the month is: the client's (info) while one of their to-dos holds the close up, otherwise the close's
 * own status, and the sign-off in ok once it is final. A signed-off month whose bank statement and books still
 * differ is the accounting team's move (warn): it is not final.
 */
function CloseStatusMark({
  close,
  status,
  asks,
  today,
}: {
  close: ClosePeriod | null;
  status: CloseStatus;
  asks: TodoItem[];
  today: string;
}) {
  if (close && close.status === "closed") {
    const when = onDemoDay(close.signed_off_at, today);
    const by = close.signed_off_by ?? "your accounting team";
    if (unreconciled(close)) {
      return (
        <MarkerLine tone="amber" className="font-medium text-warn-fg">
          Signed off by {by}
          {when ? ` ${when}` : ""}, not final
        </MarkerLine>
      );
    }
    return (
      <MarkerLine tone="emerald" className="font-medium text-ok-fg">
        Closed, signed off by {by}
        {when ? ` ${when}` : ""}
      </MarkerLine>
    );
  }
  if (status === "closed") {
    return (
      <MarkerLine tone="emerald" className="font-medium text-ok-fg">
        Closed
      </MarkerLine>
    );
  }
  if (asks.length > 0) return <StatusText tone="blue">{waitingOn(asks).mark}</StatusText>;
  return <StatusChip kind="close" status={status} />;
}

function ClosePanel({
  period,
  periodLabel,
  periodStatus,
  onOpenTab,
}: {
  period: string | undefined;
  periodLabel: string;
  periodStatus: CloseStatus | undefined;
  onOpenTab: (tab: JumpTarget) => void;
}) {
  const { client, meta } = usePortal();
  const { data, error, loading, refresh } = useApi(() => clientApi.closePackage(period), {
    deps: [period],
    topics: ["finance", "workflows", "approvals"],
    keepPrevious: false,
  });
  // The client's open to-dos: a close that waits on one of them is the client's move, whatever its own status says.
  const todos = useApi(() => clientApi.todos(), { topics: ["approvals", "workflows"] });
  const close = data ?? null;
  const status: CloseStatus = close?.status ?? periodStatus ?? "open";
  const label = close?.label ?? periodLabel;
  const controller = client?.controller_name ?? "your controller";
  const ready = data !== undefined;
  const titleId = useId();
  const asks =
    close && close.status !== "closed" && close.workflow_id
      ? (todos.data?.pending ?? []).filter((item) => item.approval.workflow_id === close.workflow_id)
      : [];

  return (
    <section aria-labelledby={titleId} className="ui-card min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-[1_1_16rem]">
          <h2 id={titleId} className="text-sm font-semibold leading-5 tracking-tight text-ink">
            Month-end close
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{label} · how final these numbers are</p>
        </div>
        {ready ? (
          <div className="min-w-0 max-w-full pt-px">
            <CloseStatusMark close={close} status={status} asks={asks} today={meta.today} />
          </div>
        ) : null}
      </header>
      <div className="divide-y divide-line">
        {loading && !ready ? (
          <div className={ROW}>
            <LoadingBlock rows={3} />
          </div>
        ) : null}
        {error && !ready ? (
          <div className={ROW}>
            <ErrorState error={error} onRetry={() => void refresh()} />
          </div>
        ) : null}
        {ready ? (
          close && close.status === "closed" ? (
            <ClosedDetails close={close} label={label} />
          ) : status === "closed" ? (
            <div className={ROW}>
              <p className="text-sm font-medium leading-6 text-ink">The books for {label} are closed</p>
              <p className="text-sm leading-6 text-ink-2">The month has been reviewed and locked by your accounting team.</p>
            </div>
          ) : (
            <OpenDetails close={close} status={status} label={label} controller={controller} asks={asks} />
          )
        ) : null}

        <MonthNumbers period={period} />

        <div className={cn(ROW, "flex flex-wrap items-center gap-2 py-3.5")}>
          <Button variant="secondary" size="sm" iconRight={<ArrowRight />} onClick={() => onOpenTab("pnl")}>
            See the full profit &amp; loss
          </Button>
          <AskGrokButton size="sm" prefill={`Walk me through how ${label} went for my business.`}>
            Ask Grok Bot about {label}
          </AskGrokButton>
        </div>
      </div>
    </section>
  );
}

// ───────────────────────────── the tab ─────────────────────────────
/** Finances > Overview: where the business stands today, the six-month trend, and how final the selected month is. */
export function OverviewTab({
  period,
  periodLabel,
  periodStatus,
  onOpenTab,
}: {
  period: string | undefined;
  periodLabel: string;
  periodStatus: CloseStatus | undefined;
  onOpenTab: (tab: JumpTarget) => void;
}) {
  const { data: overview, error, loading, refresh } = useApi(() => clientApi.overview(), { topics: ["finance"] });

  return (
    <RevealGroup className="space-y-8 sm:space-y-10">
      {loading && !overview ? (
        <div key="loading" className="space-y-8">
          <KpiTilesSkeleton />
          <Card>
            <LoadingBlock rows={6} />
          </Card>
        </div>
      ) : null}
      {error && !overview ? <ErrorState key="error" error={error} onRetry={() => void refresh()} /> : null}

      {overview ? (
        <Section
          key="today"
          title="Where you stand today"
          rule={false}
          contentClassName="pt-2"
          action={<span className="text-[0.8125rem] text-ink-3">As of {dateFull(overview.as_of)}</span>}
        >
          <KpiTiles overview={overview} onJump={onOpenTab} />
        </Section>
      ) : null}
      {overview ? <TrendSection key="trend" overview={overview} /> : null}
      {overview ? <PlainEnglish key="plain" overview={overview} /> : null}

      <ClosePanel key="close" period={period} periodLabel={periodLabel} periodStatus={periodStatus} onOpenTab={onOpenTab} />
    </RevealGroup>
  );
}
