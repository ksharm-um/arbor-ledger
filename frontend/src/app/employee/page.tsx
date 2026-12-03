"use client";

import { useState } from "react";
import { CalendarCheck } from "lucide-react";
import { Button, Disclosure, ErrorState, LoadingBlock } from "@/components/ui";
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
export default function CommandCenterPage() {
  const { meta } = usePortal();
  const { data, error, loading, refresh, setData } = useApi(() => employeeApi.commandCenter(), {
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
        <Masthead title="Inbox" subtitle={`Decisions waiting for the firm · ${dateFull(meta.today)}`}
          actions={<Button variant="secondary" icon={<CalendarCheck />} disabled={!data} onClick={() => openClose(null)}>Start month-end close</Button>} />
        {loading && !data ? <LoadingBlock rows={4} /> : null}
        {error && !data ? <ErrorState error={error} onRetry={() => void refresh()} /> : null}
        {data ? (
          <>
            <WorkBoard decisions={data.decisions} blocked={data.blocked} active={data.active} portfolio={data.portfolio} />
            <div className="space-y-3">
              <Disclosure title="Firm briefing">
                <BriefingPanel briefing={data.briefing} onRefreshed={(briefing) => { setData({ ...data, briefing }); void refresh(); }} />
              </Disclosure>
              <Disclosure title="Portfolio and month-end closes">
                <CommandStats stats={data.stats} portfolio={data.portfolio} />
                <PortfolioTable rows={data.portfolio} onStartClose={(row) => openClose(row.client.id)} />
              </Disclosure>
              <Disclosure title="Recent activity"><HandoffFeed events={data.recent_activity} /></Disclosure>
            </div>
          </>
        ) : null}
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
