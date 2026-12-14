"use client";

import { useId, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Button, Card, CardHeader, ErrorState, LoadingBlock, Select, Spinner } from "@/components/ui";
import { BalanceSheetTable, CashFlowTable, Money, PnLTable, TrialBalanceTable } from "@/components/domain";
import { usePortal } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { balanceSheetCsvTotals } from "@/lib/balance-sheet-csv";
import { dateLong, downloadCsv, pct, periodEnd, periodLabel } from "@/lib/format";
import { useApi, type UseApiResult } from "@/lib/hooks";
import type { BalanceSheet, CashFlow, PnL, ReportLine, TrialBalance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Segmented } from "../Segmented";

export type FinancialView = "pnl" | "balance_sheet" | "cash_flow" | "trial_balance";

const VIEWS: { id: FinancialView; label: string }[] = [
  { id: "pnl", label: "P&L" },
  { id: "balance_sheet", label: "Balance sheet" },
  { id: "cash_flow", label: "Cash flow" },
  { id: "trial_balance", label: "Trial balance" },
];

// Titles, drill-downs and CSV filenames already use the new selection on the first render.
const REPORT_OPTIONS = { topics: ["finance", "workflows"], keepPrevious: false };

interface Figure {
  label: string;
  value: ReactNode;
  /** an amount, set in mono */
  mono?: boolean;
}

/** The statement's headline totals as one ruled row under the card header. */
function FigureRow({ figures }: { figures: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px border-b border-line bg-line @2xl:grid-cols-4">
      {figures.map((figure) => (
        <div key={figure.label} className="min-w-0 bg-surface px-4 py-3 sm:px-5">
          <dt className="ui-label truncate">{figure.label}</dt>
          <dd className={cn("mt-1 truncate text-ink", figure.mono ? "font-mono text-[0.9375rem] tabular-nums" : "text-sm leading-[1.375rem]")}>
            {figure.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Loading / error / content frame shared by the four statements: one card with a header, the totals and the table. */
function Report<T>({
  query,
  title,
  subtitle,
  figures,
  exportRows,
  filename,
  children,
}: {
  query: UseApiResult<T>;
  title: string;
  subtitle: string;
  figures: (data: T) => Figure[];
  exportRows: (data: T) => (string | number | null)[][];
  filename: string;
  children: (data: T) => ReactNode;
}) {
  const { data, error, loading, refreshing, refresh } = query;
  return (
    <Card padded={false}>
      <CardHeader
        inset
        title={title}
        subtitle={subtitle}
        action={
          data !== undefined ? (
            <>
              {refreshing ? <Spinner className="size-4 text-ink-4" label="Refreshing" /> : null}
              <Button size="sm" variant="secondary" icon={<Download />} onClick={() => downloadCsv(filename, exportRows(data))}>
                Export CSV
              </Button>
            </>
          ) : null
        }
      />
      {loading && data === undefined ? (
        <div className="px-4 py-4 sm:px-5">
          <LoadingBlock rows={9} />
        </div>
      ) : error && data === undefined ? (
        <div className="p-4 sm:p-5">
          <ErrorState error={error} onRetry={() => void refresh()} />
        </div>
      ) : data !== undefined ? (
        <>
          <FigureRow figures={figures(data)} />
          <div className="pb-2">{children(data)}</div>
        </>
      ) : null}
    </Card>
  );
}

const lineRows = (section: string, lines: ReportLine[]) => lines.map((l) => [section, l.code, l.name, l.amount, l.prior]);

function PnlReport({ clientId, period, onDrill }: { clientId: string; period: string; onDrill: (code: string) => void }) {
  const query = useApi<PnL>(() => employeeApi.pnl(clientId, period), { ...REPORT_OPTIONS, deps: [clientId, period] });
  return (
    <Report
      query={query}
      title={`Profit & loss · ${periodLabel(period)}`}
      subtitle={
        query.data?.prior_period
          ? `Revenue, cost of goods sold and operating expenses, compared with ${periodLabel(query.data.prior_period)}.`
          : "Revenue, cost of goods sold and operating expenses."
      }
      filename={`pnl-${clientId}-${period}`}
      exportRows={(pnl) => [
        ["Section", "Code", "Account", pnl.label, pnl.prior_period ? periodLabel(pnl.prior_period) : "Prior"],
        ...lineRows("Revenue", pnl.revenue),
        ["Revenue", "", "Total revenue", pnl.total_revenue, pnl.prior?.total_revenue ?? null],
        ...lineRows("Cost of goods sold", pnl.cogs),
        ["Cost of goods sold", "", "Total COGS", pnl.total_cogs, pnl.prior?.total_cogs ?? null],
        ["", "", "Gross profit", pnl.gross_profit, pnl.prior?.gross_profit ?? null],
        ["", "", "Gross margin (ratio)", pnl.gross_margin, pnl.prior?.gross_margin ?? null],
        ...lineRows("Operating expenses", pnl.expenses),
        ["Operating expenses", "", "Total expenses", pnl.total_expenses, pnl.prior?.total_expenses ?? null],
        ["", "", "Net income", pnl.net_income, pnl.prior?.net_income ?? null],
      ]}
      figures={(pnl) => [
        { label: "Revenue", value: <Money value={pnl.total_revenue} />, mono: true },
        { label: "Gross profit", value: <Money value={pnl.gross_profit} />, mono: true },
        { label: "Gross margin", value: pct(pnl.gross_margin), mono: true },
        { label: "Net income", value: <Money value={pnl.net_income} />, mono: true },
      ]}
    >
      {(pnl) => <PnLTable pnl={pnl} onLineClick={(line) => onDrill(line.code)} />}
    </Report>
  );
}

function BalanceSheetReport({ clientId, asOf, onDrill }: { clientId: string; asOf: string; onDrill: (code: string) => void }) {
  const query = useApi<BalanceSheet>(() => employeeApi.balanceSheet(clientId, asOf), { ...REPORT_OPTIONS, deps: [clientId, asOf] });
  return (
    <Report
      query={query}
      title={`Balance sheet · as of ${dateLong(asOf)}`}
      subtitle="Assets, liabilities and equity on that day."
      filename={`balance-sheet-${clientId}-${asOf}`}
      exportRows={(bs) => {
        const { liabilitiesAndEquity, prior } = balanceSheetCsvTotals(bs);
        return [
          ["Section", "Code", "Account", `As of ${bs.as_of}`, "Prior"],
          ...lineRows("Assets", bs.assets),
          ["Assets", "", "Total assets", bs.total_assets, prior?.assets ?? null],
          ...lineRows("Liabilities", bs.liabilities),
          ["Liabilities", "", "Total liabilities", bs.total_liabilities, prior?.liabilities ?? null],
          ...lineRows("Equity", bs.equity),
          ["Equity", "", "Total equity", bs.total_equity, prior?.equity ?? null],
          ...(prior ? [["", "", "Total liabilities & equity", liabilitiesAndEquity, prior.liabilitiesAndEquity]] : []),
        ];
      }}
      figures={(bs) => [
        { label: "Total assets", value: <Money value={bs.total_assets} />, mono: true },
        { label: "Total liabilities", value: <Money value={bs.total_liabilities} />, mono: true },
        { label: "Total equity", value: <Money value={bs.total_equity} />, mono: true },
        { label: "As of", value: dateLong(bs.as_of) },
      ]}
    >
      {(bs) => <BalanceSheetTable bs={bs} className="pt-3" onLineClick={(line) => onDrill(line.code)} />}
    </Report>
  );
}

function CashFlowReport({ clientId, period }: { clientId: string; period: string }) {
  const query = useApi<CashFlow>(() => employeeApi.cashFlow(clientId, period), { ...REPORT_OPTIONS, deps: [clientId, period] });
  const subtotal = (lines: ReportLine[]) => {
    const total = lines.reduce((sum, line) => sum + Math.abs(line.amount), 0);
    return Math.round(total * 100) / 100;
  };
  return (
    <Report
      query={query}
      title={`Cash flow · ${periodLabel(period)}`}
      subtitle="Money that actually moved through the bank account."
      filename={`cash-flow-${clientId}-${period}`}
      exportRows={(cf) => [
        ["Section", "Code", "Line", cf.label],
        ["", "", "Opening cash", cf.opening_cash],
        ...cf.inflows.map((l) => ["Money in", l.code, l.name, Math.abs(l.amount)]),
        ["", "", "Total cash in", subtotal(cf.inflows)],
        ...cf.outflows.map((l) => ["Money out", l.code, l.name, -Math.abs(l.amount)]),
        ["", "", "Total cash out", -subtotal(cf.outflows)],
        ["", "", "Net change", cf.net_change],
        ["", "", "Closing cash", cf.closing_cash],
      ]}
      figures={(cf) => [
        { label: "Opening cash", value: <Money value={cf.opening_cash} />, mono: true },
        { label: "Net change", value: <Money value={cf.net_change} />, mono: true },
        { label: "Closing cash", value: <Money value={cf.closing_cash} />, mono: true },
        { label: "Period", value: cf.label },
      ]}
    >
      {(cf) => <CashFlowTable cf={cf} />}
    </Report>
  );
}

function TrialBalanceReport({ clientId, asOf }: { clientId: string; asOf: string }) {
  const query = useApi<TrialBalance>(() => employeeApi.trialBalance(clientId, asOf), { ...REPORT_OPTIONS, deps: [clientId, asOf] });
  return (
    <Report
      query={query}
      title={`Trial balance · as of ${dateLong(asOf)}`}
      subtitle="Every account with a balance, debits against credits."
      filename={`trial-balance-${clientId}-${asOf}`}
      exportRows={(tb) => [
        ["Code", "Account", "Type", "Debit", "Credit"],
        ...tb.rows.map((r) => [r.code, r.name, r.type, r.debit, r.credit]),
        ["", "Total", "", tb.total_debit, tb.total_credit],
      ]}
      figures={(tb) => [
        { label: "Total debits", value: <Money value={tb.total_debit} />, mono: true },
        { label: "Total credits", value: <Money value={tb.total_credit} />, mono: true },
        { label: "Accounts", value: tb.rows.length, mono: true },
        { label: "As of", value: dateLong(tb.as_of) },
      ]}
    >
      {(tb) => <TrialBalanceTable tb={tb} className="pt-3" />}
    </Report>
  );
}

export function FinancialsTab({
  clientId,
  periods,
  view,
  period,
  onChange,
  onDrill,
}: {
  clientId: string;
  /** newest first */
  periods: { period: string; label: string }[];
  view: FinancialView;
  period: string;
  onChange: (next: { view: FinancialView; period: string }) => void;
  /** open the Ledger tab filtered to an account ("" period = all periods) */
  onDrill: (accountCode: string, period: string) => void;
}) {
  const { meta } = usePortal();
  const selectId = useId();
  const fallback = periods[0]?.period ?? meta.period;
  const active = period || fallback;
  const options = periods.some((p) => p.period === active) ? periods : [{ period: active, label: periodLabel(active) }, ...periods];
  // a balance for the period still in progress is "as of today", not as of a month end that has not happened
  const end = periodEnd(active);
  const asOf = active === meta.period && meta.today < end ? meta.today : end;
  const pointInTime = view === "balance_sheet" || view === "trial_balance";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Segmented<FinancialView> label="Financial statement" value={view} onChange={(next) => onChange({ view: next, period: active })} options={VIEWS} />
        <div className="flex items-center gap-2.5">
          <label htmlFor={selectId} className="whitespace-nowrap text-[0.8125rem] text-ink-3">
            {pointInTime ? "As of the end of" : "Period"}
          </label>
          <Select
            id={selectId}
            value={active}
            onChange={(event) => onChange({ view, period: event.target.value })}
            className="h-8 w-auto py-0 text-[0.8125rem]"
          >
            {options.map((p) => (
              <option key={p.period} value={p.period}>
                {periodLabel(p.period)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {view === "pnl" ? <PnlReport clientId={clientId} period={active} onDrill={(code) => onDrill(code, active)} /> : null}
      {view === "balance_sheet" ? <BalanceSheetReport clientId={clientId} asOf={asOf} onDrill={(code) => onDrill(code, "")} /> : null}
      {view === "cash_flow" ? <CashFlowReport clientId={clientId} period={active} /> : null}
      {view === "trial_balance" ? <TrialBalanceReport clientId={clientId} asOf={asOf} /> : null}

      <p className="text-xs leading-5 text-ink-3">
        {view === "pnl" || view === "balance_sheet"
          ? "Select an account line to open its journal entries in the Ledger tab. Reports are computed from posted entries only."
          : "Reports are computed from posted entries only; proposed entries appear after approval."}
      </p>
    </div>
  );
}
