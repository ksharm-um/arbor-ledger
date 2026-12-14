"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, Card, ErrorState } from "@/components/ui";
import { BalanceSheetTable } from "@/components/domain";
import { RevealGroup } from "@/components/fx";
import { clientApi } from "@/lib/api";
import { periodLabel as formatPeriod } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { exportBalanceSheet } from "./export";
import { LedgerDrawer, type LedgerTarget } from "./ledger-drawer";
import { CardTitle, EquationStrip, Refreshing, TabLoading } from "./parts";

/** Finances > Balance sheet: own − owe = left in plain English, then the statement with drill-down and CSV export. */
export function BalanceSheetTab({
  period,
  asOf,
  periodLabel,
  clientName,
}: {
  period: string | undefined;
  asOf: string;
  periodLabel: string;
  clientName: string | null | undefined;
}) {
  // If the period list is unavailable, let the server default to today.
  const { data: bs, error, loading, refreshing, refresh } = useApi(() => clientApi.balanceSheet(period ? asOf : undefined), {
    deps: [period, asOf],
    topics: ["finance"],
    keepPrevious: false,
  });
  const [target, setTarget] = useState<LedgerTarget | null>(null);

  if (loading && !bs) return <TabLoading rows={10} />;
  if (error && !bs) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!bs) return null;

  // the drawer shows the month the statement on screen ends in
  const shownPeriod = bs.as_of ? bs.as_of.slice(0, 7) : period;

  return (
    <>
      <RevealGroup className="space-y-8">
        <EquationStrip
          label="What the business owns, owes and keeps"
          className="grid-cols-1 @2xl:grid-cols-3"
          terms={[
            {
              label: "What you own",
              amount: bs.total_assets,
              explain: "Assets: cash in the bank, money customers owe you, inventory and equipment.",
              flagNegative: true,
            },
            {
              operator: "minus",
              label: "What you owe",
              amount: bs.total_liabilities,
              explain: "Liabilities: unpaid bills, card balances, payroll and taxes due, and loans.",
              flagNegative: true,
            },
            {
              operator: "equals",
              label: "What is left",
              amount: bs.total_equity,
              explain: "Equity: your stake in the business - what would remain if you paid off everything you owe.",
              final: true,
              flagNegative: true,
            },
          ]}
        />

        <Card padded={false}>
          <CardTitle
            inset
            title={
              <>
                Balance sheet
                <Refreshing active={refreshing} />
              </>
            }
            subtitle="A snapshot of the business on the day shown. Click any line to see that month's transactions."
            action={
              <Button variant="secondary" size="sm" icon={<Download />} onClick={() => exportBalanceSheet(bs, clientName)}>
                Export CSV
              </Button>
            }
          />
          <BalanceSheetTable bs={bs} className="pt-3" onLineClick={(line) => setTarget({ code: line.code, name: line.name })} />
        </Card>
      </RevealGroup>

      <LedgerDrawer
        target={target}
        period={shownPeriod}
        periodLabel={shownPeriod && shownPeriod !== period ? formatPeriod(shownPeriod) : periodLabel}
        clientName={clientName}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
