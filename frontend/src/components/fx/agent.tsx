"use client";

/**
 * Bots at work, in four small parts:
 *
 *   ToolCall    one bot tool call as a mono chip (React Bits CallChip while it runs, plain markup once settled)
 *   Thinking    the "thinking" line: a soft shimmer and a clock, folding to a one-line result (React Bits ThoughtLine)
 *   WorkingRow  "a bot is working on this": tile, what it is doing, a live stopwatch (React Bits LatticeLoader)
 *   WhoseMove   marker + words: whose move it is
 *
 * Usage reference: docs/FRONTEND_FX_AGENTIC.md
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, X } from "lucide-react";
// the file, not the barrel: the domain barrel imports this file (ActivityFeed draws its tool calls with ToolCall)
import { BotAvatar } from "@/components/domain/actors";
import { CallChip } from "@/components/vendor/reactbits/CallChip";
import { LatticeLoader } from "@/components/vendor/reactbits/LatticeLoader";
import { ThoughtLine } from "@/components/vendor/reactbits/ThoughtLine";
import { demoNow } from "@/lib/format";
import type { BotId } from "@/lib/types";
import { cn } from "@/lib/utils";

// ───────────────────────────── ToolCall ─────────────────────────────
export interface ToolCallProps {
  /** the tool, e.g. "review_proposal" */
  name: string;
  /** "running" shows the wipe and a live timer; "ok" (default) and "failed" are the settled forms */
  state?: "running" | "ok" | "failed";
  /**
   * reported duration of a settled call. Left out, a chip that ran on screen keeps the time it measured (also when
   * the call fails); one that mounts settled shows no time.
   */
  durationMs?: number | null;
  className?: string;
}

/** Height of the chip in px. The settled markup below repeats what CallChip derives from it (11px type, 8px padding). */
const CHIP_SIZE = 24;
const CHIP =
  "relative box-border inline-flex h-6 max-w-full items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-well px-2 align-middle font-mono text-[11px] leading-none tracking-[-0.01em] text-ink-2";

/** Same wording as the running chip's own timer, so a feed of chips reads in one unit. */
const chipTime = (ms: number) => (ms < 10000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

/**
 * One bot tool call. A feed can hold dozens: settled chips are plain markup with no timers or live region.
 * Only a chip that is running (or was while it was on screen, so its settle can play) mounts the animated CallChip.
 * A call that fails while on screen settles into the plain failed chip and keeps the time it ran for.
 */
export function ToolCall({ name, state = "ok", durationMs, className }: ToolCallProps) {
  const [ran, setRan] = useState(state === "running");
  if (state === "running" && !ran) setRan(true);

  // A call that fails while on screen drops the animated chip for the plain one: keep the time it ran for.
  const startedAt = useRef<number | null>(null);
  const [failedAfter, setFailedAfter] = useState<number | null>(null);
  useEffect(() => {
    if (state === "running") {
      startedAt.current = performance.now();
      return undefined;
    }
    const started = startedAt.current;
    startedAt.current = null;
    if (state !== "failed" || started === null) return undefined;
    const elapsed = performance.now() - started;
    const frame = requestAnimationFrame(() => setFailedAfter(elapsed));
    return () => cancelAnimationFrame(frame);
  }, [state]);

  if (ran && state !== "failed") {
    return (
      <CallChip
        name={name}
        status={state === "running" ? "running" : "done"}
        durationMs={durationMs ?? undefined}
        size={CHIP_SIZE}
        color="var(--ink-2)"
        doneColor="var(--ink-3)"
        shake={0}
        className={cn("max-w-full align-middle", className)}
      />
    );
  }

  const failed = state === "failed";
  const ms = durationMs ?? (failed ? failedAfter : null);
  const time = ms === null ? null : chipTime(ms);
  return (
    <span className={cn(CHIP, failed ? "shadow-[inset_0_0_0_1px_var(--danger-line)]" : "shadow-[inset_0_0_0_1px_var(--line)]", className)}>
      {failed ? (
        <X className="size-[13px] shrink-0 text-danger" strokeWidth={2.2} aria-hidden="true" />
      ) : (
        <Check className="size-[13px] shrink-0 text-ink-3" strokeWidth={2.2} aria-hidden="true" />
      )}
      <span className="truncate font-medium">{name}</span>
      {/* ink-3, not a faded ink-2: at 55% opacity the time fell below 4.5:1 on the well */}
      {time ? <span className="tabular-nums text-ink-3">{time}</span> : null}
      <span className="sr-only">{failed ? (time ? `, failed after ${time}` : ", failed") : time ? `, done in ${time}` : ", done"}</span>
    </span>
  );
}

// ───────────────────────────── Thinking ─────────────────────────────
export interface ThinkingProps {
  /** what is happening, e.g. "Checking the vendor file" */
  label: string;
  /** true while the bot is at it; flip to false and the line folds to `doneLabel` */
  working: boolean;
  /** the trace so far; the last line pulses while working. With steps the line becomes a toggle */
  steps?: string[];
  /** what it says when done; the measured time follows it, e.g. "Checked 3 rules in" + "4.1s". Default "Thought for" */
  doneLabel?: string;
  /** seconds, for a stored trace that never ran on screen */
  elapsed?: number;
  className?: string;
}

/**
 * The line an assistant or bot shows while it reasons. Keep the labels short: the line does not wrap.
 * A line that mounts already finished shows no clock unless `elapsed` is given (it has nothing to measure).
 */
export function Thinking({ label, working, steps, doneLabel, elapsed, className }: ThinkingProps) {
  const [timed, setTimed] = useState(working);
  if (working && !timed) setTimed(true);
  return (
    <ThoughtLine
      label={label}
      working={working}
      steps={steps}
      doneLabel={doneLabel}
      elapsed={elapsed}
      showTimer={timed || elapsed !== undefined}
      className={cn("max-w-full text-ink-2", className)}
    />
  );
}

// ───────────────────────────── WorkingRow ─────────────────────────────
export interface WorkingRowProps {
  /** a bot id or display name: draws its tile. Left out, the loader stands in for it */
  bot?: BotId | string;
  /** what the bot is doing, e.g. "Reconciling the bank feed" */
  label: string;
  /** one quiet line under it: the subject, an id, a count */
  detail?: string;
  /** ISO timestamp the work started at: shows a live stopwatch */
  since?: string | null;
  className?: string;
}

// One clock for every row on the page. It ticks four times a second and tells React only when the second changes.
// It reads the demo clock, the same "now" the API stamps its records with.
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
let clockSecond: number | null = null;

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener);
  if (clockTimer === null) {
    clockSecond = Math.floor(demoNow().getTime() / 1000);
    clockTimer = setInterval(() => {
      const next = Math.floor(demoNow().getTime() / 1000);
      if (next === clockSecond) return;
      clockSecond = next;
      clockListeners.forEach((notify) => notify());
    }, 250);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
      clockSecond = null;
    }
  };
}
const subscribeNothing = () => () => undefined;
const readClock = () => clockSecond;
const noClock = () => null;

/** The current time in whole seconds, or null on the server, while hydrating and when `on` is false. */
function useClock(on: boolean): number | null {
  return useSyncExternalStore(on ? subscribeClock : subscribeNothing, on ? readClock : noClock, noClock);
}

/** "0:42", "12:05", "1:02:45" */
function stopwatch(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** A bot is working on this right now: its tile, what it is doing, and how long it has been at it. */
export function WorkingRow({ bot, label, detail, since, className }: WorkingRowProps) {
  const started = since ? Date.parse(since) : Number.NaN;
  const timed = Number.isFinite(started);
  const now = useClock(timed);
  const elapsed = timed && now !== null ? Math.max(0, now - Math.floor(started / 1000)) : null;
  // elapsed={0} keeps the loader from running a stopwatch of its own; a 0px font removes its (empty) label gap
  const loader = <LatticeLoader label="" showTimer={false} elapsed={0} cellSize={4} gap={2} fontSize={0} />;

  return (
    <div role="status" className={cn("flex min-w-0 items-center gap-3", className)}>
      {bot ? (
        <BotAvatar bot={bot} size="md" />
      ) : (
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center">
          {loader}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {/* relative: the sr-only text is absolutely positioned, so without it the truncation would not clip it and
            its 1px box, placed after the full label, would widen the page on a phone */}
        <p className="relative truncate text-[0.8125rem] font-medium leading-[1.125rem] text-ink">
          {label}
          <span className="sr-only">, in progress</span>
        </p>
        {detail ? <p className="mt-0.5 truncate text-xs leading-4 text-ink-3">{detail}</p> : null}
      </div>
      {bot || elapsed !== null ? (
        <span aria-hidden="true" className="flex shrink-0 items-center gap-2.5">
          {bot ? loader : null}
          {elapsed !== null ? <span className="min-w-[4ch] text-right font-mono text-xs tabular-nums leading-4 text-ink-3">{stopwatch(elapsed)}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

// ───────────────────────────── WhoseMove ─────────────────────────────
export interface WhoseMoveProps {
  /** bot = the machine has it · employee = the firm's move · client = the client's move · blocked · done */
  who: "bot" | "employee" | "client" | "blocked" | "done";
  /** the words; the defaults are "Bots working", "Needs accountant", "Waiting on client", "Blocked", "Completed" */
  label?: string;
  /** bot only: pulse the marker (work is in flight right now). Keep it to one or two per view */
  live?: boolean;
  className?: string;
}

const MOVE: Record<WhoseMoveProps["who"], { label: string; marker: string; text: string }> = {
  bot: { label: "Bots working", marker: "bg-accent", text: "text-ink-2" },
  employee: { label: "Needs accountant", marker: "bg-warn", text: "text-warn-fg" },
  client: { label: "Waiting on client", marker: "bg-info", text: "text-info-fg" },
  blocked: { label: "Blocked", marker: "bg-danger", text: "text-danger-fg" },
  done: { label: "Completed", marker: "", text: "text-ink-3" },
};

/**
 * Whose move it is, as a marker plus words. Colour appears only where somebody has to act: the words take the
 * colour of the person (or the block); a bot's turn and a finished item stay in ink.
 */
export function WhoseMove({ who, label, live = false, className }: WhoseMoveProps) {
  const move = MOVE[who] ?? MOVE.bot;
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 whitespace-nowrap align-middle text-[0.8125rem] font-medium leading-5", move.text, className)}>
      {who === "done" ? (
        <Check className="size-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      ) : (
        <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-[2px]", move.marker, live && who === "bot" && "animate-pulse-dot")} />
      )}
      <span className="truncate">{label ?? move.label}</span>
    </span>
  );
}
