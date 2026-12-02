"use client";

import { useState } from "react";
import { CalendarCheck } from "lucide-react";
import { Button, ErrorState, Skeleton, Spinner } from "@/components/ui";
import { Masthead, RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { WorkBoard } from "@/components/employee/command/Board";
import { BriefingPanel } from "@/components/employee/command/BriefingPanel";
import { CommandStats } from "@/components/employee/command/CommandStats";
import { HandoffFeed } from "@/components/employee/command/HandoffFeed";
import { PortfolioTable } from "@/components/employee/command/PortfolioTable";
import { StartCloseModal } from "@/components/employee/command/StartCloseModal";
import { employeeApi } from "@/lib/api";
import { dateFull } from "@/lib/format";
import { useApi } from "@/lib/hooks";

/**
 * The main column and the feed column, shared by the page and its skeleton so nothing jumps when data arrives. The
 * feed widens only where the main column still has room for the board's three lanes side by side.
 */
const SPLIT =
  "grid gap-6 @5xl:grid-cols-[minmax(0,1fr)_20rem] @6xl:grid-cols-[minmax(0,1fr)_22rem] @7xl:grid-cols-[minmax(0,1fr)_26rem]";

function CommandSkeleton() {
  return (
    <div className={SPLIT} role="status" aria-busy="true">
      <span className="sr-only">Loading the Command Center…</span>
      <div className="min-w-0 space-y-8">
        <div className="grid gap-4 @3xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-[var(--r-card)]" />
          ))}
        </div>
        <Skeleton className="h-44 w-full rounded-[var(--r-card)]" />
      </div>
      <Skeleton className="h-[24rem] rounded-[var(--r-card)]" />
    </div>
  );
}

export default function CommandCenterPage() {
  const { meta, user } = usePortal();
  const { data, error, loading, refreshing, refresh, setData } = useApi(() => employeeApi.commandCenter(), {
    topics: ["workflows", "approvals", "bots", "activity", "finance", "knowledge"],
  });
  // one start-close dialog for the header button and every portfolio row; a row opens it with its client picked
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeClient, setCloseClient] = useState<string | null>(null);
  const openClose = (clientId: string | null) => {
    setCloseClient(clientId);
    setCloseOpen(true);
  };

  return (
    <div className="@container">
      <RevealGroup className="space-y-8">
        <Masthead
          key="head"
          eyebrow={meta.period_label}
          title="Command Center"
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{dateFull(meta.today)}</span>
              <span aria-hidden="true" className="hidden text-ink-4 @md:inline">
                ·
              </span>
              <span>
                Signed in as <span className="font-medium text-ink-2">{user.name}</span>
                {user.title ? `, ${user.title}` : ""}
              </span>
              {refreshing ? <Spinner className="h-3.5 w-3.5 text-ink-4" label="Refreshing" /> : null}
            </span>
          }
          actions={
            <Button icon={<CalendarCheck />} disabled={!data} onClick={() => openClose(null)}>
              Start month-end close
            </Button>
          }
        >
          {data ? (
            <CommandStats stats={data.stats} portfolio={data.portfolio} />
          ) : loading ? (
            <Skeleton className="h-[6.75rem] w-full rounded-[var(--r-card)]" />
          ) : null}
        </Masthead>

        {loading && !data ? <CommandSkeleton key="loading" /> : null}
        {error && !data ? <ErrorState key="error" error={error} onRetry={() => void refresh()} /> : null}

        {data ? (
          <div key="work" className={SPLIT}>
            {/* the board leads: what needs a person sits right under the figures, the briefing follows it */}
            <div className="min-w-0 space-y-8">
              <WorkBoard decisions={data.decisions} blocked={data.blocked} active={data.active} portfolio={data.portfolio} />
              <BriefingPanel
                briefing={data.briefing}
                onRefreshed={(briefing) => {
                  setData({ ...data, briefing });
                  void refresh();
                }}
              />
            </div>
            {/* wide: the feed fills the height of the main column (at least 30rem) and scrolls inside it */}
            <div className="relative min-w-0 @5xl:min-h-[30rem]">
              <HandoffFeed events={data.recent_activity} className="max-h-[32rem] @5xl:absolute @5xl:inset-0 @5xl:max-h-none" />
            </div>
          </div>
        ) : null}

        {data ? <PortfolioTable key="portfolio" rows={data.portfolio} onStartClose={(row) => openClose(row.client.id)} /> : null}
      </RevealGroup>

      <StartCloseModal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        portfolio={data?.portfolio ?? []}
        defaultClientId={closeClient}
      />
    </div>
  );
}
