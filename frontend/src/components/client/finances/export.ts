/** CSV builders for the Finances page. Every export is produced from exactly what is on screen. */
import { balanceSheetCsvTotals } from "@/lib/balance-sheet-csv";
import { actorLabel } from "@/lib/bots";
import { downloadCsv, titleCase } from "@/lib/format";
import type { ApView, ArView, BalanceSheet, CashFlow, LedgerRow, PnL, ReportLine } from "@/lib/types";

type Cell = string | number | null | undefined;

/** "Kerrytown Coffee Roasters" -> "kerrytown-coffee-roasters" */
export function slug(text: string | null | undefined): string {
  const s = (text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "arbor-ledger";
}

function lines(section: string, rows: ReportLine[], withPrior: boolean): Cell[][] {
  return rows.map((l) => (withPrior ? [section, l.code, l.name, l.amount, l.prior] : [section, l.code, l.name, l.amount]));
}

export function exportPnl(pnl: PnL, clientName: string | null | undefined): void {
  const withPrior = !!pnl.prior;
  const p = pnl.prior;
  const total = (label: string, amount: number, prior: number | undefined): Cell[] =>
    withPrior ? ["", "", label, amount, prior ?? ""] : ["", "", label, amount];
  const rows: Cell[][] = [
    ["Profit & loss", pnl.label, clientName ?? ""],
    [],
    withPrior ? ["Section", "Code", "Account", pnl.period, pnl.prior_period ?? "Prior"] : ["Section", "Code", "Account", pnl.period],
    ...lines("Revenue", pnl.revenue, withPrior),
    total("Total revenue", pnl.total_revenue, p?.total_revenue),
    ...lines("Cost of goods sold", pnl.cogs, withPrior),
    total("Total cost of goods sold", pnl.total_cogs, p?.total_cogs),
    total("Gross profit", pnl.gross_profit, p?.gross_profit),
    total("Gross margin (ratio)", pnl.gross_margin, p?.gross_margin),
    ...lines("Operating expenses", pnl.expenses, withPrior),
    total("Total operating expenses", pnl.total_expenses, p?.total_expenses),
    total("Net income", pnl.net_income, p?.net_income),
  ];
  downloadCsv(`${slug(clientName)}-profit-and-loss-${pnl.period}`, rows);
}

export function exportBalanceSheet(bs: BalanceSheet, clientName: string | null | undefined): void {
  const { liabilitiesAndEquity, prior } = balanceSheetCsvTotals(bs);
  const withPrior = prior !== null;
  const total = (label: string, amount: number, previous: number | undefined): Cell[] =>
    withPrior ? ["", "", label, amount, previous] : ["", "", label, amount];
  const rows: Cell[][] = [
    ["Balance sheet", `As of ${bs.as_of}`, clientName ?? ""],
    [],
    withPrior ? ["Section", "Code", "Account", "Balance", "Prior"] : ["Section", "Code", "Account", "Balance"],
    ...lines("Assets", bs.assets, withPrior),
    total("Total assets", bs.total_assets, prior?.assets),
    ...lines("Liabilities", bs.liabilities, withPrior),
    total("Total liabilities", bs.total_liabilities, prior?.liabilities),
    ...lines("Equity", bs.equity, withPrior),
    total("Total equity", bs.total_equity, prior?.equity),
    total("Total liabilities & equity", liabilitiesAndEquity, prior?.liabilitiesAndEquity),
  ];
  downloadCsv(`${slug(clientName)}-balance-sheet-${bs.as_of}`, rows);
}

export function exportCashFlow(cf: CashFlow, clientName: string | null | undefined): void {
  const cents = (n: number) => Math.round(n * 100) / 100;
  const totalIn = cents(cf.inflows.reduce((sum, l) => sum + Math.abs(l.amount), 0));
  const totalOut = cents(cf.outflows.reduce((sum, l) => sum + Math.abs(l.amount), 0));
  const rows: Cell[][] = [
    ["Cash flow", cf.label, clientName ?? ""],
    [],
    ["Section", "Item", "Amount"],
    ["", "Opening cash", cf.opening_cash],
    ...cf.inflows.map((l): Cell[] => ["Cash in", l.name, Math.abs(l.amount)]),
    ["", "Total cash in", totalIn],
    ...cf.outflows.map((l): Cell[] => ["Cash out", l.name, -Math.abs(l.amount)]),
    ["", "Total cash out", -totalOut],
    ["", "Net change in cash", cf.net_change],
    ["", "Closing cash", cf.closing_cash],
  ];
  downloadCsv(`${slug(clientName)}-cash-flow-${cf.period}`, rows);
}

export function exportReceivables(ar: ArView, clientName: string | null | undefined, asOf: string): void {
  const rows: Cell[][] = [
    ["Owed to you (accounts receivable)", `As of ${asOf}`, clientName ?? ""],
    [],
    ["Customer", "Invoice", "Issued", "Due", "Days overdue", "Invoice amount", "Balance", "Status", "Last reminder"],
    ...ar.invoices.map((i): Cell[] => [
      i.customer_name,
      i.number,
      i.issue_date,
      i.due_date,
      i.days_overdue > 0 ? i.days_overdue : 0,
      i.amount,
      i.balance,
      titleCase(i.status),
      i.last_reminder_at ? i.last_reminder_at.slice(0, 10) : "",
    ]),
    [],
    ["", "", "", "", "", "Total owed to you", ar.total],
    ["", "", "", "", "", "Of which overdue", ar.overdue],
  ];
  downloadCsv(`${slug(clientName)}-owed-to-you-${asOf}`, rows);
}

export function exportPayables(ap: ApView, clientName: string | null | undefined, asOf: string): void {
  const rows: Cell[][] = [
    ["Bills to pay (accounts payable)", `As of ${asOf}`, clientName ?? ""],
    [],
    ["Vendor", "Invoice", "Invoice date", "Due", "Days until due", "Amount", "Category", "Status", "Description"],
    ...ap.bills.map((b): Cell[] => [
      b.vendor_name,
      b.invoice_number,
      b.invoice_date,
      b.due_date,
      b.days_until_due,
      b.amount,
      b.category_name ? `${b.category_code ?? ""} ${b.category_name}`.trim() : "",
      titleCase(b.status),
      b.description,
    ]),
    [],
    ["", "", "", "", "Total to pay", ap.total],
    ["", "", "", "", "Due in the next 7 days", ap.due_7d],
  ];
  downloadCsv(`${slug(clientName)}-bills-to-pay-${asOf}`, rows);
}

export function exportLedger(
  rows: LedgerRow[],
  account: { code: string; name: string },
  period: string | undefined,
  clientName: string | null | undefined,
): void {
  const out: Cell[][] = [
    [`Transactions - ${account.code} ${account.name}`, period ?? "", clientName ?? ""],
    [],
    ["Date", "Description", "Amount", "Debit", "Credit", "Booked by", "Approved by", "Status", "Entry", "Source document"],
    ...rows.map((r): Cell[] => [
      r.date,
      r.memo,
      r.amount,
      r.debit,
      r.credit,
      actorLabel(r.created_by),
      r.approved_by ?? "",
      titleCase(r.status),
      r.entry_id,
      r.document_id ?? "",
    ]),
    [],
    ["", "Net change", Math.round(rows.reduce((sum, r) => sum + r.amount, 0) * 100) / 100],
  ];
  downloadCsv(`${slug(clientName)}-${account.code}-${slug(account.name)}-${period ?? "ledger"}`, out);
}
