"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { PageHeader, Select, Tabs } from "@/components/ui";
import { statusInfo } from "@/components/domain";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { BalanceSheetTab } from "@/components/client/finances/balance-sheet-tab";
import { CashFlowTab } from "@/components/client/finances/cash-flow-tab";
import { OverviewTab } from "@/components/client/finances/overview-tab";
import { TabLoading } from "@/components/client/finances/parts";
import { PayablesTab } from "@/components/client/finances/payables-tab";
import { PnlTab } from "@/components/client/finances/pnl-tab";
import { ReceivablesTab } from "@/components/client/finances/receivables-tab";
import { useHashTab } from "@/components/client/finances/use-hash-tab";
import { clientApi, getSession, notifySessionChange } from "@/lib/api";
import { dateLong, periodEnd, periodLabel as formatPeriod } from "@/lib/format";
import { useApi } from "@/lib/hooks";

type TabId = "overview" | "pnl" | "balance-sheet" | "cash-flow" | "ar" | "ap";

const TAB_IDS: readonly TabId[] = ["overview", "pnl", "balance-sheet", "cash-flow", "ar", "ap"];

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "pnl", label: "Profit & loss" },
  { id: "balance-sheet", label: "Balance sheet" },
  { id: "cash-flow", label: "Cash flow" },
  { id: "ar", label: "Owed to you" },
  { id: "ap", label: "Bills to pay" },
];

/** tabs whose content depends on the period picker */
const PERIOD_TABS = new Set<TabId>(["overview", "pnl", "balance-sheet", "cash-flow"]);

function grokPrompt(tab: TabId, label: string, inProgressDate?: string): string {
  switch (tab) {
    case "pnl":
      return `Why did my profit change in ${label}?`;
    case "balance-sheet":
      if (inProgressDate) return `Explain my balance sheet as of ${dateLong(inProgressDate)} in plain English.`;
      return `Explain my balance sheet at the end of ${label} in plain English.`;
    case "cash-flow":
      return `Where did my cash go in ${label}?`;
    case "ar":
      return "Who owes me money, and who should I follow up with first?";
    case "ap":
      return "Which bills should I pay first, and can I afford them?";
    default:
      return `How did ${label} go compared with the month before?`;
  }
}

export default function ClientFinancesPage() {
  const { client, user } = usePortal();
  const tabState = useHashTab<TabId>(TAB_IDS, "overview");
  if (!client || client.id !== user.client_id) return <TabLoading rows={8} />;
  // Keep the hash tab, but reset periods, reports and drill-downs before another client's first paint.
  return <ClientFinances key={client.id} tabState={tabState} />;
}

function ClientFinances({ tabState }: { tabState: ReturnType<typeof useHashTab<TabId>> }) {
  const { client, meta } = usePortal();
  const [tab, setTab, tabReady] = tabState;
  const [picked, setPicked] = useState<string | null>(null);

  // newest first; the first one is the default
  const periods = useApi(() => clientApi.periods(), { topics: ["finance", "workflows"] });
  const list = periods.data ?? [];
  const info = list.find((p) => p.period === picked) ?? list[0];
  // if the list cannot be loaded the reports still work: the API falls back to the current period
  const period = info?.period;
  const active = period ?? meta.period;
  const label = info?.label ?? formatPeriod(active);
  const end = periodEnd(active);
  const inProgressDate = active === meta.period && meta.today < end ? meta.today : undefined;
  const showPeriod = PERIOD_TABS.has(tab);
  const clientName = client?.name;

  return (
    <>
      <PageHeader
        eyebrow={meta.period_label}
        title="Finances"
        subtitle="Explore your statements and the transactions behind each total."
        actions={
          <>
            {showPeriod ? (
              // a row of its own on phones, so the longest period ("… - awaiting sign-off") is never cut off
              <label className="relative flex min-w-0 basis-full sm:basis-auto">
                <span className="sr-only">Period</span>
                <CalendarDays
                  className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {/* from sm the select is as wide as its longest option ("November 2026 - awaiting sign-off") */}
                <Select
                  className="w-full pl-8 sm:w-auto sm:min-w-56"
                  value={period ?? ""}
                  onChange={(event) => setPicked(event.target.value)}
                  disabled={list.length === 0}
                  aria-busy={periods.loading || undefined}
                >
                  {list.length === 0 ? (
                    <option value="">{periods.loading ? "Loading periods…" : formatPeriod(meta.period)}</option>
                  ) : (
                    list.map((p) => (
                      <option key={p.period} value={p.period}>
                        {p.label} - {statusInfo("close", p.status).label.toLowerCase()}
                      </option>
                    ))
                  )}
                </Select>
              </label>
            ) : null}
            <AskGrokButton prefill={grokPrompt(tab, label, inProgressDate)}>Ask Grok Bot</AskGrokButton>
          </>
        }
      />

      <div
        className="@container"
        onClickCapture={(event) => {
          // A click (including a drawer download) can beat another tab's storage event.
          const stored = getSession("client");
          if (!client || stored?.client?.id !== client.id || stored.user.client_id !== client.id || stored.client.name !== client.name) {
            event.preventDefault();
            event.stopPropagation();
            notifySessionChange();
          }
        }}
      >
        <Tabs label="Finance views" tabs={TABS} value={tab} onChange={(id) => setTab(id as TabId)} />

        <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label} className="pt-6 sm:pt-8">
          {!tabReady || (showPeriod && periods.loading) ? (
            <TabLoading rows={8} />
          ) : tab === "overview" ? (
            <OverviewTab period={period} periodLabel={label} periodStatus={info?.status} onOpenTab={setTab} />
          ) : tab === "pnl" ? (
            <PnlTab period={period} periodLabel={label} clientName={clientName} />
          ) : tab === "balance-sheet" ? (
            <BalanceSheetTab period={period} asOf={inProgressDate ?? end} periodLabel={label} clientName={clientName} />
          ) : tab === "cash-flow" ? (
            <CashFlowTab period={period} clientName={clientName} />
          ) : tab === "ar" ? (
            <ReceivablesTab clientName={clientName} />
          ) : (
            <PayablesTab clientName={clientName} />
          )}
        </div>
      </div>
    </>
  );
}
