import type { BalanceSheet, ReportLine } from "@/lib/types";

function priorCents(lines: ReportLine[]): number {
  return lines.reduce((sum, line) => sum + Math.round((line.prior ?? 0) * 100), 0);
}

export function balanceSheetCsvTotals(bs: BalanceSheet) {
  const liabilitiesAndEquity = Math.round((bs.total_liabilities + bs.total_equity) * 100) / 100;
  // As in BalanceSheetTable, a single prior value (even zero) enables all prior totals.
  const hasPrior = [bs.assets, bs.liabilities, bs.equity].some((lines) => lines.some((line) => line.prior != null));
  if (!hasPrior) return { liabilitiesAndEquity, prior: null };

  const liabilities = priorCents(bs.liabilities);
  const equity = priorCents(bs.equity);
  return {
    liabilitiesAndEquity,
    prior: {
      assets: priorCents(bs.assets) / 100,
      liabilities: liabilities / 100,
      equity: equity / 100,
      liabilitiesAndEquity: (liabilities + equity) / 100,
    },
  };
}
