"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ActivityFeed } from "@/components/domain";
import { LiveDot, Panel } from "@/components/fx";
import { ErrorState, IconButton, LoadingBlock, Select, Spinner } from "@/components/ui";
import type { ActivityEvent, EventKind } from "@/lib/types";
import { PanelBar, ScrollArea } from "./parts";

const KIND_LABEL: Record<EventKind, string> = {
  handoff: "Handoffs",
  tool_call: "Tool calls",
  guardrail: "Guardrails",
  approval: "Approvals",
  decision: "Decisions",
  webhook: "Webhooks",
  message: "Messages",
  learning: "Learning",
  system: "System",
  upload: "Uploads",
  payment: "Payments",
  status: "Status",
};

/** Live timeline of bot-to-bot handoffs and the tool calls, guardrail verdicts and decisions around them. */
export function HandoffPanel({
  events,
  loading,
  error,
  refreshing,
  onRefresh,
}: {
  events: ActivityEvent[] | undefined;
  loading: boolean;
  error: Error | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [kind, setKind] = useState<string>("all");

  const kinds = useMemo(() => {
    const counts = new Map<EventKind, number>();
    for (const e of events ?? []) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [events]);

  // a filter whose kind is no longer in the feed falls back to everything
  const activeKind = kind !== "all" && kinds.some(([k]) => k === kind) ? kind : "all";
  const rows = activeKind === "all" ? (events ?? []) : (events ?? []).filter((e) => e.kind === activeKind);

  return (
    <Panel padded={false}>
      <PanelBar
        meta={
          <>
            {refreshing ? <Spinner className="h-3.5 w-3.5 text-ink-3" /> : null}
            <LiveDot label="Live" />
            <IconButton label="Refresh feed" size="sm" icon={<RefreshCw />} onClick={onRefresh} disabled={refreshing} className="-mr-1.5" />
          </>
        }
      >
        {kinds.length > 1 ? (
          // one select for the event kinds, as in Firm admin > Audit log (a row of a dozen buttons does not fit)
          <Select
            aria-label="Filter the feed by event type"
            value={activeKind}
            onChange={(event) => setKind(event.target.value)}
            className="h-8 w-auto min-w-[11rem] max-w-full sm:text-[0.8125rem]"
          >
            <option value="all">{`All events (${events?.length ?? 0})`}</option>
            {kinds.map(([k, count]) => (
              <option key={k} value={k}>
                {`${KIND_LABEL[k] ?? k} (${count})`}
              </option>
            ))}
          </Select>
        ) : (
          <span className="text-[0.8125rem] leading-5 text-ink-3">Updates as bots hand work to each other.</span>
        )}
      </PanelBar>
      {loading && !events ? (
        <div className="px-5 py-4">
          <LoadingBlock rows={8} />
        </div>
      ) : error && !events ? (
        <div className="p-4">
          <ErrorState error={error} onRetry={onRefresh} />
        </div>
      ) : (
        <ScrollArea label="Handoff feed" className="px-4 py-4 sm:px-5">
          <ActivityFeed
            events={rows}
            showClient
            linkWorkflows="employee"
            emptyText="No handoffs yet. Upload an invoice in the client portal or start a month-end close to see the bots pass work along."
          />
        </ScrollArea>
      )}
    </Panel>
  );
}
