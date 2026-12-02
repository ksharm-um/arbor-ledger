"use client";

import { Card, CardHeader } from "@/components/ui";
import { BarChart, Sparkline } from "@/components/domain";
import { money, moneyCompact } from "@/lib/format";
import type { FinancialOverview } from "@/lib/types";

/** Revenue is the primary series, costs the quiet comparison (hatched), profit the signal. */
const REVENUE = "var(--chart-1)";
const COSTS = "var(--chart-2)";
const PROFIT = "var(--chart-3)";

/** "Last 6 months", or the real count when the books hold fewer or more months. */
export function monthlyTitle(overview: FinancialOverview): string {
  const months = overview.monthly ?? [];
  return months.length > 0 && months.length !== 6 ? `Last ${months.length} months` : "Last 6 months";
}

/** Revenue, total costs (cost of goods + expenses) and profit per month, as grouped bars. */
export function MonthlyChart({ overview, height = 240 }: { overview: FinancialOverview; height?: number }) {
  const months = overview.monthly ?? [];
  return (
    <BarChart
      height={height}
      format={moneyCompact}
      ariaLabel="Revenue, costs and profit by month"
      data={months.map((m) => ({
        label: m.label,
        values: [
          { key: "revenue", label: "Revenue", value: m.revenue, color: REVENUE },
          { key: "costs", label: "Costs", value: m.cogs + m.expenses, color: COSTS, pattern: "hatch" },
          { key: "profit", label: "Profit", value: m.net_income, color: PROFIT },
        ],
      }))}
    />
  );
}

/** Month-end cash as a small line with its latest value; shown only when there are two months to draw. */
export function CashAtMonthEnd({ overview }: { overview: FinancialOverview }) {
  const cash = (overview.monthly ?? []).map((m) => m.cash_end);
  if (cash.length <= 1) return null;
  return (
    <div className="flex items-center gap-3" title="Cash in the bank at the end of each month">
      <div className="text-right">
        <p className="ui-label">Cash at month end</p>
        <p className="text-sm font-medium tabular-nums text-ink">{money(cash[cash.length - 1], { cents: false })}</p>
      </div>
      <Sparkline values={cash} width={88} height={30} className="text-chart-1" ariaLabel="Cash at the end of each month" />
    </div>
  );
}

/** "Last 6 months" as a card: the chart under its title, with month-end cash on the right (Finances > Overview). */
export function MonthlyChartCard({
  overview,
  height = 240,
  showCash = true,
}: {
  overview: FinancialOverview;
  height?: number;
  /** month-end cash beside the title. Default true. */
  showCash?: boolean;
}) {
  const hasCash = (overview.monthly ?? []).length > 1;
  return (
    <Card>
      <CardHeader
        title={monthlyTitle(overview)}
        subtitle="Revenue, costs and profit for each month"
        action={showCash && hasCash ? <CashAtMonthEnd overview={overview} /> : null}
      />
      <MonthlyChart overview={overview} height={height} />
    </Card>
  );
}
