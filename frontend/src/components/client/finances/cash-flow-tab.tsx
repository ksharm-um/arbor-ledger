"use client";

import type { CSSProperties } from "react";
import { Download } from "lucide-react";
import { Button, Card, ErrorState } from "@/components/ui";
import { CashFlowTable } from "@/components/domain";
import { Reveal, RevealGroup } from "@/components/fx";
import { clientApi } from "@/lib/api";
import { money } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { CashFlow, ReportLine } from "@/lib/types";
import { exportCashFlow } from "./export";
import { CardTitle, Refreshing, TabLoading } from "./parts";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function signed(n: number): string {
  return n > 0 ? `+${money(n)}` : money(n);
}

/** Half the width of a bar in its column: bars are 46% of the column, at most 3.5rem. */
const HALF_BAR = "min(23%, 1.75rem)";

/**
 * The chart series, as in the six-month chart: cash held in the primary series (ink), money in as the signal series,
 * money out as the quiet comparison series drawn hatched with an outline, like costs. Money going out is an ordinary
 * part of a month, not a warning, so it takes no status colour (DESIGN_SYSTEM section 2).
 */
type Series = "held" | "in" | "out";
const SERIES_STYLE: Record<Series, CSSProperties> = {
  held: { backgroundColor: "var(--chart-1)" },
  in: { backgroundColor: "var(--chart-3)" },
  out: {
    backgroundImage: "repeating-linear-gradient(135deg, var(--chart-2) 0 1.25px, transparent 1.25px 3.5px)",
    boxShadow: "inset 0 0 0 1px var(--chart-2)",
  },
};

/** The small square that keys a list to its bar in the bridge, drawn the way the bar is. */
function SeriesKey({ series }: { series: Series }) {
  return <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-[2px]" style={SERIES_STYLE[series]} />;
}

/**
 * Opening cash, money in, money out, closing cash as a bridge: each bar starts where the one before it ended, joined
 * by a hairline, so the eye can follow the cash through the month. Every value is also written under its bar, in ink.
 */
function CashBridge({ cf }: { cf: CashFlow }) {
  const totalIn = round2(cf.inflows.reduce((sum, l) => sum + Math.abs(l.amount), 0));
  const totalOut = round2(cf.outflows.reduce((sum, l) => sum + Math.abs(l.amount), 0));
  const peak = cf.opening_cash + totalIn;
  const lo = Math.min(0, cf.opening_cash, cf.closing_cash, peak - totalOut);
  const hi = Math.max(0, cf.opening_cash, cf.closing_cash, peak);
  const span = hi - lo || 1;
  /** distance from the top of the plot, in % of its height */
  const top = (value: number) => ((hi - value) / span) * 100;

  const rows: { label: string; from: number; to: number; text: string; short: string; series: Series }[] = [
    { label: "You started with", from: 0, to: cf.opening_cash, text: money(cf.opening_cash), short: money(cf.opening_cash, { cents: false }), series: "held" },
    { label: "Money in", from: cf.opening_cash, to: peak, text: signed(totalIn), short: `+${money(totalIn, { cents: false })}`, series: "in" },
    { label: "Money out", from: peak, to: peak - totalOut, text: signed(-totalOut), short: money(-totalOut, { cents: false }), series: "out" },
    { label: "You ended with", from: 0, to: cf.closing_cash, text: money(cf.closing_cash), short: money(cf.closing_cash, { cents: false }), series: "held" },
  ];
  /** where each bar hands over to the next: opening, the peak after money in, what is left after money out */
  const joins = [cf.opening_cash, peak, peak - totalOut];

  const up = cf.net_change > 0.005;
  const down = cf.net_change < -0.005;

  return (
    <div className="@container">
      <p className="text-sm leading-6 text-ink-2">
        {up ? (
          <>
            Your cash went <span className="font-semibold text-ink">up by {money(cf.net_change)}</span> in {cf.label}: more came in
            than went out.
          </>
        ) : down ? (
          <>
            Your cash went <span className="font-semibold text-ink">down by {money(Math.abs(cf.net_change))}</span> in {cf.label}:
            more went out than came in.
          </>
        ) : (
          <>Your cash ended {cf.label} where it started: what came in matched what went out.</>
        )}
      </p>

      <div className="relative mt-6 grid h-36 grid-cols-4" aria-hidden="true">
        {/* the zero line */}
        <span className="absolute inset-x-0 h-px bg-line-2" style={{ top: `${top(0)}%` }} />
        {rows.map((row, i) => {
          const barStyle: CSSProperties = {
            top: `${top(Math.max(row.from, row.to))}%`,
            height: `${Math.max((Math.abs(row.to - row.from) / span) * 100, 0.75)}%`,
          };
          return (
            <div key={row.label} className="relative">
              {i > 0 ? (
                <span className="absolute left-0 h-px bg-ink-4" style={{ top: `${top(joins[i - 1])}%`, right: `calc(50% + ${HALF_BAR})` }} />
              ) : null}
              {i < rows.length - 1 ? (
                <span className="absolute right-0 h-px bg-ink-4" style={{ top: `${top(joins[i])}%`, left: `calc(50% + ${HALF_BAR})` }} />
              ) : null}
              <span
                className="absolute left-1/2 w-[46%] max-w-14 -translate-x-1/2 rounded-[2px] transition-[top,height] duration-500"
                style={{ ...barStyle, ...SERIES_STYLE[row.series] }}
              />
            </div>
          );
        })}
      </div>

      <dl className="mt-3 grid grid-cols-4" aria-label="Cash from the start to the end of the month">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0 text-center">
            <dt className="text-xs leading-4 text-ink-3">{row.label}</dt>
            <dd className="mt-1 font-mono text-xs leading-5 tracking-[-0.02em] tabular-nums text-ink @xs:text-[0.8125rem]">
              {/* a phone-wide bridge drops the cents so four amounts fit side by side; the statement keeps them */}
              <span className="@xs:hidden">{row.short}</span>
              <span className="hidden @xs:inline">{row.text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The biggest lines on one side of the bridge: the top five, the rest folded into one line. */
function Breakdown({
  title,
  tone,
  lines,
  empty,
}: {
  title: string;
  tone: "in" | "out";
  lines: ReportLine[];
  empty: string;
}) {
  const sorted = [...lines].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5);
  const restTotal = round2(rest.reduce((sum, l) => sum + Math.abs(l.amount), 0));
  const max = Math.max(...sorted.map((l) => Math.abs(l.amount)), restTotal, 1);
  const items = top.map((l) => ({ name: l.name, amount: Math.abs(l.amount) }));
  if (rest.length > 0) items.push({ name: `${rest.length} smaller ${rest.length === 1 ? "item" : "items"}`, amount: restTotal });
  return (
    <div className="min-w-0">
      <h3 className="flex items-center gap-2 text-[0.8125rem] font-medium leading-5 text-ink">
        <SeriesKey series={tone} />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-[0.8125rem] leading-5 text-ink-3">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item, i) => (
            <li key={`${item.name}-${i}`}>
              <div className="flex items-baseline justify-between gap-3 text-[0.8125rem] leading-5">
                <span className="min-w-0 truncate text-ink-2" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums tracking-[-0.02em] text-ink">{money(item.amount)}</span>
              </div>
              {/* quiet bars: the series of money in and out is carried by the bridge above and the key in the title */}
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[1px] bg-line" aria-hidden="true">
                <span className="block h-full rounded-[1px] bg-ink-4" style={{ width: `${Math.max((item.amount / max) * 100, 1.5)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Finances > Cash flow: a picture of the month's cash, where it came from, where it went, and the statement. */
export function CashFlowTab({
  period,
  clientName,
}: {
  period: string | undefined;
  clientName: string | null | undefined;
}) {
  const { data: cf, error, loading, refreshing, refresh } = useApi(() => clientApi.cashFlow(period), {
    deps: [period],
    topics: ["finance"],
    keepPrevious: false,
  });

  if (loading && !cf) return <TabLoading rows={10} />;
  if (error && !cf) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!cf) return null;

  return (
    <RevealGroup className="grid items-start gap-6 @4xl:grid-cols-5">
      <Reveal key="bridge" className="min-w-0 @4xl:col-span-2">
        <Card>
          <CardTitle title="Where your cash went" subtitle={`From the first to the last day of ${cf.label}`} />
          <CashBridge cf={cf} />
          <div className="@container mt-6 border-t border-line pt-5">
            <div className="grid gap-6 @lg:grid-cols-2">
              <Breakdown title="Where it came from" tone="in" lines={cf.inflows} empty="No cash came in this month." />
              <Breakdown title="Where it went" tone="out" lines={cf.outflows} empty="No cash went out this month." />
            </div>
          </div>
        </Card>
      </Reveal>

      <Reveal key="statement" className="min-w-0 @4xl:col-span-3">
        <Card padded={false}>
          <CardTitle
            inset
            title={
              <>
                Cash flow
                <Refreshing active={refreshing} />
              </>
            }
            subtitle={
              <>
                <span className="font-medium text-ink-2">{cf.label}</span>
                {" · "}Money that actually moved through your bank account: what was received and what was paid.
              </>
            }
            action={
              <Button variant="secondary" size="sm" icon={<Download />} onClick={() => exportCashFlow(cf, clientName)}>
                Export CSV
              </Button>
            }
          />
          <CashFlowTable cf={cf} />
        </Card>
      </Reveal>
    </RevealGroup>
  );
}
