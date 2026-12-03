"use client";

import { type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { BotChip } from "@/components/domain";
import { Figure, RefText, Section } from "@/components/fx";
import { Skeleton, Stat } from "@/components/ui";
import { isBotId } from "@/lib/bots";
import { cn, dateTime, timeAgo, toDate } from "@/lib/format";
import type { ActivityEvent, Approval, Bot, BotId, Task } from "@/lib/types";


/** One cell of the stat strip: the same surface and padding as the Command Center's strip. */
const STAT_CELL = "bg-surface px-4 py-3.5 sm:py-4";

export interface Handoff {
  id: string;
  from: BotId;
  to: BotId;
  event: ActivityEvent;
}

/** The newest bot-to-bot handoff in the feed. */
export function newestHandoff(events: ActivityEvent[] | undefined): Handoff | null {
  let best: Handoff | null = null;
  let bestTime = Number.NEGATIVE_INFINITY;
  for (const event of events ?? []) {
    if (event.kind !== "handoff" || !isBotId(event.actor) || !isBotId(event.to_bot) || event.actor === event.to_bot) continue;
    const time = toDate(event.ts)?.getTime() ?? 0;
    if (time > bestTime) {
      bestTime = time;
      best = { id: event.id, from: event.actor, to: event.to_bot, event };
    }
  }
  return best;
}

function HandoffLine({ latest }: { latest: Handoff | null }) {
  if (!latest) return null;
  const event = latest.event;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-ink-3">
      <span>Latest handoff</span>
      <span className="inline-flex min-w-0 items-center gap-2">
        <BotChip bot={latest.from} />
        <ArrowRight className="size-3 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">to</span>
        <BotChip bot={latest.to} />
      </span>
      {event.workflow_id ? (
        <RefText href={`/employee/workflows/${encodeURIComponent(event.workflow_id)}`} title="Open workflow">
          {event.workflow_id}
        </RefText>
      ) : null}
      <time dateTime={event.ts} title={dateTime(event.ts)} className="tabular-nums">
        {timeAgo(event.ts)}
      </time>
    </div>
  );
}

/** A figure's ink, as on the Command Center: a zero is quiet, anything else is ink or the colour of whose move it is. */
function figureInk(value: number | null, active = "text-ink"): string {
  return value ? active : "text-ink-3";
}

/**
 * What waits on a person. On the firm: the pending decisions (the navigation's list, so the two counts agree) plus any
 * blocked step with no decision raised (an escalation, answered by a redirect); a class D bank-detail check blocks its
 * step and raises a decision, so it counts once. On clients: the steps parked at a client (an authorization, an
 * answer). Null until both lists have loaded.
 */
function waitingOnPeople(
  approvals: Approval[] | undefined,
  tasks: Task[] | undefined,
): { onEmployee: number; onClient: number } | null {
  if (!approvals || !tasks) return null;
  const decisions = approvals.filter((a) => a.status === "pending" && a.audience === "employee");
  const decided = new Set(decisions.map((a) => a.workflow_id).filter((id): id is string => Boolean(id)));
  const escalated = tasks.filter((t) => t.status === "blocked" && !decided.has(t.workflow_id)).length;
  return {
    onEmployee: decisions.length + escalated,
    onClient: tasks.filter((t) => t.status === "awaiting_client").length,
  };
}

/**
 * The four numbers that sum the fleet up, as one ruled strip of kit `Stat`s on a single surface (the Command Center's
 * strip): two columns, four from a medium width of the section itself.
 */
function FleetStats({
  bots,
  systemPaused,
  tasks,
  approvals,
}: {
  bots: Bot[];
  systemPaused: boolean;
  tasks: Task[] | undefined;
  approvals: Approval[] | undefined;
}) {
  const working = bots.filter((b) => b.status === "working").length;
  const queued = bots.reduce((sum, b) => sum + b.queue_depth, 0);
  const doneToday = bots.reduce((sum, b) => sum + b.completed_today, 0);
  const doneTotal = bots.reduce((sum, b) => sum + b.completed_total, 0);
  const people = waitingOnPeople(approvals, tasks);
  const onEmployee = people ? people.onEmployee : null;
  const onClient = people ? people.onClient : null;
  const awaiting = people ? people.onEmployee + people.onClient : null;

  return (
    <div className="ui-card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-line @2xl/fleetbox:grid-cols-4">
        <Stat
          bare
          className={STAT_CELL}
          label="Working now"
          value={
            <span className="inline-flex items-baseline gap-1.5">
              <Figure value={working} format="int" className={figureInk(working)} />
              <span className="text-xs font-normal tracking-normal text-ink-3">of {bots.length}</span>
            </span>
          }
          sub={systemPaused ? "Emergency pause is on" : working === 0 ? "All bots are idle" : "Bots with a task in hand"}
        />
        <Stat
          bare
          className={STAT_CELL}
          label="Queued tasks"
          value={<Figure value={queued} format="int" className={figureInk(queued)} />}
          sub="Across all bot queues"
        />
        <Stat
          bare
          className={STAT_CELL}
          label="Completed today"
          value={<Figure value={doneToday} format="int" className={figureInk(doneToday)} />}
          sub={`${doneTotal.toLocaleString("en-US")} all time`}
        />
        <Stat
          bare
          className={STAT_CELL}
          label="Waiting on people"
          value={
            <Figure
              value={awaiting}
              format="int"
              className={onEmployee ? "text-warn-fg" : onClient ? "text-info-fg" : "text-ink-3"}
            />
          }
          sub={
            awaiting === null
              ? "Decisions and requests"
              : awaiting === 0
                ? "Nothing waits on a person"
                : `${onEmployee} on you · ${onClient} on clients`
          }
        />
      </div>
    </div>
  );
}

/** The wide diagram while the roster loads: the hub above, the working line of six below. */
function StatsSkeleton() {
  return (
    <div aria-hidden="true" className="ui-card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-line @2xl/fleetbox:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={cn(STAT_CELL, "space-y-3")}>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-10" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FleetSection({
  bots,
  loaded,
  systemPaused,
  tasks,
  approvals,
  handoffs,
  footer,
}: {
  /** sorted by number */
  bots: Bot[];
  /** the roster has loaded */
  loaded: boolean;
  systemPaused: boolean;
  tasks: Task[] | undefined;
  /** the firm's pending decisions (the navigation's list) */
  approvals: Approval[] | undefined;
  handoffs: ActivityEvent[] | undefined;
  /** a quiet line under the numbers (the driver read-out) */
  footer?: ReactNode;
}) {
  const latest = newestHandoff(handoffs);

  return (
    <Section title="Bot activity" action={loaded ? <HandoffLine latest={latest} /> : null}>
      <div className="@container/fleetbox min-w-0">
        {loaded ? null : (
          <p role="status" className="sr-only">
            Loading the fleet…
          </p>
        )}
        {loaded ? <FleetStats bots={bots} systemPaused={systemPaused} tasks={tasks} approvals={approvals} /> : <StatsSkeleton />}
        {footer ? <div className="mt-3">{footer}</div> : null}
      </div>
    </Section>
  );
}
