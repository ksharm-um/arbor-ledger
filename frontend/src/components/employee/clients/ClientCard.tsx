"use client";

import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HealthChip, Money, StatusChip } from "@/components/domain";
import { dateTime, periodLabel, timeAgo, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortfolioRow } from "@/lib/types";
import { clientHref } from "../command/helpers";

/** The services a client has engaged the firm for, as one quiet line of text: "Bookkeeping, Bill pay, Receivables". */
export function EngagementBadges({ engagement, className }: { engagement: string[]; className?: string }) {
  const items = engagement ?? [];
  if (items.length === 0) return null;
  return (
    <p className={cn("text-xs leading-5 text-ink-2", className)}>
      {items.map((item, index) => (
        <Fragment key={item}>
          {index > 0 ? ", " : null}
          {/* services arrive as display labels ("Month-end close"); only raw keys ("bill_pay") need tidying */}
          <span className="whitespace-nowrap">{item.includes("_") ? titleCase(item) : item}</span>
        </Fragment>
      ))}
    </p>
  );
}

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="ui-label truncate">{label}</dt>
      <dd className="mt-1 truncate font-mono text-[0.8125rem] leading-5 tracking-tight text-ink">{children}</dd>
    </div>
  );
}

/** One client in the Clients directory (card view). The whole card opens Client 360. */
export function ClientCard({ row }: { row: PortfolioRow }) {
  const c = row.client;
  const flags = row.ar_overdue > 0 || row.ap_due_7d > 0 || row.waiting_on_client > 0;
  return (
    <Link
      href={clientHref(c.id)}
      className="ui-card ui-card-link group flex h-full flex-col p-4 focus-visible:outline-offset-2 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold leading-5 tracking-tight text-ink">{c.name}</h3>
          <p className="mt-0.5 truncate text-xs leading-5 text-ink-3">
            {c.industry} · {c.city}
          </p>
        </div>
        <HealthChip health={c.health} className="shrink-0 text-xs" />
      </div>

      <p className="mt-2 flex min-w-0 items-center gap-1.5 text-xs leading-5 text-ink-3">
        <span className="truncate">
          <span className="text-ink-2">{c.owner_name}</span>, owner
        </span>
        {c.status === "onboarding" ? <StatusChip kind="client" status={c.status} className="ml-auto shrink-0 text-xs" /> : null}
      </p>
      <EngagementBadges engagement={c.engagement} className="mt-1 text-ink-3" />

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3.5">
        <Metric label="Cash">
          <Money value={row.cash} compact />
        </Metric>
        <Metric label="Revenue MTD">
          <Money value={row.revenue_mtd} compact />
        </Metric>
        <Metric label="Decisions">
          {row.pending_decisions > 0 ? (
            <span className="text-warn-fg">{row.pending_decisions} pending</span>
          ) : (
            <span className="font-sans text-ink-3">None</span>
          )}
        </Metric>
      </dl>

      {flags ? (
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-xs leading-5 text-ink-3">
          {row.ar_overdue > 0 ? (
            <span>
              {/* overdue receivables are the client's to chase: the client's colour, as in both portals */}
              Overdue AR <Money value={row.ar_overdue} className="font-mono tracking-tight text-info-fg" />
            </span>
          ) : null}
          {row.ap_due_7d > 0 ? (
            <span>
              AP due in 7d <Money value={row.ap_due_7d} className="font-mono tracking-tight text-ink-2" />
            </span>
          ) : null}
          {row.waiting_on_client > 0 ? <span className="text-info-fg">{row.waiting_on_client} waiting on client</span> : null}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="flex min-w-0 items-center gap-2 text-xs leading-5 text-ink-3">
          <StatusChip kind="close" status={row.close_status} className="shrink-0 text-xs" />
          <span className="truncate">{periodLabel(row.close_period)} close</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-xs leading-5 text-ink-3">
          <span className="tabular-nums" title={dateTime(row.last_activity_at)}>
            {row.last_activity_at ? timeAgo(row.last_activity_at) : "No activity"}
          </span>
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
