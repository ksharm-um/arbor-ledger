"use client";

import { StatusText, type BotState } from "@/components/domain";
import type { FleetBotState } from "@/components/fx";
import { cn, toDate } from "@/lib/format";
import type { Bot, BotId, Task } from "@/lib/types";

/**
 * What a bot is doing, read from the page's own data: the roster says working / idle / paused, and the task records
 * say whether its work is parked at a person or blocked. The fleet diagram, the roster and the inspector all use it,
 * so the three never disagree.
 */
export interface BotLiveState {
  state: FleetBotState;
  /** only for "waiting": who the parked task waits on */
  waitsOn?: "employee" | "client";
  /** the task behind the state: in hand (working, paused) or parked (waiting, blocked) */
  task: Task | null;
}

/** Blocked work is the most urgent, then work waiting on the firm, then work waiting on a client. */
const PARKED_RANK: Partial<Record<Task["status"], number>> = { blocked: 0, awaiting_employee: 1, awaiting_client: 2 };

/** Per bot, the one task that is parked at a person or blocked (the most urgent, then the newest). */
export function parkedTasks(tasks: Task[] | undefined): Map<BotId, Task> {
  const out = new Map<BotId, Task>();
  for (const task of tasks ?? []) {
    const rank = PARKED_RANK[task.status];
    if (rank === undefined) continue;
    const held = out.get(task.bot);
    if (!held) {
      out.set(task.bot, task);
      continue;
    }
    const heldRank = PARKED_RANK[held.status] ?? Number.MAX_SAFE_INTEGER;
    const newer = (toDate(task.updated_at)?.getTime() ?? 0) > (toDate(held.updated_at)?.getTime() ?? 0);
    if (rank < heldRank || (rank === heldRank && newer)) out.set(task.bot, task);
  }
  return out;
}

export function botLiveState(bot: Bot, parked: Map<BotId, Task>): BotLiveState {
  if (bot.status === "working") return { state: "working", task: bot.current_task };
  if (bot.status === "paused") return { state: "paused", task: bot.current_task };
  const task = parked.get(bot.id) ?? null;
  if (task?.status === "blocked") return { state: "blocked", task };
  if (task) return { state: "waiting", waitsOn: task.status === "awaiting_client" ? "client" : "employee", task };
  return { state: "idle", task: null };
}

/**
 * The state to draw on a bot's tile. BotAvatar's "waiting" corner marker is always the firm's colour (warn), so a
 * wait on the client gets no marker rather than a wrong one; the words beside the tile say whose move it is.
 */
export function avatarState(live: BotLiveState): BotState | undefined {
  if (live.state === "waiting" && live.waitsOn === "client") return undefined;
  return live.state;
}

/**
 * The state in words. This page is read by the firm's accountant, so their own move is "Waiting on you", the phrase the
 * workflow pages use; the task status beside it says "Needs your review".
 */
export function stateWords(live: BotLiveState): string {
  switch (live.state) {
    case "working":
      return "Working";
    case "paused":
      return "Paused";
    case "blocked":
      return "Blocked";
    case "waiting":
      return live.waitsOn === "client" ? "Waiting on client" : "Waiting on you";
    default:
      return "Idle";
  }
}

/** The state as a marker plus words, coloured by whose move it is (the same words the fleet diagram uses). */
export function BotStateText({ live, className }: { live: BotLiveState; className?: string }) {
  const tone =
    live.state === "working"
      ? "teal"
      : live.state === "blocked"
        ? "rose"
        : live.state === "waiting"
          ? live.waitsOn === "client"
            ? "blue"
            : "amber"
          : "slate";
  const ink =
    live.state === "blocked"
      ? "text-danger-fg"
      : live.state === "waiting"
        ? live.waitsOn === "client"
          ? "text-info-fg"
          : "text-warn-fg"
        : live.state === "working"
          ? "text-ink"
          : "text-ink-3";
  return (
    <StatusText tone={tone} pulse={live.state === "working"} className={cn(ink, className)}>
      {stateWords(live)}
    </StatusText>
  );
}
