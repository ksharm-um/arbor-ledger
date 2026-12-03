"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Figure } from "@/components/fx";
import { Skeleton, Stat } from "@/components/ui";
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
  signedCompact,
} from "./numbers";

/** Clicking anywhere on the wrapped tile (it is a real link) also tells the page, e.g. to switch tabs in place. */
function Jump({ onJump, children }: { onJump?: () => void; children: ReactNode }) {
  if (!onJump) return <>{children}</>;
  return (
    <div className="contents" onClick={onJump}>
      {children}
    </div>
  );
}

/**
 * The six owner numbers in one ruled strip (used by Finances > Overview; Home sets cash apart as its focal figure).
 * The strip follows its own width, so it adapts while the Ask Grok panel takes space from the page. Each change sits
 * on its own line under its figure (`ChangeNote`, as on Home), so the notes of a row line up whatever the figures' widths.
 */
export function KpiTiles({
  overview,
  onJump,
}: {
  overview: FinancialOverview;
  /** optional: called when the receivables / payables tile is clicked (the Finances page switches tabs in place) */
  onJump?: (target: "ar" | "ap") => void;
}) {
  const o = overview;
  const cashDirection = directionOf(o.cash_change_30d);
  return (
    <NumberStrip count={6} label="Where you stand">
      <Stat
        bare
        className={stripCell(6, 0, false, true)}
        label="Cash in the bank"
        value={<Figure value={o.cash} format="compact" />}
        sub={
          <ChangeNote
            delta={{ value: cashDirection === "flat" ? "$0" : signedCompact(o.cash_change_30d), direction: cashDirection }}
            note={cashNote(o)}
          />
        }
      />
      <Stat
        bare
        className={stripCell(6, 1, false, true)}
        label="Revenue this month"
        value={<Figure value={o.revenue_mtd} format="compact" />}
        sub={<ChangeNote delta={relativeDelta(o.revenue_mtd, o.revenue_prior)} note={revenueNote(o)} />}
      />
      <Stat
        bare
        className={stripCell(6, 2, false, true)}
        label="Profit this month"
        value={<Figure value={o.net_income_mtd} format="compact" />}
        sub={<ChangeNote delta={relativeDelta(o.net_income_mtd, o.net_income_prior)} note={profitNote(o)} />}
      />
      <Stat
        bare
        className={stripCell(6, 3, false, true)}
        label="Gross margin"
        value={<Figure value={o.gross_margin} format="percent" />}
        sub={<ChangeNote delta={pointsDelta(o.gross_margin, o.gross_margin_prior)} note={marginNote(o)} />}
      />
      <Jump onJump={onJump ? () => onJump("ar") : undefined}>
        <Stat
          bare
          className={stripCell(6, 4, true, true)}
          label="Owed to you"
          value={<Figure value={o.ar_open} format="compact" />}
          icon={<ChevronRight />}
          href="/client/finances#ar"
          sub={<NoteAndBar note={receivablesNote(o)} bar={<ReceivablesBar overview={o} />} />}
        />
      </Jump>
      <Jump onJump={onJump ? () => onJump("ap") : undefined}>
        <Stat
          bare
          className={stripCell(6, 5, true, true)}
          label="Bills to pay"
          value={<Figure value={o.ap_open} format="compact" />}
          icon={<ChevronRight />}
          href="/client/finances#ap"
          sub={<NoteAndBar note={payablesNote(o)} bar={<PayablesBar overview={o} />} />}
        />
      </Jump>
    </NumberStrip>
  );
}

/** The strip while the numbers load: same cells, shimmering lines. */
export function KpiTilesSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading your numbers…</span>
      <NumberStrip count={6}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={stripCell(6, i)}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </NumberStrip>
    </div>
  );
}
