"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, Card, ErrorState } from "@/components/ui";
import { PnLTable } from "@/components/domain";
import { RevealGroup } from "@/components/fx";
import { clientApi } from "@/lib/api";
import { pct } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { PnL } from "@/lib/types";
import { exportPnl } from "./export";
import { LedgerDrawer, type LedgerTarget } from "./ledger-drawer";
import { CardTitle, EquationStrip, Refreshing, TabLoading, type EquationTerm } from "./parts";

/** Revenue − cost of goods = gross profit − expenses = net income, each with a one-line explanation. */
function steps(pnl: PnL): EquationTerm[] {
  return [
    {
      label: "Revenue",
      amount: pnl.total_revenue,
      explain: "Everything you sold in the month, before any costs come out.",
    },
    {
      operator: "minus",
      label: "Cost of goods",
      amount: pnl.total_cogs,
      explain: "What it cost to make or buy the things you sold: ingredients, materials, packaging.",
    },
    {
      operator: "equals",
      label: "Gross profit",
      amount: pnl.gross_profit,
      note: `${pct(pnl.gross_margin)} margin`,
      explain: "What is left from sales after product costs. The margin is the share of each sales dollar you keep.",
      flagNegative: true,
    },
    {
      operator: "minus",
      label: "Expenses",
      amount: pnl.total_expenses,
      explain: "The cost of running the business whatever you sell: payroll, rent, utilities, software.",
    },
    {
      operator: "equals",
      label: "Net income",
      amount: pnl.net_income,
      explain: "Your profit: what is left after every cost. A negative number means a loss for the month.",
      final: true,
      flagNegative: true,
      className: "@lg:col-span-2 @4xl:col-span-1",
    },
  ];
}

/** Finances > Profit & loss: the statement, a plain-English walk-through, drill-down to transactions, CSV export. */
export function PnlTab({
  period,
  periodLabel,
  clientName,
}: {
  period: string | undefined;
  periodLabel: string;
  clientName: string | null | undefined;
}) {
  const { data: pnl, error, loading, refreshing, refresh } = useApi(() => clientApi.pnl(period), {
    deps: [period],
    topics: ["finance"],
    keepPrevious: false,
  });
  const [target, setTarget] = useState<LedgerTarget | null>(null);

  if (loading && !pnl) return <TabLoading rows={10} />;
  if (error && !pnl) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!pnl) return null;

  return (
    <>
      <RevealGroup className="space-y-8">
        <EquationStrip label="How your profit is worked out" className="grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-5" terms={steps(pnl)} />

        <Card padded={false}>
          <CardTitle
            inset
            title={
              <>
                Profit &amp; loss
                <Refreshing active={refreshing} />
              </>
            }
            subtitle={
              <>
                <span className="font-medium text-ink-2">{pnl.label}</span>
                {" · "}
                {pnl.prior
                  ? "Compared with the month before. Click any line to see the transactions behind it."
                  : "Click any line to see the transactions behind it."}
              </>
            }
            action={
              <Button variant="secondary" size="sm" icon={<Download />} onClick={() => exportPnl(pnl, clientName)}>
                Export CSV
              </Button>
            }
          />
          <PnLTable pnl={pnl} onLineClick={(line) => setTarget({ code: line.code, name: line.name })} />
        </Card>
      </RevealGroup>

      <LedgerDrawer
        target={target}
        period={pnl.period || period}
        periodLabel={pnl.label || periodLabel}
        clientName={clientName}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
