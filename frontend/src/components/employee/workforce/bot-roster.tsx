"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CornerUpRight, Pause, PanelRightOpen, Play } from "lucide-react";
import { BotAvatar } from "@/components/domain";
import { RefText, Section } from "@/components/fx";
import { Button, Skeleton } from "@/components/ui";
import { isBotId } from "@/lib/bots";
import { cn, dateTime, readableText, timeAgo, toDate } from "@/lib/format";
import type { ActivityEvent, Bot, BotId, Task } from "@/lib/types";
import { avatarState, botLiveState, BotStateText, parkedTasks, type BotLiveState } from "./bot-state";
import { canRedirect, type PendingDecisions } from "./task-table";
import { formatSeconds } from "./util";

/**
 * One row per bot. The row is a grid that answers the width it really has (container queries): stacked on a phone,
 * two lines beside the assistant panel, one line on a wide screen. The columns line up although each row is its own
 * grid: every column has a fixed width except the activity column, and the actions column (Pause / Resume and
 * Inspect, the same two buttons in every row, the toggle held at one width) is sized by its content. Redirect belongs
 * to the task a bot has in hand, so it sits beside that task in the activity column instead of reserving room here.
 */
const ROW = cn(
  "grid items-center gap-x-4 gap-y-2 py-3.5",
  "grid-cols-[minmax(0,1fr)_auto] [grid-template-areas:'bot_state'_'now_now'_'work_work'_'actions_actions']",
  "@2xl:grid-cols-[minmax(0,1fr)_11rem_auto] @2xl:gap-y-1.5 @2xl:[grid-template-areas:'bot_state_actions'_'now_work_actions']",
  "@5xl:grid-cols-[13rem_9.5rem_minmax(0,1fr)_11rem_auto] @5xl:[grid-template-areas:'bot_state_now_work_actions']",
);
/** Lines under the bot start where its name starts (tile 28px + 12px gap). */
const INDENT = "pl-10";

/** The newest thing each bot did, from the handoff feed the page already holds. */
function lastActions(events: ActivityEvent[] | undefined): Map<BotId, ActivityEvent> {
  const out = new Map<BotId, ActivityEvent>();
  for (const event of events ?? []) {
    if (event.actor_type !== "bot" || !isBotId(event.actor)) continue;
    const held = out.get(event.actor);
    if (!held || (toDate(event.ts)?.getTime() ?? 0) > (toDate(held.ts)?.getTime() ?? 0)) out.set(event.actor, event);
  }
  return out;
}

/**
 * What a bot without a task in hand is doing. Under the emergency pause there is nothing to add per bot: the state
 * column says "Paused" and the banner at the top of the page explains the pause once.
 */
function quietSentence(bot: Bot, live: BotLiveState, systemPaused: boolean): string | null {
  if (systemPaused) return null;
  if (bot.paused) return "Paused. It keeps its queue and picks nothing up until resumed.";
  // a parked step: say whose move it is, in the words of the state beside it (the step itself follows on the next line)
  if (live.state === "blocked") return "A step is blocked until a person clears it.";
  if (live.state === "waiting") return live.waitsOn === "client" ? "A step waits for the client." : "A step waits for your decision.";
  if (bot.queue_depth > 0) return `${bot.queue_depth} task${bot.queue_depth === 1 ? "" : "s"} waiting in its queue.`;
  return "Waiting for the next handoff.";
}

function workflowHref(id: string): string {
  return `/employee/workflows/${encodeURIComponent(id)}`;
}

function Activity({
  bot,
  live,
  last,
  systemPaused,
  decisions,
  onRedirect,
}: {
  bot: Bot;
  live: BotLiveState;
  last: ActivityEvent | undefined;
  systemPaused: boolean;
  decisions?: PendingDecisions;
  onRedirect: (task: Task) => void;
}) {
  const task = bot.current_task;
  if (task) {
    const title = readableText(task.title);
    return (
      // beside the task on a one-line row; under it when the row is narrower, so the title keeps the width
      <div className="flex min-w-0 flex-col items-start gap-1 @5xl:flex-row @5xl:items-center @5xl:gap-2">
        <Link
          href={workflowHref(task.workflow_id)}
          className="group -mx-1.5 -my-1 block w-[calc(100%+0.75rem)] min-w-0 rounded-[var(--r-ctl)] px-1.5 py-1 transition-colors hover:bg-hover @5xl:w-auto @5xl:flex-1"
        >
          <span className="block truncate text-[0.8125rem] leading-5 text-ink-3">
            {bot.status === "paused" ? "In flight when paused" : "Working on"}{" "}
            <span className="font-medium text-ink" title={title}>
              {title}
            </span>
          </span>
          <span className="block truncate text-xs leading-4 text-ink-3">
            {task.client_name} · <span className="font-mono">{task.workflow_id}</span>
          </span>
        </Link>
        {/* only a bot with a task in hand has something to redirect (the action sits beside that task), and not
            while a decision is pending on its workflow */}
        {canRedirect(task, undefined, decisions) ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<CornerUpRight />}
            onClick={() => onRedirect(task)}
            aria-label={`Redirect task ${task.id}: ${title}`}
            className="-ml-2.5 shrink-0 @5xl:ml-0"
          >
            Redirect
          </Button>
        ) : null}
      </div>
    );
  }

  const parked = live.state === "waiting" || live.state === "blocked" ? live.task : null;
  const sentence = quietSentence(bot, live, systemPaused);
  return (
    <>
      {sentence ? <p className="text-[0.8125rem] leading-5 text-ink-2">{sentence}</p> : null}
      {parked ? (
        <p className="flex min-w-0 items-baseline gap-1.5 text-xs leading-5 text-ink-3">
          <span className="min-w-0 truncate" title={readableText(parked.title)}>
            {live.state === "blocked" ? "Blocked: " : "Parked: "}
            {readableText(parked.title)}
          </span>
          <RefText href={workflowHref(parked.workflow_id)} title="Open workflow" className="shrink-0">
            {parked.workflow_id}
          </RefText>
        </p>
      ) : last ? (
        <p className="truncate text-xs leading-5 text-ink-3" title={readableText(last.title)}>
          Last:{" "}
          {readableText(last.title)} ·{" "}
          <time dateTime={last.ts} title={dateTime(last.ts)}>
            {timeAgo(last.ts)}
          </time>
        </p>
      ) : (
        <p className="truncate text-xs leading-5 text-ink-3">
          {bot.last_activity_at ? (
            <>
              Last active{" "}
              <time dateTime={bot.last_activity_at} title={dateTime(bot.last_activity_at)}>
                {timeAgo(bot.last_activity_at)}
              </time>
            </>
          ) : (
            "No activity yet"
          )}
        </p>
      )}
    </>
  );
}

function BotRow({
  bot,
  live,
  last,
  systemPaused,
  decisions,
  toggling,
  disabled,
  onToggle,
  onInspect,
  onRedirect,
}: {
  bot: Bot;
  live: BotLiveState;
  last: ActivityEvent | undefined;
  systemPaused: boolean;
  decisions?: PendingDecisions;
  toggling: boolean;
  disabled: boolean;
  onToggle: (bot: Bot) => void;
  onInspect: (bot: Bot) => void;
  onRedirect: (task: Task) => void;
}) {
  // the API reports a bot as paused both for its own pause and for the emergency pause
  const toggleLabel = bot.paused ? "Resume" : "Pause";

  return (
    <li className={ROW}>
      <div className="flex min-w-0 items-center gap-3 [grid-area:bot]">
        <span aria-hidden="true" className="inline-flex shrink-0">
          <BotAvatar bot={bot.id} size="md" state={avatarState(live)} />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium leading-5 text-ink" title={bot.name}>
            <span className="sr-only">{bot.number} </span>
            {bot.name}
          </h3>
          <p className="truncate text-xs leading-4 text-ink-3" title={bot.role}>
            {bot.role}
          </p>
        </div>
      </div>

      <div className="min-w-0 justify-self-end [grid-area:state] @2xl:justify-self-start">
        <BotStateText live={live} />
      </div>

      <div className={cn("min-w-0 [grid-area:now]", INDENT, "@5xl:pl-0")}>
        <Activity bot={bot} live={live} last={last} systemPaused={systemPaused} decisions={decisions} onRedirect={onRedirect} />
      </div>

      {/* one line when the row is stacked, two lines in the columns; each phrase wraps as a whole */}
      <div className={cn("flex min-w-0 flex-wrap items-baseline gap-x-1.5 [grid-area:work] @2xl:block", INDENT, "@2xl:pl-0")}>
        <p className="text-[0.8125rem] leading-5 tabular-nums text-ink-2">
          <span className="whitespace-nowrap">{bot.completed_today} done today</span>{" "}
          <span className="whitespace-nowrap">· {bot.completed_total.toLocaleString("en-US")} total</span>
        </p>
        <span aria-hidden="true" className="text-xs text-ink-4 @2xl:hidden">
          ·
        </span>
        <p className="text-xs leading-5 tabular-nums text-ink-3">
          <span className="whitespace-nowrap">{bot.queue_depth} queued</span> ·{" "}
          <span className="whitespace-nowrap" title="Average time per completed task">
            avg {formatSeconds(bot.avg_seconds)}
          </span>
        </p>
      </div>

      {/* row actions are ghost buttons; flush right in the columns, and lined up under the name when stacked */}
      <div className={cn("flex flex-wrap items-center gap-1 [grid-area:actions] @2xl:justify-end", INDENT, "-ml-2.5 @2xl:ml-0 @2xl:pl-0")}>
        <Button
          size="sm"
          variant="ghost"
          icon={bot.paused ? <Play /> : <Pause />}
          loading={toggling}
          disabled={disabled || systemPaused}
          onClick={() => onToggle(bot)}
          aria-label={`${toggleLabel} ${bot.name}`}
          title={systemPaused ? "The emergency pause is on. Use Resume all first." : undefined}
          // one width for Pause and Resume, so Inspect never moves; the icon stays on the text line above when stacked
          className="min-w-[5.75rem] justify-start"
        >
          {toggleLabel}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<PanelRightOpen />}
          onClick={() => onInspect(bot)}
          aria-label={`Inspect ${bot.name}`}
          className="-mr-2.5"
        >
          Inspect
        </Button>
      </div>
    </li>
  );
}

function RowSkeleton() {
  return (
    <li className={ROW} aria-hidden="true">
      <div className="flex items-center gap-3 [grid-area:bot]">
        <Skeleton className="size-7 rounded-[6px]" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-3.5 w-16 [grid-area:state]" />
      <Skeleton className={cn("h-3.5 w-2/3 [grid-area:now]")} />
      <Skeleton className="h-3.5 w-24 [grid-area:work]" />
      <Skeleton className="h-7 w-40 [grid-area:actions]" />
    </li>
  );
}

/** The roster: one ruled row per bot with its state, what it is doing, the work it has done and its actions. */
export function BotRoster({
  bots,
  loaded,
  systemPaused,
  tasks,
  handoffs,
  decisions,
  isToggling,
  anyToggling,
  onToggle,
  onInspect,
  onRedirect,
}: {
  /** sorted by number */
  bots: Bot[];
  loaded: boolean;
  systemPaused: boolean;
  tasks: Task[] | undefined;
  handoffs: ActivityEvent[] | undefined;
  /** the workflows a decision is pending on: a task of theirs gets no Redirect */
  decisions?: PendingDecisions;
  /** this bot's pause / resume request is in flight */
  isToggling: (id: BotId) => boolean;
  /** some bot's pause / resume request is in flight */
  anyToggling: boolean;
  onToggle: (bot: Bot) => void;
  onInspect: (bot: Bot) => void;
  onRedirect: (task: Task) => void;
}) {
  const parked = useMemo(() => parkedTasks(tasks), [tasks]);
  const last = useMemo(() => lastActions(handoffs), [handoffs]);

  return (
    <Section
      title="Bots"
      count={loaded ? bots.length : null}
      description="Pause or resume one bot, redirect the task it has in hand, or inspect its template, tools and recent tasks."
      contentClassName="pt-0"
    >
      <ul aria-label="Bot roster" className="divide-y divide-line border-b border-line">
        {loaded
          ? bots.map((bot) => {
              const toggling = isToggling(bot.id);
              return (
                <BotRow
                  key={bot.id}
                  bot={bot}
                  live={botLiveState(bot, parked)}
                  last={last.get(bot.id)}
                  systemPaused={systemPaused}
                  decisions={decisions}
                  toggling={toggling}
                  disabled={anyToggling && !toggling}
                  onToggle={onToggle}
                  onInspect={onInspect}
                  onRedirect={onRedirect}
                />
              );
            })
          : Array.from({ length: 7 }, (_, i) => <RowSkeleton key={i} />)}
      </ul>
    </Section>
  );
}
