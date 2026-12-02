"use client";

import { CheckCircle2, Eye } from "lucide-react";
import { Badge, DeltaMark, ErrorState, Modal, Skeleton, Stat, StatStrip, type StatDelta } from "@/components/ui";
import { EmptyLine, Figure, KeyValueStrip, Section, Sparkbars, WhoseMove } from "@/components/fx";
import { ActivityFeed, Marker, StatusChip, WorkflowStepper } from "@/components/domain";
import { employeeApi } from "@/lib/api";
import { changePct, dateFull, dateShort, money, moneyCompact, pct, readableText, timeOnly } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { ThemeScope } from "@/lib/theme";
import type { Alert, ClientHome, TodoItem } from "@/lib/types";
import { GridStat, StatGrid } from "./parts";

/** Alert severity in the client's words of whose move it is. */
const ALERT_TONE: Record<Alert["severity"], "blue" | "amber" | "rose" | "emerald"> = {
  info: "blue",
  warning: "amber",
  critical: "rose",
  success: "emerald",
};

function firstName(name: string): string {
  const parts = name.trim().split(/\s+/);
  // keep honorifics with the surname: "Dr. Elena Park" -> "Dr. Park"
  if (/^(dr|mr|mrs|ms|prof)\.?$/i.test(parts[0] ?? "") && parts.length > 1) return `${parts[0]} ${parts[parts.length - 1]}`;
  return parts[0] || name;
}

function delta(current: number, prior: number): StatDelta | null {
  const text = changePct(current, prior);
  if (!text) return null;
  const diff = current - prior;
  return { value: text, direction: diff > 0 ? "up" : diff < 0 ? "down" : "flat" };
}

function TodoRow({ item }: { item: TodoItem }) {
  const a = item.approval;
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium leading-5 text-ink">{readableText(a.title)}</p>
        {a.summary ? <p className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-5 text-ink-3">{readableText(a.summary)}</p> : null}
        {item.booked_as ? <p className="mt-1 text-xs leading-5 text-ink-3">How we booked it: {item.booked_as}</p> : null}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-5 text-ink-3">
          <WhoseMove who="client" label="Needs their OK" className="text-xs" />
          {a.due_date ? <span className="tabular-nums">Due {dateShort(a.due_date)}</span> : null}
          {item.bill ? <span className="min-w-0 truncate">{item.bill.vendor_name}</span> : null}
        </p>
      </div>
      {a.amount !== null && a.amount !== undefined ? (
        <span className="shrink-0 font-mono text-sm tabular-nums text-ink">{money(a.amount)}</span>
      ) : null}
    </li>
  );
}

/** A faithful, read-only miniature of the client's Home page, in the client portal's light theme. No links or buttons. */
function HomePreview({ home }: { home: ClientHome }) {
  const o = home.overview;
  const cashDirection = o.cash_change_30d > 0 ? "up" : o.cash_change_30d < 0 ? "down" : "flat";
  return (
    <ThemeScope theme="paper" className="@container overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-canvas">
      <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
        <p className="min-w-0 truncate text-xs font-medium text-ink-2">
          {home.client.name}
          <span aria-hidden="true" className="text-ink-4"> · </span>Client portal<span aria-hidden="true" className="text-ink-4"> · </span>Home
        </p>
        <Badge tone="slate" className="ml-auto shrink-0">
          Read-only
        </Badge>
      </div>

      <div className="space-y-8 px-4 py-6 @xl:px-6">
        <div>
          <p className="ui-label flex items-center gap-2">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-[2px] bg-accent" />
            {o.period_label}
          </p>
          <h3 className="ui-title mt-2.5 text-[1.5rem]">Welcome back, {firstName(home.client.owner_name)}</h3>
          <p className="mt-1.5 text-sm leading-6 text-ink-3">
            {home.todo_count > 0
              ? `${home.todo_count} thing${home.todo_count === 1 ? "" : "s"} need${home.todo_count === 1 ? "s" : ""} your OK. Everything else is handled.`
              : "Nothing needs you right now. Your books are being looked after."}
          </p>
        </div>

        <div>
          <p className="ui-label">Cash on hand</p>
          <div className="mt-2.5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Figure value={o.cash} dimCents className="ui-figure text-4xl @2xl:text-5xl" />
              <span className="flex items-baseline gap-2">
                <DeltaMark
                  delta={{ value: `${o.cash_change_30d > 0 ? "+" : ""}${moneyCompact(o.cash_change_30d)}`, direction: cashDirection }}
                  className="text-[0.8125rem]"
                />
                <span className="text-[0.8125rem] text-ink-3">vs. 30 days ago</span>
              </span>
            </div>
            {o.monthly.length > 1 ? (
              <div className="flex items-end gap-3">
                <Sparkbars values={o.monthly.map((m) => m.cash_end)} height={32} tone="accent" label="Cash at the end of each of the last six months" />
                <p className="text-xs leading-4 text-ink-3">
                  Cash at
                  <br />
                  month end
                </p>
              </div>
            ) : null}
          </div>
          <StatStrip className="mt-5">
            <Stat bare label="Sales this month" value={moneyCompact(o.revenue_mtd)} sub="vs. last month" delta={delta(o.revenue_mtd, o.revenue_prior)} />
            <Stat
              bare
              label="Profit this month"
              value={moneyCompact(o.net_income_mtd)}
              sub="vs. last month"
              delta={delta(o.net_income_mtd, o.net_income_prior)}
            />
            <Stat
              bare
              label="Bills due in 7 days"
              value={moneyCompact(o.ap_due_7d)}
              sub={o.ar_overdue > 0 ? `${moneyCompact(o.ar_overdue)} owed to you is overdue` : "No overdue customer invoices"}
            />
          </StatStrip>
        </div>

        <Section
          title="Your to-do"
          count={home.todo_count}
          description="Only the things that need the owner."
          action={home.todo_count > 0 ? <WhoseMove who="client" label={`${home.todo_count} open`} /> : <WhoseMove who="done" label="All done" />}
          contentClassName={home.todos.length === 0 && home.alerts.length === 0 ? "pt-1.5" : "pt-0"}
        >
          {home.todos.length === 0 && home.alerts.length === 0 ? (
            <EmptyLine icon={<CheckCircle2 />}>Nothing to approve or explain right now.</EmptyLine>
          ) : (
            <ul className="divide-y divide-line">
              {home.todos.map((item) => (
                <TodoRow key={item.approval.id} item={item} />
              ))}
              {home.todos.length === 0 ? (
                <li className="py-3 text-[0.8125rem] leading-5 text-ink-3">Nothing to approve or explain right now.</li>
              ) : null}
              {home.todo_count > home.todos.length ? (
                <li className="py-2.5 text-xs leading-5 text-ink-3">+ {home.todo_count - home.todos.length} more on their To-do page</li>
              ) : null}
              {home.alerts.map((alert) => (
                <li key={alert.id} className="flex items-start gap-2.5 py-3">
                  <Marker tone={ALERT_TONE[alert.severity] ?? "blue"} className="mt-[7px]" />
                  <div className="min-w-0">
                    <p className="text-sm leading-5 text-ink-2">{readableText(alert.title)}</p>
                    <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{readableText(alert.detail)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {home.active_workflows.length > 0 ? (
          <Section title="In progress" count={home.active_workflows.length} description="Bills and month-end work currently moving." contentClassName="pt-0">
            <ul className="divide-y divide-line">
              {home.active_workflows.map((wf) => (
                <li key={wf.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3">
                  <div className="min-w-0 flex-[1_1_14rem]">
                    <p className="truncate text-sm font-medium leading-5 text-ink">{readableText(wf.title)}</p>
                    <WorkflowStepper steps={wf.steps} compact viewer="client" className="mt-1" />
                  </div>
                  <StatusChip kind="workflow" status={wf.status} viewer="client" />
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section title="Work completed for you" description="What the team and its AI assistants did, in plain English.">
          <StatGrid label="Work completed in the last 30 days" gridClassName="grid-cols-1 @sm:grid-cols-2">
            <GridStat label="Documents processed" value={home.stats.documents_processed_30d} sub="Last 30 days" />
            <GridStat label="Transactions sorted" value={home.stats.transactions_categorized_30d} sub="Last 30 days" />
            <GridStat label="Hours saved" value={`${home.stats.hours_saved_30d.toLocaleString("en-US", { maximumFractionDigits: 1 })}h`} sub="Last 30 days" />
            <GridStat label="Handled automatically" value={pct(home.stats.auto_rate, 0)} sub="No one had to step in" />
          </StatGrid>
          {/* the eight newest events in full: the dialog body already scrolls, so no second scroll box inside it */}
          <ActivityFeed className="mt-5" events={home.work_completed} compact limit={8} emptyText="Nothing to report yet this period." />
        </Section>

        <KeyValueStrip
          items={[
            {
              label: "Next meeting",
              value: home.next_meeting ? (
                <>
                  <span className="font-medium">{readableText(home.next_meeting.title)}</span>
                  <span className="text-ink-2">
                    {" "}
                    · {dateFull(home.next_meeting.start)}, {timeOnly(home.next_meeting.start)} with {home.next_meeting.with_name}
                  </span>
                </>
              ) : (
                <span className="text-ink-3">Nothing booked</span>
              ),
            },
            {
              label: "Messages",
              value:
                home.unread_messages > 0 ? (
                  <>
                    <span className="font-medium">{home.unread_messages} unread</span>
                    <span className="text-ink-2"> from {home.client.controller_name} and the team</span>
                  </>
                ) : (
                  <span className="text-ink-3">No unread messages</span>
                ),
            },
          ]}
        />
      </div>
    </ThemeScope>
  );
}

function PreviewSkeleton() {
  return (
    <ThemeScope theme="paper" className="@container overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-canvas">
      <div role="status" aria-busy="true" className="space-y-6 px-4 py-6 @xl:px-6">
        <span className="sr-only">Loading the client view…</span>
        <div className="space-y-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-48" />
        <div className="ui-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-24" />
            </div>
          ))}
        </div>
      </div>
    </ThemeScope>
  );
}

function PreviewBody({ clientId, ownerName }: { clientId: string; ownerName: string }) {
  const { data, error, loading, refresh } = useApi(() => employeeApi.clientView(clientId), { deps: [clientId] });
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2.5 text-[0.8125rem] leading-5 text-ink-3">
        <Eye className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span>
          <span className="font-medium text-ink">This is what {ownerName} sees.</span> A read-only preview of their Home page, built
          from the same client-safe data their portal loads. Internal notes, bot handoffs and other clients never appear here.
        </span>
      </p>
      {loading && !data ? (
        <PreviewSkeleton />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void refresh()} />
      ) : data ? (
        <HomePreview home={data} />
      ) : null}
    </div>
  );
}

/** "Preview client view": the client's Home page, read-only, in the light theme inside the dark portal. */
export function ClientViewModal({
  open,
  onClose,
  clientId,
  ownerName,
  clientName,
}: {
  open: boolean;
  onClose: () => void;
  clientId: string;
  ownerName: string;
  clientName: string;
}) {
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Preview client view" description={`${clientName} · client portal Home`}>
      <PreviewBody clientId={clientId} ownerName={ownerName} />
    </Modal>
  );
}
