"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2 } from "lucide-react";
import { Button, Card, LinkButton, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { HealthChip, StatusChip } from "@/components/domain";
import { EmptyLine, Section } from "@/components/fx";
import { dateTime, money, pct, periodLabel, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortfolioRow } from "@/lib/types";
import { clientHref } from "./helpers";

/** Dense cells: tighter than the kit's default, with the usual 20px at both ends of the row. */
const CELL = "px-2 first:pl-5 last:pr-5";
/** Column heads sit on the bottom line, so a head that wraps onto two lines keeps the row of labels aligned. */
const HEAD = cn(CELL, "align-bottom");
/**
 * A head over a narrow column may wrap onto two lines ("Waiting on / client"), so all twelve columns fit a desktop
 * column. A minimum width on a three-word head keeps it to two lines.
 */
const WRAP = "whitespace-normal";

/** A count in a numeric cell: zero is quiet; otherwise it takes the colour of whoever has to act. */
function Count({ value, tone }: { value: number; tone?: "warn" | "info" }) {
  if (!value) return <span className="text-ink-3">0</span>;
  return <span className={cn("font-medium", tone === "warn" ? "text-warn-fg" : tone === "info" ? "text-info-fg" : "text-ink")}>{value}</span>;
}

/** Whole dollars: a portfolio overview reads better without cents (the exact amount is in the tooltip). */
function dollars(n: number): string {
  return money(n, { cents: false });
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "Start close" for a client whose period is open: it opens the start-close dialog with this client picked. */
function StartCloseButton({ row, onStartClose }: { row: PortfolioRow; onStartClose: (row: PortfolioRow) => void }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      title={`Start the ${periodLabel(row.close_period)} close for ${row.client.name}`}
      onClick={() => onStartClose(row)}
    >
      Start close
    </Button>
  );
}

/**
 * The portfolio on a narrow column: two lines per client (name and cash; health, close and whose move), the whole
 * row opening Client 360, and "Start close" while the period is open.
 */
function PortfolioList({ rows, onStartClose }: { rows: PortfolioRow[]; onStartClose: (row: PortfolioRow) => void }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => {
        const c = row.client;
        return (
          <li key={c.id} className="relative px-4 py-3 transition-colors hover:bg-hover">
            <div className="flex items-baseline justify-between gap-3">
              {/* the link covers the row, so the whole row opens the client */}
              <Link
                href={clientHref(c.id)}
                className="-my-1 min-w-0 truncate py-1 text-sm font-medium leading-5 text-ink after:absolute after:inset-0 after:content-['']"
              >
                {c.name}
              </Link>
              <span className="shrink-0 text-xs leading-5 text-ink-3" title={money(row.cash)}>
                Cash <span className="font-mono text-[0.8125rem] tabular-nums tracking-tight text-ink">{dollars(row.cash)}</span>
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-ink-3">
              <HealthChip health={c.health} className="text-xs" />
              <span className="inline-flex items-center gap-1.5">
                <StatusChip kind="close" status={row.close_status} className="text-xs" />
                <span className="whitespace-nowrap">{periodLabel(row.close_period)}</span>
              </span>
              {row.pending_decisions > 0 ? <span className="text-warn-fg">{plural(row.pending_decisions, "decision")}</span> : null}
              {row.waiting_on_client > 0 ? <span className="text-info-fg">{row.waiting_on_client} waiting on client</span> : null}
              {row.close_status === "open" ? (
                <span className="relative z-[1] -my-1 ml-auto -mr-2.5">
                  <StartCloseButton row={row} onStartClose={onStartClose} />
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Portfolio rows shared by the Command Center and the Clients page (table view). A row opens Client 360; "Start
 * close" opens the start-close dialog with that client picked. Below a medium column the table becomes a two-line
 * list, so nothing hides behind a sideways scroll on a phone.
 */
export function PortfolioRows({ rows, onStartClose }: { rows: PortfolioRow[]; onStartClose: (row: PortfolioRow) => void }) {
  const router = useRouter();

  return (
    <div className="@container">
      <div className="@md:hidden">
        <PortfolioList rows={rows} onStartClose={onStartClose} />
      </div>
      <div className="@max-md:hidden">
        <Table>
          <THead>
            <Tr>
              <Th className={HEAD}>Client</Th>
              <Th className={HEAD}>Health</Th>
              <Th numeric className={HEAD}>
                Cash
              </Th>
              <Th numeric className={cn(HEAD, WRAP)} title="Revenue, month to date">
                Revenue MTD
              </Th>
              <Th numeric className={cn(HEAD, WRAP, "min-w-[5.5rem]")} title="Net income, month to date">
                Net income MTD
              </Th>
              <Th numeric className={HEAD} title="Gross margin, month to date">
                Margin
              </Th>
              <Th numeric className={cn(HEAD, WRAP)}>
                Open workflows
              </Th>
              <Th numeric className={HEAD} title="Decisions waiting on the firm">
                Decisions
              </Th>
              <Th
                numeric
                className={cn(HEAD, WRAP, "min-w-[5.5rem]")}
                title="Open requests to the client: payment authorizations, explanations and documents"
              >
                Waiting on client
              </Th>
              <Th className={HEAD}>Close</Th>
              <Th className={cn(HEAD, WRAP)}>Last activity</Th>
              <Th className={HEAD}>
                <span className="sr-only">Actions</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((row) => {
              const c = row.client;
              return (
                <Tr key={c.id} onClick={() => router.push(clientHref(c.id))}>
                  <Td className={CELL}>
                    <Link href={clientHref(c.id)} className="whitespace-nowrap font-medium text-ink underline-offset-2 hover:underline">
                      {c.name}
                    </Link>
                    <p className="whitespace-nowrap text-xs leading-[1.125rem] text-ink-3" title={`${c.industry} · ${c.city}`}>
                      {c.industry}
                    </p>
                  </Td>
                  <Td className={CELL}>
                    <HealthChip health={c.health} />
                  </Td>
                  <Td numeric className={cn(CELL, "text-ink")} title={money(row.cash)}>
                    {dollars(row.cash)}
                  </Td>
                  <Td numeric className={CELL} title={money(row.revenue_mtd)}>
                    {dollars(row.revenue_mtd)}
                  </Td>
                  <Td numeric className={cn(CELL, row.net_income_mtd < 0 && "text-danger-fg")} title={money(row.net_income_mtd)}>
                    {dollars(row.net_income_mtd)}
                  </Td>
                  <Td numeric className={CELL}>
                    {pct(row.gross_margin)}
                  </Td>
                  <Td numeric className={CELL}>
                    <Count value={row.open_workflows} />
                  </Td>
                  <Td numeric className={CELL}>
                    <Count value={row.pending_decisions} tone="warn" />
                  </Td>
                  <Td numeric className={CELL}>
                    <Count value={row.waiting_on_client} tone="info" />
                  </Td>
                  <Td className={CELL}>
                    <StatusChip kind="close" status={row.close_status} />
                    <p className="whitespace-nowrap text-xs leading-[1.125rem] text-ink-3">{periodLabel(row.close_period)}</p>
                  </Td>
                  <Td className={cn(CELL, "text-xs tabular-nums text-ink-3")} title={dateTime(row.last_activity_at)}>
                    {row.last_activity_at ? (
                      <span className="whitespace-nowrap">{timeAgo(row.last_activity_at)}</span>
                    ) : (
                      // may wrap onto two lines, like the other two-line cells, so the column stays narrow
                      "No activity yet"
                    )}
                  </Td>
                  <Td className={cn(CELL, "text-right")}>
                    {row.close_status === "open" ? (
                      <StartCloseButton row={row} onStartClose={onStartClose} />
                    ) : (
                      <LinkButton size="sm" variant="ghost" href={clientHref(c.id)} iconRight={<ArrowRight />}>
                        Open
                      </LinkButton>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </div>
    </div>
  );
}

/** The client portfolio that closes the Command Center: one dense row per client. */
export function PortfolioTable({ rows, onStartClose }: { rows: PortfolioRow[]; onStartClose: (row: PortfolioRow) => void }) {
  return (
    <Section
      title="Client portfolio"
      count={rows.length}
      description="Month-to-date numbers from each ledger, with the work in motion for every client."
      action={
        <LinkButton size="sm" variant="ghost" href="/employee/clients" iconRight={<ArrowRight />} className="-mr-2.5">
          All clients
        </LinkButton>
      }
      contentClassName={rows.length === 0 ? "pt-1.5" : undefined}
    >
      {rows.length === 0 ? (
        <EmptyLine icon={<Building2 />}>No clients yet. Clients assigned to you appear here.</EmptyLine>
      ) : (
        <Card padded={false} className="overflow-hidden">
          <PortfolioRows rows={rows} onStartClose={onStartClose} />
        </Card>
      )}
    </Section>
  );
}
