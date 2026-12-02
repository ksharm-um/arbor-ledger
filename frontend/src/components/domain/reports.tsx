"use client";

import type { ReactNode } from "react";
import { ArrowRight, Check, TriangleAlert } from "lucide-react";
import { changePct, cn, dateLong, money, pct, periodEnd, titleCase, toDate } from "@/lib/format";
import type { BalanceSheet, CashFlow, PnL, ReportLine, TrialBalance } from "@/lib/types";
import { isZero, shortPeriod, signedMoney } from "./shared";

/** Balance-sheet line computed from the P&L (not a ledger account), so it has no transactions to open. */
const COMPUTED_CODES = new Set(["3900"]);

/*
 * The statement pattern (docs/DESIGN_SYSTEM.md section 6): small section labels, account rows with the code in mono,
 * amounts right-aligned in mono, a rule above subtotals and a heavier rule above totals. The tables carry no surface
 * of their own: they sit on whatever the page provides (usually a `Card padded={false}`), so the edge padding matches
 * the kit table and `CardHeader inset`.
 */
const edge = "px-3 first:pl-5 last:pr-5";
const tableBase = "w-full border-separate border-spacing-0 text-left text-[0.84375rem] leading-5 text-ink-2";
/** two-column tables fit a phone; comparison tables scroll horizontally below ~34rem */
const tableFor = (wide: boolean) => cn(tableBase, wide && "min-w-[34rem]");
const headCell = cn(edge, "whitespace-nowrap border-b border-line py-2 text-xs font-medium leading-4 text-ink-3");
const lineCell = cn(edge, "py-1.5");
/** mono, tabular, right-aligned: the kit's money column */
const num = "ui-num";

type Level = "subtotal" | "total" | "grand";
/** the rule above the row: a hairline for subtotals, an ink rule for totals */
const RULE: Record<Level, string> = {
  subtotal: "border-t border-line-2",
  total: "border-t border-ink",
  grand: "border-t border-ink",
};
const ROW_PAD: Record<Level, string> = { subtotal: "py-2", total: "py-2.5", grand: "py-3" };

function sum(lines: ReportLine[], pick: (l: ReportLine) => number | null): number {
  return lines.reduce((total, l) => total + (pick(l) ?? 0), 0);
}

/** A small "it ties out" confirmation, or the difference when it does not. Shared with the journal entry table. */
export function BalanceMark({
  balanced,
  difference,
  okLabel = "Balanced",
  badLabel = "Out of balance",
  className,
}: {
  balanced: boolean;
  difference?: number;
  okLabel?: string;
  badLabel?: string;
  className?: string;
}) {
  return balanced ? (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-xs font-normal leading-4 text-ink-2", className)}>
      <Check className="h-3.5 w-3.5 text-ok-fg" strokeWidth={2.25} aria-hidden="true" />
      {okLabel}
    </span>
  ) : (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium leading-4 text-danger-fg", className)}>
      <TriangleAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>
        {badLabel}
        {difference !== undefined && !isZero(difference) ? (
          <>
            {" by "}
            <span className="font-mono tabular-nums tracking-[-0.02em]">{money(Math.abs(difference))}</span>
          </>
        ) : null}
      </span>
    </span>
  );
}

/**
 * The movement against the prior period, in ink with its sign. Colour in this product says whose move it is
 * (DESIGN_SYSTEM section 2), so a cost that went up is not drawn in the "blocked" red; screen readers still hear
 * whether the movement is favourable.
 */
function Change({ current, prior, invert = false }: { current: number; prior: number | null | undefined; invert?: boolean }) {
  if (prior === null || prior === undefined) return <span className="text-ink-3">—</span>;
  const diff = current - prior;
  if (isZero(diff)) return <span className="text-ink-3">—</span>;
  const good = diff > 0 !== invert;
  const rel = changePct(current, prior);
  return (
    <span className="text-ink-2">
      {signedMoney(diff)}
      {rel ? <span className="ml-2 hidden text-xs font-normal text-ink-3 md:inline">{rel}</span> : null}
      <span className="sr-only">{good ? ", favourable" : ", unfavourable"}</span>
    </span>
  );
}

function Head({ first, current, prior }: { first: string; current: string; prior: string | null }) {
  return (
    <thead>
      <tr>
        <th scope="col" className={headCell}>
          {first}
        </th>
        <th scope="col" className={cn(headCell, "text-right")}>
          {current}
        </th>
        {prior !== null ? (
          <>
            <th scope="col" className={cn(headCell, "text-right")}>
              {prior}
            </th>
            <th scope="col" className={cn(headCell, "text-right")}>
              Change
            </th>
          </>
        ) : null}
      </tr>
    </thead>
  );
}

function SectionRow({ label, span }: { label: string; span: number }) {
  return (
    <tr>
      <th scope="colgroup" colSpan={span} className={cn(edge, "pb-1.5 pt-5 text-left text-xs font-medium leading-4 text-ink-3")}>
        {label}
      </th>
    </tr>
  );
}

function EmptyRow({ span, text }: { span: number; text: string }) {
  return (
    <tr>
      <td colSpan={span} className={cn(lineCell, "text-ink-3")}>
        {text}
      </td>
    </tr>
  );
}

function LineRow({
  line,
  showPrior,
  invert,
  onClick,
  display,
}: {
  line: ReportLine;
  showPrior: boolean;
  invert?: boolean;
  onClick?: (line: ReportLine) => void;
  /** optional transform for the displayed amount (e.g. show outflows as negatives) */
  display?: (n: number) => number;
}) {
  const clickable = !!onClick && !COMPUTED_CODES.has(line.code);
  const show = display ?? ((n: number) => n);
  const name = (
    <>
      {line.code ? <span className="w-9 shrink-0 font-mono text-xs tabular-nums text-ink-3">{line.code}</span> : null}
      <span className="min-w-0 text-ink">{line.name}</span>
    </>
  );
  return (
    <tr
      className={cn("group", clickable && "cursor-pointer transition-colors duration-100 hover:bg-hover has-[:focus-visible]:bg-hover")}
      onClick={clickable ? () => onClick?.(line) : undefined}
    >
      <td className={lineCell}>
        {clickable ? (
          // 28px tall for a finger; the negative margin keeps the row as dense as the rows around it
          <button type="button" title="View transactions" className="-my-1 flex w-full min-w-0 items-baseline gap-2.5 rounded-[4px] py-1 text-left">
            {name}
            <span className="sr-only">View transactions</span>
            <span
              aria-hidden="true"
              className="inline-flex shrink-0 self-center text-ink-3 opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-within:opacity-100"
            >
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </button>
        ) : (
          <span
            className="flex min-w-0 items-baseline gap-2.5"
            title={COMPUTED_CODES.has(line.code) ? "Computed from this year's profit and loss" : undefined}
          >
            {name}
          </span>
        )}
      </td>
      <td className={cn(lineCell, num, "text-ink")}>{money(show(line.amount))}</td>
      {showPrior ? (
        <>
          <td className={cn(lineCell, num, "text-ink-3")}>{line.prior === null || line.prior === undefined ? "—" : money(show(line.prior))}</td>
          <td className={cn(lineCell, num)}>
            <Change current={line.amount} prior={line.prior} invert={invert} />
          </td>
        </>
      ) : null}
    </tr>
  );
}

function TotalRow({
  label,
  amount,
  prior,
  showPrior,
  invert,
  level = "subtotal",
  sub,
  priorSub,
  changeSub,
  amountClassName,
}: {
  label: ReactNode;
  amount: ReactNode;
  prior?: number | null;
  showPrior: boolean;
  invert?: boolean;
  /** subtotal = medium under a hairline · total = semibold under an ink rule · grand = the bottom line */
  level?: Level;
  sub?: ReactNode;
  priorSub?: ReactNode;
  changeSub?: ReactNode;
  /** colour for the amount when the amount itself is a movement (net change in cash) */
  amountClassName?: string;
}) {
  const weight = level === "subtotal" ? "font-medium" : "font-semibold";
  const cell = cn(edge, ROW_PAD[level], RULE[level], "align-top");
  const subLine = "mt-0.5 block font-sans text-xs font-normal leading-4 tracking-normal text-ink-3";
  const value = typeof amount === "number" ? money(amount) : amount;
  return (
    <tr>
      <th scope="row" className={cn(cell, weight, "text-left text-ink", level === "grand" && "text-[0.9375rem]")}>
        {label}
        {sub ? <span className={subLine}>{sub}</span> : null}
      </th>
      <td className={cn(cell, num, weight, level === "grand" && "text-[0.875rem]", amountClassName ?? "text-ink")}>{value}</td>
      {showPrior ? (
        <>
          <td className={cn(cell, num, "text-ink-3")}>
            {prior === null || prior === undefined ? "—" : money(prior)}
            {priorSub ? <span className={subLine}>{priorSub}</span> : null}
          </td>
          <td className={cn(cell, num, "font-medium")}>
            {typeof amount === "number" ? <Change current={amount} prior={prior} invert={invert} /> : null}
            {changeSub ? <span className={subLine}>{changeSub}</span> : null}
          </td>
        </>
      ) : null}
    </tr>
  );
}

function points(current: number, prior: number): string {
  const pts = (current - prior) * 100;
  if (Math.abs(pts) < 0.05) return "no change";
  return `${pts > 0 ? "+" : ""}${pts.toFixed(1)} pts`;
}

/**
 * The date the balance sheet's prior column stands for. The API compares a balance sheet with the end of the month
 * before the one `as_of` falls in (backend accounting.balance_sheet), so as of Nov 30 that is Oct 31, and as of
 * Dec 1 it is Nov 30.
 */
function priorMonthEnd(asOf: string): string | null {
  const parts = /^(\d{4})-(\d{2})-\d{2}/.exec(asOf ?? "");
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  return periodEnd(month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`);
}

/** "As of …" on the left, the tie-out confirmation on the right. Sits above the balance sheet and the trial balance. */
function AsOf({ date, children }: { date: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pb-2">
      <p className="text-xs leading-4 text-ink-3">
        As of <span className="font-medium text-ink-2">{dateLong(date)}</span>
      </p>
      {children}
    </div>
  );
}

// ───────────────────────────── P&L ─────────────────────────────
/** Profit & loss with an optional prior-period comparison. Rows become buttons when onLineClick is set. */
export function PnLTable({
  pnl,
  onLineClick,
  className,
}: {
  pnl: PnL;
  onLineClick?: (line: ReportLine) => void;
  className?: string;
}) {
  const showPrior = !!pnl.prior;
  const span = showPrior ? 4 : 2;
  const prior = pnl.prior;
  const noActivity = pnl.revenue.length + pnl.cogs.length + pnl.expenses.length === 0;
  return (
    <div className={cn("ui-table-wrap relative", className)}>
      <table className={tableFor(showPrior)}>
        <caption className="sr-only">Profit and loss, {pnl.label}</caption>
        <Head first="Account" current={shortPeriod(pnl.period)} prior={showPrior ? shortPeriod(pnl.prior_period) : null} />
        <tbody>
          {noActivity ? <EmptyRow span={span} text="No posted activity in this period." /> : null}

          <SectionRow label="Revenue" span={span} />
          {pnl.revenue.length === 0 && !noActivity ? <EmptyRow span={span} text="No revenue recorded" /> : null}
          {pnl.revenue.map((line) => (
            <LineRow key={line.code} line={line} showPrior={showPrior} onClick={onLineClick} />
          ))}
          <TotalRow label="Total revenue" amount={pnl.total_revenue} prior={prior?.total_revenue} showPrior={showPrior} />

          <SectionRow label="Cost of goods sold" span={span} />
          {pnl.cogs.length === 0 && !noActivity ? <EmptyRow span={span} text="No cost of goods sold recorded" /> : null}
          {pnl.cogs.map((line) => (
            <LineRow key={line.code} line={line} showPrior={showPrior} invert onClick={onLineClick} />
          ))}
          <TotalRow label="Total cost of goods sold" amount={pnl.total_cogs} prior={prior?.total_cogs} showPrior={showPrior} invert />

          <TotalRow
            level="total"
            label="Gross profit"
            amount={pnl.gross_profit}
            prior={prior?.gross_profit}
            showPrior={showPrior}
            sub={`${pct(pnl.gross_margin)} margin`}
            priorSub={prior ? `${pct(prior.gross_margin)} margin` : undefined}
            changeSub={prior ? points(pnl.gross_margin, prior.gross_margin) : undefined}
          />

          <SectionRow label="Operating expenses" span={span} />
          {pnl.expenses.length === 0 && !noActivity ? <EmptyRow span={span} text="No operating expenses recorded" /> : null}
          {pnl.expenses.map((line) => (
            <LineRow key={line.code} line={line} showPrior={showPrior} invert onClick={onLineClick} />
          ))}
          <TotalRow label="Total operating expenses" amount={pnl.total_expenses} prior={prior?.total_expenses} showPrior={showPrior} invert />

          <TotalRow level="grand" label="Net income" amount={pnl.net_income} prior={prior?.net_income} showPrior={showPrior} />
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────────── Balance sheet ─────────────────────────────
export function BalanceSheetTable({
  bs,
  onLineClick,
  className,
}: {
  bs: BalanceSheet;
  onLineClick?: (line: ReportLine) => void;
  className?: string;
}) {
  const all = [...bs.assets, ...bs.liabilities, ...bs.equity];
  const showPrior = all.some((l) => l.prior !== null && l.prior !== undefined);
  const span = showPrior ? 4 : 2;
  const priorOf = (lines: ReportLine[]) => (showPrior ? sum(lines, (l) => l.prior) : null);
  const liabilitiesAndEquity = bs.total_liabilities + bs.total_equity;
  // a balance sheet is a point in time, so its columns are dates ("Nov 30, 2026", "Oct 31, 2026"), as the P&L's
  // are its periods
  const priorDate = priorMonthEnd(bs.as_of);
  const currentHead = toDate(bs.as_of) ? dateLong(bs.as_of) : "Balance";
  const priorHead = priorDate ? dateLong(priorDate) : "Prior";
  return (
    <div className={className}>
      <AsOf date={bs.as_of}>
        <BalanceMark
          balanced={bs.balanced}
          difference={bs.total_assets - liabilitiesAndEquity}
          okLabel="Balanced"
          badLabel="Out of balance"
        />
      </AsOf>
      <div className="ui-table-wrap relative">
        <table className={tableFor(showPrior)}>
          <caption className="sr-only">
            Balance sheet as of {dateLong(bs.as_of)}
            {showPrior && priorDate ? `, compared with ${dateLong(priorDate)}` : ""}
          </caption>
          <Head first="Account" current={currentHead} prior={showPrior ? priorHead : null} />
          <tbody>
            <SectionRow label="Assets" span={span} />
            {bs.assets.length === 0 ? <EmptyRow span={span} text="No assets recorded" /> : null}
            {bs.assets.map((line) => (
              <LineRow key={line.code} line={line} showPrior={showPrior} onClick={onLineClick} />
            ))}
            <TotalRow level="total" label="Total assets" amount={bs.total_assets} prior={priorOf(bs.assets)} showPrior={showPrior} />

            <SectionRow label="Liabilities" span={span} />
            {bs.liabilities.length === 0 ? <EmptyRow span={span} text="No liabilities recorded" /> : null}
            {bs.liabilities.map((line) => (
              <LineRow key={line.code} line={line} showPrior={showPrior} invert onClick={onLineClick} />
            ))}
            <TotalRow label="Total liabilities" amount={bs.total_liabilities} prior={priorOf(bs.liabilities)} showPrior={showPrior} invert />

            <SectionRow label="Equity" span={span} />
            {bs.equity.length === 0 ? <EmptyRow span={span} text="No equity recorded" /> : null}
            {bs.equity.map((line) => (
              <LineRow key={line.code} line={line} showPrior={showPrior} onClick={onLineClick} />
            ))}
            <TotalRow label="Total equity" amount={bs.total_equity} prior={priorOf(bs.equity)} showPrior={showPrior} />

            <TotalRow
              level="grand"
              label="Total liabilities & equity"
              amount={liabilitiesAndEquity}
              prior={showPrior ? (priorOf(bs.liabilities) ?? 0) + (priorOf(bs.equity) ?? 0) : null}
              showPrior={showPrior}
            />
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────────────────────────── Cash flow ─────────────────────────────
export function CashFlowTable({ cf, className }: { cf: CashFlow; className?: string }) {
  const totalIn = sum(cf.inflows, (l) => Math.abs(l.amount));
  const totalOut = sum(cf.outflows, (l) => Math.abs(l.amount));
  const out = (n: number) => -Math.abs(n);
  return (
    <div className={cn("ui-table-wrap relative", className)}>
      <table className={tableFor(false)}>
        <caption className="sr-only">Cash flow, {cf.label}</caption>
        <Head first="Cash movement" current={shortPeriod(cf.period)} prior={null} />
        <tbody>
          <tr>
            <th scope="row" className={cn(edge, "pb-2 pt-3.5 text-left font-medium text-ink")}>
              Opening cash
            </th>
            <td className={cn(edge, num, "pb-2 pt-3.5 font-medium text-ink")}>{money(cf.opening_cash)}</td>
          </tr>

          <SectionRow label="Cash in" span={2} />
          {cf.inflows.length === 0 ? <EmptyRow span={2} text="No cash received in this period" /> : null}
          {cf.inflows.map((line) => (
            <LineRow key={`in-${line.code}-${line.name}`} line={line} showPrior={false} display={Math.abs} />
          ))}
          <TotalRow label="Total cash in" amount={totalIn} showPrior={false} />

          <SectionRow label="Cash out" span={2} />
          {cf.outflows.length === 0 ? <EmptyRow span={2} text="No cash paid out in this period" /> : null}
          {cf.outflows.map((line) => (
            <LineRow key={`out-${line.code}-${line.name}`} line={line} showPrior={false} display={out} />
          ))}
          <TotalRow label="Total cash out" amount={-totalOut} showPrior={false} />

          <TotalRow
            level="total"
            label="Net change in cash"
            amount={isZero(cf.net_change) ? money(0) : signedMoney(cf.net_change)}
            showPrior={false}
            amountClassName={isZero(cf.net_change) ? "text-ink" : cf.net_change > 0 ? "text-ok-fg" : "text-danger-fg"}
          />
          <TotalRow level="grand" label="Closing cash" amount={cf.closing_cash} showPrior={false} />
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────────── Trial balance ─────────────────────────────
export function TrialBalanceTable({ tb, className }: { tb: TrialBalance; className?: string }) {
  const rows = tb.rows ?? [];
  const total = cn(edge, ROW_PAD.grand, RULE.grand, "font-semibold text-ink");
  return (
    <div className={className}>
      <AsOf date={tb.as_of}>
        <BalanceMark
          balanced={tb.balanced}
          difference={tb.total_debit - tb.total_credit}
          okLabel="Debits equal credits"
          badLabel="Out of balance"
        />
      </AsOf>
      <div className="ui-table-wrap relative">
        <table className={tableFor(false)}>
          <caption className="sr-only">Trial balance as of {dateLong(tb.as_of)}</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(headCell, "w-16")}>
                Code
              </th>
              <th scope="col" className={headCell}>
                Account
              </th>
              <th scope="col" className={cn(headCell, "hidden sm:table-cell")}>
                Type
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Debit
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Credit
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? <EmptyRow span={5} text="No posted balances as of this date." /> : null}
            {rows.map((row) => (
              <tr key={row.code} className="transition-colors duration-100 hover:bg-hover">
                <td className={cn(lineCell, "font-mono text-xs tabular-nums text-ink-3")}>{row.code}</td>
                <td className={cn(lineCell, "text-ink")}>{row.name}</td>
                <td className={cn(lineCell, "hidden text-xs text-ink-3 sm:table-cell")}>{row.type === "cogs" ? "Cost of goods sold" : titleCase(row.type)}</td>
                <td className={cn(lineCell, num, "text-ink")}>{isZero(row.debit) ? "" : money(row.debit)}</td>
                <td className={cn(lineCell, num, "text-ink")}>{isZero(row.credit) ? "" : money(row.credit)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2} className={cn(total, "text-left text-[0.9375rem]")}>
                Totals
              </th>
              <td className={cn(total, "hidden sm:table-cell")} />
              <td className={cn(total, num, "text-[0.875rem]")}>{money(tb.total_debit)}</td>
              <td className={cn(total, num, "text-[0.875rem]")}>{money(tb.total_credit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
