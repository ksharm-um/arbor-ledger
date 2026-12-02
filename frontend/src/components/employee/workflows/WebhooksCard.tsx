"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Marker } from "@/components/domain";
import { EmptyLine, Section } from "@/components/fx";
import { cn, dateTime, readableText, timeAgo } from "@/lib/format";
import type { WebhookDelivery } from "@/lib/types";
import { newestFirst } from "./helpers";

/** Webhook deliveries for one workflow: the outbound triggers to Grok Bot and the inbound tool calls back. */
export function WebhooksCard({ webhooks }: { webhooks: WebhookDelivery[] }) {
  const rows = newestFirst(webhooks, (row) => row.ts);
  const failed = rows.filter((row) => !row.ok).length;
  return (
    <Section
      title="Webhooks"
      count={rows.length}
      description={
        rows.length === 0
          ? "Deliveries to and from the Grok Bot routine."
          : failed > 0
            ? `${failed} failed, the rest delivered`
            : "All delivered"
      }
      contentClassName={rows.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {rows.length === 0 ? (
        <EmptyLine>
          <span className="font-medium text-ink-2">No webhook deliveries.</span> Nothing was sent to or received from a Grok Bot routine for this workflow.
        </EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((row) => {
            const Direction = row.direction === "outbound" ? ArrowUpRight : ArrowDownLeft;
            return (
              <li key={row.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="flex min-w-0 items-baseline gap-2 text-xs leading-5">
                    <Direction className="size-3.5 shrink-0 translate-y-0.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                    <span className="shrink-0 text-ink-3">{row.direction === "outbound" ? "Outbound" : "Inbound"}</span>
                    <span className="min-w-0 break-all font-mono font-medium text-ink">{row.event}</span>
                  </p>
                  <span className="shrink-0 font-mono text-[0.6875rem] leading-5 tabular-nums text-ink-3" title={dateTime(row.ts)}>
                    {timeAgo(row.ts)}
                  </span>
                </div>
                <p className="mt-0.5 break-all pl-[1.375rem] text-xs leading-[1.125rem] text-ink-3" title={row.target}>
                  {row.target}
                </p>
                {row.detail ? <p className="pl-[1.375rem] text-xs leading-[1.125rem] text-ink-3">{readableText(row.detail)}</p> : null}
                <p className="mt-1.5 flex items-center gap-3 pl-[1.375rem] font-mono text-[0.6875rem] leading-4 tabular-nums">
                  <span className={cn("inline-flex items-center gap-1.5", row.ok ? "text-ink-2" : "text-danger-fg")} title={row.ok ? "Delivered" : "Delivery failed"}>
                    <Marker tone={row.ok ? "emerald" : "rose"} />
                    {row.status_code ?? (row.ok ? "OK" : "No response")}
                    <span className="sr-only">{row.ok ? " delivered" : " failed"}</span>
                  </span>
                  <span className="text-ink-3">{row.latency_ms !== null ? `${Math.round(row.latency_ms).toLocaleString("en-US")} ms` : "—"}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
