"use client";

import Link from "next/link";
import { Stat } from "@/components/ui";
import { Figure } from "@/components/fx";
import { pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommandCenter, PortfolioRow } from "@/lib/types";
import { FigureStrip, STRIP_CELL, STRIP_LINK } from "./FigureStrip";
import { clientHref, clientWaits } from "./helpers";

function hours(n: number): string {
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}h`;
}

function clients(n: number): string {
  return `${n} client${n === 1 ? "" : "s"}`;
}

/**
 * Ink for a figure: a "needs you" number that is not zero takes the colour of whoever has to act (warn the
 * employee, danger blocked, info the client); a zero is quiet.
 */
function ink(value: number, active: string): string {
  return value > 0 ? active : "text-ink-3";
}

/**
 * Where "Waiting on clients" is worked. While every open request belongs to a workflow that waits on its client,
 * that is the Workflows queue. A request outside a workflow (a missing receipt, say) is only listed on its client's
 * page, so then the figure opens that client, or the client list when several clients have one.
 */
function waitingHref(requests: number, waitingWorkflows: number, waitingClients: PortfolioRow[]): string {
  if (requests <= waitingWorkflows) return "/employee/workflows#client";
  return waitingClients.length === 1 ? clientHref(waitingClients[0].client.id) : "/employee/clients";
}

/** The three performance figures as one quiet line, for a column too narrow for all seven cells. */
function QuietFigure({ href, value, label }: { href: string; value: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-7 items-center gap-1 rounded-[var(--r-ctl)] transition-colors hover:text-ink">
      <span className="font-mono tabular-nums tracking-tight text-ink-2">{value}</span>
      {label}
    </Link>
  );
}

/**
 * The status strip at the top of the Command Center: one ruled strip of figures, each linking to the page where that
 * number is worked. "Waiting on clients" counts the open client to-dos (payment authorizations, explanations,
 * documents), the same count as the portfolio's "Waiting on client" column. A narrow column shows the four
 * whose-move figures and puts the three performance figures in one quiet line under them; a medium column has four
 * cells per row, a wide one all seven in one row.
 */
export function CommandStats({ stats, portfolio }: { stats: CommandCenter["stats"]; portfolio: PortfolioRow[] }) {
  const waiting = stats.pending_decisions > 0;
  const blocked = stats.blocked > 0;
  const requests = clientWaits(portfolio);
  const requestClients = portfolio.filter((row) => row.waiting_on_client > 0);
  const activeClients = portfolio.filter((row) => row.open_workflows > 0).length;
  const performance = "@max-2xl:hidden";

  return (
    <>
      <FigureStrip columns="grid-cols-2 @2xl:grid-cols-4 @5xl:grid-cols-7">
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK, "@2xl:col-span-2 @5xl:col-span-1")}
          label="Decisions waiting"
          value={<Figure value={stats.pending_decisions} format="int" className={ink(stats.pending_decisions, "text-warn-fg")} />}
          sub={waiting ? "Needs your decision" : "Nothing needs you"}
          href="/employee/workflows#needs"
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK)}
          label="Blocked"
          value={<Figure value={stats.blocked} format="int" className={ink(stats.blocked, "text-danger-fg")} />}
          sub={blocked ? "Stopped by class D" : "No guardrail blocks"}
          href="/employee/workflows#needs"
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK)}
          label="Waiting on clients"
          value={<Figure value={requests} format="int" className={ink(requests, "text-info-fg")} />}
          sub={requests > 0 ? `To-dos for ${clients(requestClients.length)}` : "No open client to-dos"}
          href={waitingHref(requests, stats.waiting_on_clients, requestClients)}
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK)}
          label="Active workflows"
          value={<Figure value={stats.active_workflows} format="int" className={ink(stats.active_workflows, "text-ink")} />}
          sub={
            stats.active_workflows === 0 || activeClients === 0
              ? "Nothing in progress"
              : activeClients === 1
                ? "For 1 client"
                : `Across ${clients(activeClients)}`
          }
          href="/employee/workflows#all"
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK, performance)}
          // short enough for one line beside the link arrow, so the seven figures stay level
          label="Auto-completed"
          value={<Figure value={stats.auto_completed_today} format="int" className={ink(stats.auto_completed_today, "text-ink")} />}
          sub="Today, class A work"
          href="/employee/workforce"
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK, performance)}
          label="Hours saved (30d)"
          value={<Figure value={stats.hours_saved_30d} format={hours} className={ink(stats.hours_saved_30d, "text-ink")} />}
          sub="Versus manual work"
          href="/employee/knowledge"
        />
        <Stat
          bare
          className={cn(STRIP_CELL, STRIP_LINK, performance)}
          label="Automation rate"
          value={<Figure value={stats.auto_rate} format={(n) => pct(n, 0)} className={ink(stats.auto_rate, "text-ink")} />}
          sub="With no human touch"
          href="/employee/knowledge"
        />
      </FigureStrip>
      {/* no separators: the line can wrap at any figure without leaving a dangling dot */}
      <p className="mt-1.5 flex flex-wrap items-center gap-x-5 text-xs leading-5 text-ink-3 @2xl:hidden">
        <QuietFigure href="/employee/workforce" value={String(stats.auto_completed_today)} label="auto-completed today" />
        <QuietFigure href="/employee/knowledge" value={hours(stats.hours_saved_30d)} label="saved (30d)" />
        <QuietFigure href="/employee/knowledge" value={pct(stats.auto_rate, 0)} label="automated" />
      </p>
    </>
  );
}
