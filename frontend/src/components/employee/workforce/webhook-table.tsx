"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Webhook } from "lucide-react";
import { DriverBadge, Marker } from "@/components/domain";
import { Panel } from "@/components/fx";
import {
  Button,
  EmptyState,
  ErrorState,
  LinkButton,
  LoadingBlock,
  Spinner,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@/components/ui";
import { cn, dateTime, readableText, timeAgo, titleCase, toDate } from "@/lib/format";
import type { Driver, WebhookDelivery } from "@/lib/types";
import { PanelBar, ScrollFade } from "./parts";
import { SegmentedFilter } from "./segmented-filter";
import { WorkflowLink } from "./task-table";

type DirectionFilter = "all" | "outbound" | "inbound" | "failed";

function isDriver(value: string | null): value is Driver {
  return value === "native" || value === "api" || value === "sim";
}

/** The HTTP status as a marker plus the code: a delivered call is settled (no colour), a failed one is blocked work. */
function StatusCode({ delivery }: { delivery: WebhookDelivery }) {
  const text = delivery.status_code === null ? (delivery.ok ? "OK" : "No response") : String(delivery.status_code);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs tabular-nums",
        delivery.ok ? "text-ink-2" : "font-medium text-danger-fg",
      )}
      title={delivery.ok ? "Delivered" : "Delivery failed"}
    >
      <Marker tone={delivery.ok ? "slate" : "rose"} />
      {text}
      <span className="sr-only">{delivery.ok ? " delivered" : " failed"}</span>
    </span>
  );
}

/** Webhook log: outbound routine triggers to Grok Bot and inbound tool / brief calls from it. */
export function WebhookTable({
  deliveries,
  loading,
  error,
  refreshing,
  onRetry,
}: {
  deliveries: WebhookDelivery[] | undefined;
  loading: boolean;
  error: Error | null;
  refreshing: boolean;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<DirectionFilter>("all");

  const sorted = useMemo(
    () => [...(deliveries ?? [])].sort((a, b) => (toDate(b.ts)?.getTime() ?? 0) - (toDate(a.ts)?.getTime() ?? 0)),
    [deliveries],
  );
  const counts: Record<DirectionFilter, number> = {
    all: sorted.length,
    outbound: sorted.filter((d) => d.direction === "outbound").length,
    inbound: sorted.filter((d) => d.direction === "inbound").length,
    failed: sorted.filter((d) => !d.ok).length,
  };
  const rows =
    filter === "all" ? sorted : filter === "failed" ? sorted.filter((d) => !d.ok) : sorted.filter((d) => d.direction === filter);

  return (
    <Panel padded={false}>
      <PanelBar
        meta={
          <>
            {refreshing ? <Spinner className="h-3.5 w-3.5" /> : null}
            <span>Outbound = Arbor Ledger calls a routine · Inbound = a bot calls the control plane</span>
          </>
        }
      >
        <SegmentedFilter
          label="Filter webhook deliveries"
          value={filter}
          onChange={(id) => setFilter(id as DirectionFilter)}
          options={[
            { id: "all", label: "All", count: deliveries ? counts.all : null },
            { id: "outbound", label: "Outbound", count: deliveries ? counts.outbound : null },
            { id: "inbound", label: "Inbound", count: deliveries ? counts.inbound : null },
            { id: "failed", label: "Failed", count: deliveries ? counts.failed : null },
          ]}
        />
      </PanelBar>

      {loading && !deliveries ? (
        <div className="px-5 py-4">
          <LoadingBlock rows={6} />
        </div>
      ) : error && !deliveries ? (
        <div className="p-4">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : rows.length === 0 ? (
        filter === "all" ? (
          <EmptyState
            icon={<Webhook />}
            title="No webhook deliveries yet"
            description="A delivery is logged when a client uploads an invoice or you start a month-end close, and each time a bot calls back."
            action={
              <LinkButton href="/employee/admin" variant="secondary" size="sm">
                Open integrations
              </LinkButton>
            }
          />
        ) : (
          <EmptyState
            icon={<Webhook />}
            title={filter === "failed" ? "No failed deliveries" : `No ${filter} deliveries`}
            description={filter === "failed" ? "Every logged delivery was accepted." : "Nothing in the log matches this filter."}
            action={
              <Button variant="secondary" size="sm" onClick={() => setFilter("all")}>
                Show all deliveries
              </Button>
            }
          />
        )
      ) : (
        <ScrollFade last>
          <Table wrapperClassName="max-h-[min(40rem,72dvh)] overflow-y-auto overscroll-contain">
            <THead>
              <Tr>
                <Th>Time</Th>
                <Th>Direction</Th>
                <Th>Event</Th>
                <Th>Target</Th>
                <Th>Status</Th>
                <Th numeric>Latency</Th>
                <Th>Driver</Th>
                <Th>Workflow</Th>
                <Th>Detail</Th>
              </Tr>
            </THead>
            <TBody>
              {rows.map((d) => (
                <Tr key={d.id}>
                  <Td className="whitespace-nowrap text-ink-3" title={dateTime(d.ts)}>
                    {timeAgo(d.ts)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-ink-2">
                      {d.direction === "outbound" ? (
                        <ArrowUpRight className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <ArrowDownLeft className="size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {d.direction === "outbound" ? "Outbound" : "Inbound"}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap font-mono text-xs text-ink">{d.event}</Td>
                  <Td className="max-w-[16rem]">
                    <span className="block truncate font-mono text-xs text-ink-3" title={d.target}>
                      {d.target || "—"}
                    </span>
                  </Td>
                  <Td>
                    <StatusCode delivery={d} />
                  </Td>
                  <Td numeric className="whitespace-nowrap text-ink-2">
                    {d.latency_ms === null ? "—" : `${Math.round(d.latency_ms).toLocaleString("en-US")} ms`}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {isDriver(d.driver) ? (
                      <DriverBadge driver={d.driver} />
                    ) : d.driver ? (
                      <span className="text-[0.8125rem] text-ink-2">{titleCase(d.driver)}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {d.workflow_id ? <WorkflowLink id={d.workflow_id} /> : <span className="text-ink-3">—</span>}
                  </Td>
                  <Td className="min-w-[14rem] max-w-[24rem] text-[0.8125rem] leading-5 text-ink-3">{readableText(d.detail) || "—"}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </ScrollFade>
      )}
    </Panel>
  );
}
