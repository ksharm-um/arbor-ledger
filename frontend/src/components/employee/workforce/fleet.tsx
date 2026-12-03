"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { BotChip, Marker } from "@/components/domain";
import { Figure, FleetFlow, RefText, Section, type FleetBot } from "@/components/fx";
import { Skeleton, Stat } from "@/components/ui";
import { isBotId } from "@/lib/bots";
import { cn, dateTime, timeAgo, toDate } from "@/lib/format";
import type { ActivityEvent, Approval, Bot, BotId, Task } from "@/lib/types";
import { botLiveState, parkedTasks, type BotLiveState } from "./bot-state";

/** How long a handoff that just arrived is drawn as a beam between the two bots. */
const BEAM_MS = 8000;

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

/**
 * The latest handoff, and the one in flight: a handoff that arrives while the page is open (the feed refetches on
 * live events) is drawn as a beam for a few seconds. Whatever the first load finds is history and gets no beam.
 */
export function useHandoffBeam(events: ActivityEvent[] | undefined): { latest: Handoff | null; live: Handoff | null } {
  const latest = useMemo(() => newestHandoff(events), [events]);
  const loaded = events !== undefined;
  const [track, setTrack] = useState<{ loaded: boolean; seen: string | null; live: string | null }>(() => ({
    loaded,
    seen: latest?.id ?? null,
    live: null,
  }));

  if (loaded && !track.loaded) {
    setTrack({ loaded: true, seen: latest?.id ?? null, live: null });
  } else if (track.loaded && latest && latest.id !== track.seen) {
    setTrack({ loaded: true, seen: latest.id, live: latest.id });
  }

  useEffect(() => {
    const id = track.live;
    if (!id) return;
    const timer = window.setTimeout(() => setTrack((t) => (t.live === id ? { ...t, live: null } : t)), BEAM_MS);
    return () => window.clearTimeout(timer);
  }, [track.live]);

  return { latest, live: latest && track.live === latest.id ? latest : null };
}

/**
 * A tile has room for two short lines. FleetFlow's own two-line clamp does not take effect (its `line-clamp-2` loses to
 * the `block` on the same element), so long task titles are cut here at a word, with an ellipsis; the roster below
 * carries the full title.
 */
function short(text: string, max = 54): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.·-]+$/, "")}…`;
}

/**
 * One line under a tile: what the bot has in hand, what it waits on, or why it is still. Under the emergency pause a
 * tile only says "Paused" (with its role under the name): the banner at the top of the page explains the pause once.
 */
function tileDetail(bot: Bot, live: BotLiveState, systemPaused: boolean): string | undefined {
  if (live.state === "paused") {
    if (live.task) return short(live.task.title);
    return systemPaused ? undefined : "Picks nothing up until resumed";
  }
  if (live.task) return short(live.task.title);
  if (bot.queue_depth > 0) return `${bot.queue_depth} task${bot.queue_depth === 1 ? "" : "s"} queued`;
  return undefined;
}

function HandoffLine({ latest, live }: { latest: Handoff | null; live: Handoff | null }) {
  if (!latest) return null;
  const event = latest.event;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-ink-3">
      {live ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <Marker tone="teal" pulse />
          Handing off now
        </span>
      ) : (
        <span>Latest handoff</span>
      )}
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
function DiagramSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-6 gap-x-3 gap-y-11 pb-9">
      <Skeleton className="col-span-2 col-start-3 mx-auto h-[6.25rem] w-[calc(50%_-_0.375rem)] rounded-[var(--r-card)]" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="row-start-2 h-[7rem] rounded-[var(--r-card)]" />
      ))}
    </div>
  );
}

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

/**
 * The focal object of the page: the seven bots as one picture with their live state, a beam on the handoff that
 * just happened, and the four numbers that sum the fleet up. The picture needs FleetFlow's wide layout (56rem of
 * this section); narrower, FleetFlow would turn into a second list of the same seven bots right above the roster,
 * so it is left out there and the roster carries each bot's state on its own.
 */
export function FleetSection({
  bots,
  loaded,
  systemPaused,
  tasks,
  approvals,
  handoffs,
  onOpen,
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
  /** a tile was selected: open that bot's inspector */
  onOpen: (id: BotId) => void;
  /** a quiet line under the numbers (the driver read-out) */
  footer?: ReactNode;
}) {
  const { latest, live } = useHandoffBeam(handoffs);
  const parked = useMemo(() => parkedTasks(tasks), [tasks]);

  const entries: FleetBot[] = bots.map((bot) => {
    const state = botLiveState(bot, parked);
    // name and role as the API has them, so a tile reads the same as the roster below it
    return { id: bot.id, name: bot.name, role: bot.role, state: state.state, waitsOn: state.waitsOn, detail: tileDetail(bot, state, systemPaused) };
  });

  return (
    <Section title="Fleet" action={loaded ? <HandoffLine latest={latest} live={live} /> : null}>
      <div className="@container/fleetbox min-w-0">
        {loaded ? null : (
          <p role="status" className="sr-only">
            Loading the fleet…
          </p>
        )}
        <div className="mb-6 hidden @min-[56rem]/fleetbox:block">
          {loaded ? (
            // FleetFlow reads for the firm's employee by default, so work parked at the firm says "Waiting on you"
            <FleetFlow bots={entries} handoff={live ? { from: live.from, to: live.to } : null} onBotClick={onOpen} />
          ) : (
            <DiagramSkeleton />
          )}
        </div>
        {loaded ? <FleetStats bots={bots} systemPaused={systemPaused} tasks={tasks} approvals={approvals} /> : <StatsSkeleton />}
        {footer ? <div className="mt-3">{footer}</div> : null}
      </div>
    </Section>
  );
}
