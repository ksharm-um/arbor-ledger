"use client";

import type { ReactNode } from "react";
import { ArrowRight, CreditCard, Download, Landmark, Plug, Receipt, Store, Users } from "lucide-react";
import { Button, Card, CardHeader, LinkButton, type StatDelta } from "@/components/ui";
import { EmptyLine, Figure, Section, WhoseMove } from "@/components/fx";
import { BarChart, BotChip, GuardrailBadge, Marker, StatusChip, statusInfo } from "@/components/domain";
import { usePortal } from "@/components/providers/portal";
import { icsUrl } from "@/lib/api";
import {
  changePct,
  dateFull,
  dateLong,
  dateTime,
  money,
  moneyCompact,
  pct,
  periodLabel,
  readableText,
  timeAgo,
  timeOnly,
  titleCase,
  toDate,
} from "@/lib/format";
import type { Approval, Client360, Connection } from "@/lib/types";
import { approvalHref, workflowHref } from "../../command/helpers";
import { policyParts, splitPolicies, splitReasons } from "../../workflows/helpers";
import { GridStat, StatGrid, TextLink } from "../parts";

const CONNECTION_ICON: Record<Connection["kind"], ReactNode> = {
  bank: <Landmark />,
  card: <CreditCard />,
  payroll: <Users />,
  pos: <Store />,
  billing: <Receipt />,
};

/** What each kind of connection is, in the words the client's Connect page uses. */
const CONNECTION_KIND: Record<Connection["kind"], string> = {
  bank: "Bank account",
  card: "Credit card",
  payroll: "Payroll",
  pos: "Point of sale",
  billing: "Invoicing",
};

function pctDelta(current: number, prior: number | null | undefined, invert = false): StatDelta | null {
  const text = changePct(current, prior);
  if (!text || prior === null || prior === undefined) return null;
  const diff = current - prior;
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  return { value: text, direction, good: direction === "flat" ? undefined : (direction === "up") !== invert };
}

/** The first amount or percentage in a plain-English line, set in ink so the eye lands on it. */
const FIGURE = /-?\$[\d,]+(?:\.\d+)?|\d+(?:\.\d+)?%/;
function emphasizeFigure(line: string): ReactNode {
  const match = FIGURE.exec(line);
  if (!match) return line;
  return (
    <>
      {line.slice(0, match.index)}
      <span className="font-medium text-ink">{match[0]}</span>
      {line.slice(match.index + match[0].length)}
    </>
  );
}

/** A word that stands where a figure would: set smaller, in a box exactly as tall as a figure, so the rows stay aligned. */
function WordValue({ children }: { children: ReactNode }) {
  return <span className="flex h-7 items-center gap-2 text-xl leading-none tracking-[-0.02em]">{children}</span>;
}

function Sep() {
  return (
    <span aria-hidden="true" className="text-ink-4">
      ·
    </span>
  );
}

/**
 * The policies that fired as mono ids, "POL-B1 · POL-B2 · POL-A1", each named in its tooltip (and for a screen
 * reader). A single policy has room for its name: "POL-D1 Unverified bank-detail change". A policy without an id is
 * shown by its name. The decision package lists them all in full.
 */
function PolicyIds({ policy }: { policy: string }) {
  const policies = splitPolicies(policy).map(policyParts);
  if (policies.length === 0) return null;
  const single = policies.length === 1;
  return (
    <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-5 text-ink-3">
      <span>{single ? "Policy" : "Policies"}</span>
      {policies.map(({ code, name }, index) => (
        <span key={`${code ?? name}-${index}`} className="inline-flex min-w-0 items-center gap-x-1.5">
          {index > 0 ? <Sep /> : null}
          {code ? (
            <span className="font-mono tabular-nums" title={single ? undefined : name}>
              {code}
              {single ? null : <span className="sr-only"> {name}</span>}
            </span>
          ) : null}
          {single || !code ? <span className="min-w-0">{name}</span> : null}
        </span>
      ))}
    </p>
  );
}

/** One decision package still waiting on a person, linking to its workflow. */
function ApprovalRow({
  approval: a,
  waitingOnClient = false,
  primary = false,
}: {
  approval: Approval;
  /** the client (not the employee) has to act: the row is a pointer to the workflow */
  waitingOnClient?: boolean;
  /** the first decision on the employee carries the region's one primary button */
  primary?: boolean;
}) {
  // the API joins the bot's reasons as "First.; Second." — the row gives the first and counts the rest
  const reasons = splitReasons(a.summary).map(readableText);
  const more = reasons.length - 1;
  return (
    <li className="flex flex-col gap-3 py-4 @2xl:flex-row @2xl:items-start @2xl:gap-8">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <GuardrailBadge klass={a.guardrail_class} />
          <Sep />
          <span className="text-[0.8125rem] leading-5 text-ink-3">{titleCase(a.kind)}</span>
        </div>
        <p className="mt-1.5 text-sm font-medium leading-5 text-ink">{readableText(a.title)}</p>
        {reasons.length > 0 ? (
          <p className="mt-1 line-clamp-2 max-w-3xl text-[0.8125rem] leading-5 text-ink-3">
            {reasons[0]}
            {more > 0 ? (
              <span className="whitespace-nowrap text-ink-2">
                {" "}
                +{more} more {more === 1 ? "reason" : "reasons"}
              </span>
            ) : null}
          </p>
        ) : null}
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
          <WhoseMove who={waitingOnClient ? "client" : "employee"} label={waitingOnClient ? "Waiting on client" : "Needs you"} className="text-xs" />
          <Sep />
          <span className="inline-flex items-center gap-1.5">
            from <BotChip bot={a.requested_by} />
          </span>
          <Sep />
          <span className="tabular-nums" title={dateTime(a.requested_at)}>
            {timeAgo(a.requested_at)}
          </span>
        </div>
        {a.policy ? <PolicyIds policy={a.policy} /> : null}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-4 @2xl:flex-col @2xl:items-end @2xl:gap-2.5">
        {a.amount !== null && a.amount !== undefined ? (
          <span className="font-mono text-sm tabular-nums text-ink">{money(a.amount)}</span>
        ) : (
          <span className="hidden @2xl:block" aria-hidden="true" />
        )}
        <LinkButton
          size="sm"
          variant={!waitingOnClient && primary ? "primary" : "secondary"}
          href={approvalHref(a)}
          iconRight={<ArrowRight />}
        >
          {waitingOnClient ? "View workflow" : "Open decision"}
        </LinkButton>
      </div>
    </li>
  );
}

export function OverviewTab({ data, onOpenTab }: { data: Client360; onOpenTab: (tab: string) => void }) {
  const { meta } = usePortal();
  const o = data.overview;
  const marginPts = (o.gross_margin - o.gross_margin_prior) * 100;
  const cashDir = o.cash_change_30d > 0 ? "up" : o.cash_change_30d < 0 ? "down" : "flat";
  const close = statusInfo("close", o.close_status);
  const noRunway = o.runway_months === null || o.runway_months === undefined;

  const pending = data.approvals.filter((a) => a.status === "pending");
  const forEmployee = pending.filter((a) => a.audience === "employee");
  const forClient = pending.filter((a) => a.audience === "client");

  const today = toDate(meta.today)?.getTime() ?? 0;
  const upcoming = data.meetings
    .filter((m) => m.status === "booked" && (toDate(m.end)?.getTime() ?? 0) >= today)
    .sort((a, b) => (toDate(a.start)?.getTime() ?? 0) - (toDate(b.start)?.getTime() ?? 0));
  const closePeriods = [...data.close_periods].sort((a, b) => b.period.localeCompare(a.period));
  const changes = [...data.business_changes].sort((a, b) => b.created_at.localeCompare(a.created_at));

  // The four reference sections always show, each with its own quiet empty line: that line says where the
  // information comes from (the client's portal, their Connect page), which one combined line would lose.
  const reference = [
    <Section
      key="connections"
      title="Connections"
      count={data.connections.length || null}
      description="Simulated feeds for this demo. The client manages them in their portal."
      contentClassName={data.connections.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {data.connections.length === 0 ? (
        <EmptyLine icon={<Plug />}>No connections. The client has not connected any accounts yet.</EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {data.connections.map((conn) => (
            <li key={conn.id} className="flex items-start gap-3 py-3">
              <span aria-hidden="true" className="mt-0.5 flex shrink-0 text-ink-3 [&>svg]:size-4 [&>svg]:stroke-[1.75]">
                {CONNECTION_ICON[conn.kind] ?? <Plug />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 text-sm leading-5 text-ink">
                    <span className="font-medium">{conn.provider}</span>
                    <span className="ml-1.5 text-ink-3">{conn.label}</span>
                  </p>
                  <StatusChip kind="connection" status={conn.status} />
                </div>
                <p className="mt-0.5 text-xs leading-5 text-ink-3">
                  {CONNECTION_KIND[conn.kind] ?? titleCase(conn.kind)} ·{" "}
                  {conn.last_sync ? <span title={dateTime(conn.last_sync)}>last synced {timeAgo(conn.last_sync)}</span> : "never synced"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>,
    <Section
      key="close"
      title="Close periods"
      count={closePeriods.length || null}
      description="Every month-end close on file and who signed it off."
      contentClassName={closePeriods.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {closePeriods.length === 0 ? (
        <EmptyLine>No close on file. {o.period_label} is still open. Start the month-end close from the header.</EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {closePeriods.map((cp) => (
            <li key={cp.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium leading-5 text-ink">{cp.label}</p>
                <StatusChip kind="close" status={cp.status} />
              </div>
              <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs leading-5 text-ink-3">
                  {cp.signed_off_by
                    ? `Signed off by ${cp.signed_off_by}${cp.signed_off_at ? ` on ${dateLong(cp.signed_off_at)}` : ""}`
                    : "Not signed off yet"}
                </p>
                {cp.workflow_id ? (
                  <TextLink href={workflowHref(cp.workflow_id)} icon={<ArrowRight />}>
                    Open close workflow
                  </TextLink>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>,
    <Section
      key="meetings"
      title="Upcoming meetings"
      count={upcoming.length || null}
      description="Calls the client has booked with the firm."
      contentClassName={upcoming.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {upcoming.length === 0 ? (
        <EmptyLine>No upcoming meetings. The client books calls from their Connect page.</EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {upcoming.map((m) => (
            <li key={m.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-[1_1_16rem]">
                <p className="text-sm font-medium leading-5 text-ink">{readableText(m.title)}</p>
                <p className="mt-0.5 text-xs leading-5 tabular-nums text-ink-3">
                  {dateFull(m.start)} · {timeOnly(m.start)} to {timeOnly(m.end)} · with {m.with_name}
                </p>
                {m.topic ? <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{m.topic}</p> : null}
              </div>
              <LinkButton size="sm" variant="secondary" href={icsUrl("employee", m.id)} download icon={<Download />}>
                Add to calendar
              </LinkButton>
            </li>
          ))}
        </ul>
      )}
    </Section>,
    <Section
      key="changes"
      title="Business changes"
      count={changes.length || null}
      description="What the owner has told us is changing in the business."
      contentClassName={changes.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {changes.length === 0 ? (
        <EmptyLine>No changes reported. New hires, locations, loans or pricing changes reported by the client appear here.</EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {changes.map((change) => (
            <li key={change.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium leading-5 text-ink">{titleCase(change.type)}</p>
                <StatusChip kind="change" status={change.status} />
              </div>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-2">{change.details}</p>
              <p className="mt-1 text-xs leading-5 text-ink-3">
                {change.effective_date ? `Effective ${dateLong(change.effective_date)} · ` : ""}
                Reported by {change.created_by} on {dateLong(change.created_at)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>,
  ];

  return (
    <div className="space-y-8">
      <StatGrid label="Key figures">
        <GridStat
          label="Cash"
          value={<Figure value={o.cash} format="compact" />}
          sub={`As of ${dateLong(o.as_of)}`}
          delta={{ value: `${o.cash_change_30d > 0 ? "+" : ""}${moneyCompact(o.cash_change_30d)} 30d`, direction: cashDir }}
        />
        <GridStat
          label="Revenue MTD"
          value={<Figure value={o.revenue_mtd} format="compact" />}
          sub={`${moneyCompact(o.revenue_prior)} prior month`}
          delta={pctDelta(o.revenue_mtd, o.revenue_prior)}
        />
        <GridStat
          label="Net income MTD"
          value={<Figure value={o.net_income_mtd} format="compact" />}
          sub={`${moneyCompact(o.net_income_prior)} prior month`}
          delta={pctDelta(o.net_income_mtd, o.net_income_prior)}
        />
        <GridStat
          label="Gross margin"
          value={<Figure value={o.gross_margin} format="percent" />}
          sub={`${pct(o.gross_margin_prior)} prior month`}
          delta={
            Math.abs(marginPts) < 0.05
              ? { value: "0.0 pts", direction: "flat" }
              : { value: `${marginPts > 0 ? "+" : ""}${marginPts.toFixed(1)} pts`, direction: marginPts > 0 ? "up" : "down" }
          }
        />
        <GridStat
          label="Receivables open"
          value={<Figure value={o.ar_open} format="compact" />}
          // overdue customer invoices are the client's to chase: the client's colour, as on every page of both portals
          sub={o.ar_overdue > 0 ? <span className="text-info-fg">{moneyCompact(o.ar_overdue)} overdue</span> : "Nothing overdue"}
        />
        <GridStat
          label="Payables open"
          value={<Figure value={o.ap_open} format="compact" />}
          sub={o.ap_due_7d > 0 ? `${moneyCompact(o.ap_due_7d)} due in 7 days` : "Nothing due in 7 days"}
        />
        <GridStat
          label="Runway"
          value={
            noRunway ? (
              <WordValue>Cash positive</WordValue>
            ) : (
              <Figure value={o.runway_months} format={(n) => `${n.toFixed(1)} mo`} />
            )
          }
          sub={noRunway ? "Not burning cash" : "At the current burn rate"}
        />
        <GridStat
          label={`${o.period_label} close`}
          value={
            <WordValue>
              <Marker tone={close.tone} pulse={close.pulse} className="size-2" />
              {close.label}
            </WordValue>
          }
          sub={o.last_closed_period ? `Last closed: ${periodLabel(o.last_closed_period)}` : "No period closed yet"}
        />
      </StatGrid>

      {pending.length > 0 ? (
        <Section
          title="Open approvals for this client"
          count={pending.length}
          description="Decision packages the bots have raised that are still waiting on a person."
          contentClassName="pt-0"
          action={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {forEmployee.length > 0 ? <WhoseMove who="employee" label={`${forEmployee.length} on you`} /> : null}
              {forClient.length > 0 ? <WhoseMove who="client" label={`${forClient.length} on the client`} /> : null}
            </span>
          }
        >
          <ul className="divide-y divide-line">
            {forEmployee.map((a, index) => (
              <ApprovalRow key={a.id} approval={a} primary={index === 0} />
            ))}
            {forClient.map((a) => (
              <ApprovalRow key={a.id} approval={a} waitingOnClient />
            ))}
          </ul>
        </Section>
      ) : null}

      <div className="grid gap-6 @5xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader
            title="Last six months"
            subtitle="Revenue, total costs (COGS + operating expenses) and net income from posted entries."
            action={
              <Button size="sm" variant="ghost" className="-mr-2" onClick={() => onOpenTab("financials")} iconRight={<ArrowRight />}>
                Financials
              </Button>
            }
          />
          <BarChart
            height={300}
            ariaLabel="Revenue, costs and net income by month"
            data={o.monthly.map((m) => ({
              label: m.label,
              values: [
                { key: "revenue", label: "Revenue", value: m.revenue },
                { key: "costs", label: "Costs", value: m.cogs + m.expenses, pattern: "hatch" },
                { key: "net", label: "Net income", value: m.net_income },
              ],
            }))}
          />
        </Card>

        <Card className="min-w-0">
          <CardHeader title="In plain English" subtitle="The same summary the owner reads on their Home page." />
          {o.plain_english.length === 0 ? (
            <p className="text-[0.8125rem] leading-5 text-ink-3">No summary yet. It is written once the ledger has activity for this period.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {o.plain_english.map((line, i) => (
                <li key={i} className="py-2.5 text-[0.8125rem] leading-5 text-ink-2 last:pb-0">
                  {emphasizeFigure(line)}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid items-start gap-x-10 gap-y-8 @4xl:grid-cols-2">{reference}</div>
    </div>
  );
}
