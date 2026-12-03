"use client";

import { ChevronRight } from "lucide-react";
import { Figure } from "@/components/fx";
import { DeltaMark, Skeleton, Stat } from "@/components/ui";
import { Sparkline } from "@/components/domain";
import type { FinancialOverview } from "@/lib/types";
import { ChangeNote, NoteAndBar, NumberStrip, stripCell } from "./number-strip";
import {
  PayablesBar,
  ReceivablesBar,
  cashNote,
  directionOf,
  marginNote,
  payablesNote,
  pointsDelta,
  profitNote,
  receivablesNote,
  relativeDelta,
  revenueNote,
  signedMoney,
} from "./numbers";

/** Month-end cash as one fine line, with the months it covers. Nothing when there are fewer than two months. */
function CashTrend({ overview }: { overview: FinancialOverview }) {
  const months = overview.monthly ?? [];
  if (months.length <= 1) return null;
  const cash = months.map((m) => m.cash_end);
  const span = `${months[0].label} to ${months[months.length - 1].label}`;
  return (
    <div className="flex items-end gap-3" title="Cash in the bank at the end of each month">
      <Sparkline
        values={cash}
        width={176}
        height={44}
        className="text-chart-1"
        ariaLabel={`Cash at the end of each month, ${span}`}
      />
      <p className="text-xs leading-4 text-ink-3">
        Cash at month end
        <br />
        {span}
      </p>
    </div>
  );
}

/**
 * The focal object of Home: cash in the bank as the large figure with its 30-day movement and the month-end trend,
 * then the other five numbers in one ruled strip. Receivables and payables link to their Finances tabs, except in a
 * read-only preview (`readOnly`, the employee portal's view of the client's Home).
 */
export function CashOverview({ overview, readOnly = false }: { overview: FinancialOverview; readOnly?: boolean }) {
  const o = overview;
  const cashDirection = directionOf(o.cash_change_30d);
  const link = !readOnly;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="min-w-0">
          <p className="ui-label">Cash in the bank</p>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            {/* no intro roll: the figure moves only when the balance really changes */}
            <Figure value={o.cash} dimCents className="ui-figure text-5xl sm:text-6xl" />
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <DeltaMark
                delta={{ value: cashDirection === "flat" ? "$0.00" : signedMoney(o.cash_change_30d), direction: cashDirection }}
                className="text-[0.8125rem]"
              />
              <span className="text-[0.8125rem] leading-5 text-ink-3">{cashNote(o)}</span>
            </span>
          </div>
        </div>
        <CashTrend overview={o} />
      </div>

      <NumberStrip count={5} label="This month in numbers" className="mt-6 sm:mt-8">
        <Stat
          bare
          className={stripCell(5, 0, false, true)}
          label="Revenue this month"
          value={<Figure value={o.revenue_mtd} format="compact" />}
          sub={<ChangeNote delta={relativeDelta(o.revenue_mtd, o.revenue_prior)} note={revenueNote(o)} />}
        />
        <Stat
          bare
          className={stripCell(5, 1, false, true)}
          label="Profit this month"
          value={<Figure value={o.net_income_mtd} format="compact" />}
          sub={<ChangeNote delta={relativeDelta(o.net_income_mtd, o.net_income_prior)} note={profitNote(o)} />}
        />
        <Stat
          bare
          className={stripCell(5, 2, false, true)}
          label="Gross margin"
          value={<Figure value={o.gross_margin} format="percent" />}
          sub={<ChangeNote delta={pointsDelta(o.gross_margin, o.gross_margin_prior)} note={marginNote(o)} />}
        />
        <Stat
          bare
          className={stripCell(5, 3, link, true)}
          label="Owed to you"
          value={<Figure value={o.ar_open} format="compact" />}
          icon={link ? <ChevronRight /> : undefined}
          href={link ? "/client/finances#ar" : undefined}
          sub={<NoteAndBar note={receivablesNote(o)} bar={<ReceivablesBar overview={o} />} />}
        />
        <Stat
          bare
          className={stripCell(5, 4, link, true)}
          label="Bills to pay"
          value={<Figure value={o.ap_open} format="compact" />}
          icon={link ? <ChevronRight /> : undefined}
          href={link ? "/client/finances#ap" : undefined}
          sub={<NoteAndBar note={payablesNote(o)} bar={<PayablesBar overview={o} />} />}
        />
      </NumberStrip>
    </div>
  );
}

/** The same block while the numbers load. */
export function CashOverviewSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading your numbers…</span>
      <Skeleton className="h-3 w-28" />
      <Skeleton className="mt-4 h-12 w-72 max-w-full sm:h-14" />
      <NumberStrip count={5} className="mt-6 sm:mt-8">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={stripCell(5, i)}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-3 w-32 max-w-full" />
            </div>
          </div>
        ))}
      </NumberStrip>
    </div>
  );
}
