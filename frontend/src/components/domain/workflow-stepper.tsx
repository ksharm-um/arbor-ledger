"use client";

import { Check } from "lucide-react";
import { StatusMark, type StatusMarkStatus } from "@/components/vendor/reactbits/StatusMark";
import { BOTS, isBotId } from "@/lib/bots";
import { dateTime, readableText, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { WorkflowStep } from "@/lib/types";
import { BotAvatar } from "./actors";

type Viewer = "client" | "employee";

function actorName(actor: string, viewer?: Viewer): string {
  if (isBotId(actor)) return BOTS[actor].name;
  if (actor === "client") return viewer === "client" ? "You" : "Client";
  if (actor === "employee") return viewer === "employee" ? "You" : "Accountant";
  if (actor === "system") return "System";
  return titleCase(actor);
}

function waitingText(step: WorkflowStep, viewer?: Viewer): string {
  if (step.waiting_on === "client") return viewer === "client" ? "Waiting on you" : "Waiting on client";
  if (step.waiting_on === "employee") return viewer === "employee" ? "Waiting on you" : "Waiting on accountant";
  return "Waiting";
}

/**
 * The step the workflow is "on": the first active one (or the one where it failed, or where a person rejected or
 * cancelled it), else the first pending one, else -1 (all finished).
 */
function currentIndex(steps: WorkflowStep[]): number {
  const active = steps.findIndex(
    (s) =>
      s.status === "running" ||
      s.status === "waiting" ||
      s.status === "blocked" ||
      s.status === "failed" ||
      s.status === "rejected" ||
      s.status === "cancelled",
  );
  if (active >= 0) return active;
  return steps.findIndex((s) => s.status === "pending");
}

/** What the step is doing, in words, coloured by whose move it is. Done and pending steps say nothing. */
function statusText(step: WorkflowStep, viewer?: Viewer): { text: string; className: string } | null {
  switch (step.status) {
    case "running":
      return { text: "Working now", className: "text-accent-fg" };
    case "waiting":
      return {
        text: waitingText(step, viewer),
        className: step.waiting_on === "client" ? "text-info-fg" : "text-warn-fg",
      };
    case "blocked":
      return { text: "Blocked", className: "text-danger-fg" };
    case "failed":
      return { text: "Failed", className: "text-danger-fg" };
    // a person stopped the workflow here: finished, nobody's move, so neutral ink (the summary says who and why)
    case "rejected":
      return { text: viewer === "client" ? "Declined" : "Rejected", className: "text-ink-2" };
    case "cancelled":
      return { text: "Cancelled", className: "text-ink-2" };
    case "skipped":
      return { text: "Skipped", className: "text-ink-3" };
    default:
      return null;
  }
}

/** Step status -> the React Bits status glyph. Waiting takes the colour of the person it waits on. */
function markStatus(step: WorkflowStep): StatusMarkStatus {
  switch (step.status) {
    case "done":
      return "done";
    case "running":
      return "running";
    case "waiting":
      return step.waiting_on === "client" ? "waiting-client" : "waiting-employee";
    case "blocked":
      return "blocked";
    case "failed":
      return "failed";
    case "skipped":
    case "rejected":
    case "cancelled":
      return "cancelled";
    default:
      return "pending";
  }
}

/** Fill of one cell in the compact row. Colour only on the step somebody (or a bot) has right now. */
function cellClass(step: WorkflowStep, isCurrent: boolean): string {
  switch (step.status) {
    case "done":
      return "bg-ink-3";
    case "running":
      return "animate-pulse bg-accent";
    case "waiting":
      return step.waiting_on === "client" ? "bg-info" : "bg-warn";
    case "blocked":
    case "failed":
      return "bg-danger";
    // where a person stopped it: a strong neutral, never the blocked red
    case "rejected":
    case "cancelled":
      return "bg-ink-2";
    default:
      return isCurrent ? "bg-ink-4" : "bg-line-2";
  }
}

function CompactStepper({ steps, viewer, className }: { steps: WorkflowStep[]; viewer?: Viewer; className?: string }) {
  const n = steps.length;
  const idx = currentIndex(steps);
  const current = idx >= 0 ? steps[idx] : null;
  const status = current ? statusText(current, viewer) : null;
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1", className)}>
      <ol className="flex shrink-0 items-center gap-[3px]" aria-label="Workflow progress">
        {steps.map((step, i) => {
          // the same words the rail shows ("Waiting on you", "Declined"), else the status itself ("Done", "Pending")
          const words = statusText(step, viewer)?.text ?? titleCase(step.status);
          return (
            <li key={step.key || i} title={`${i + 1}. ${step.label} · ${words}`} className="relative flex">
              {/* the cell is its own element, so the words for screen readers never sit on a coloured fill */}
              <span aria-hidden="true" className={cn("h-1.5 w-3.5 rounded-[2px]", cellClass(step, i === idx))} />
              <span className="sr-only">
                {step.label}: {words}
              </span>
            </li>
          );
        })}
      </ol>
      {current ? (
        <span className="min-w-0 truncate text-xs leading-5 text-ink-3">
          <span className="tabular-nums">
            Step {idx + 1} of {n}
          </span>
          <span className="text-ink-4"> · </span>
          <span className="font-medium text-ink-2">{current.label}</span>
          {status && current.status !== "running" ? <span className={cn("ml-1.5 font-medium", status.className)}>{status.text}</span> : null}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs leading-5 text-ink-3">
          <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          <span className="tabular-nums">
            {n} of {n}
          </span>
          <span className="text-ink-4">·</span>
          <span className="font-medium text-ink-2">Complete</span>
        </span>
      )}
    </div>
  );
}

/* The light that travels the connector into the step a bot is working on. It crosses, rests, and crosses again. */
const TRAVEL =
  "@keyframes wfs-travel-x{0%{transform:translateX(-100%)}70%,100%{transform:translateX(250%)}}" +
  "@keyframes wfs-travel-y{0%{transform:translateY(-100%)}70%,100%{transform:translateY(250%)}}";

/**
 * The workflow rail. Full mode: one status mark per step with its label, actor and summary, joined by hairlines
 * (solid where the work has already been). It is horizontal when its container is at least 48rem wide and a vertical
 * list otherwise. Compact mode: one line of cells plus "Step 4 of 8 · Review".
 */
export function WorkflowStepper({
  steps,
  compact = false,
  viewer,
  className,
}: {
  steps: WorkflowStep[];
  compact?: boolean;
  /** optional: says "You" / "Waiting on you" for the reader's own steps */
  viewer?: Viewer;
  className?: string;
}) {
  if (!steps || steps.length === 0) {
    return <p className={cn("text-xs leading-5 text-ink-3", className)}>No steps planned yet.</p>;
  }
  if (compact) return <CompactStepper steps={steps} viewer={viewer} className={className} />;

  const n = steps.length;
  const idx = currentIndex(steps);
  return (
    <div className={cn("@container", className)}>
      <style href="arbor-workflow-stepper" precedence="default">
        {TRAVEL}
      </style>
      <ol className="flex flex-col @3xl:grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {steps.map((step, i) => {
          const status = statusText(step, viewer);
          const reached = step.status !== "pending";
          const isCurrent = i === idx;
          const quiet = !reached || step.status === "skipped";
          const when = step.finished_at ?? step.started_at;
          const last = i === n - 1;
          // the hairline after this step: solid once the work has passed through it
          const travelled = step.status === "done";
          // a bot is working on the next step: the hairline into it carries a light
          const lit = !last && steps[i + 1].status === "running";
          const line = travelled ? "border-ink-4" : "border-dashed border-line-2";
          return (
            <li key={step.key || i} aria-current={isCurrent ? "step" : undefined} className="flex gap-3 @3xl:flex-col @3xl:gap-2.5">
              <div className="flex shrink-0 flex-col items-center @3xl:flex-row @3xl:gap-1.5 @3xl:pr-1.5">
                <span aria-hidden="true" className="flex size-[18px] shrink-0 items-center justify-center text-ink-3">
                  <StatusMark status={markStatus(step)} size={18} doneColor="var(--ink-3)" />
                </span>
                {last ? null : (
                  <>
                    {/* vertical connector (narrow) */}
                    <span aria-hidden="true" className="relative my-1 w-px flex-1 overflow-hidden @3xl:hidden">
                      <span className={cn("absolute inset-0 border-l", line)} />
                      {lit ? (
                        <span className="absolute inset-x-0 top-0 h-2/5 bg-linear-to-b from-transparent via-accent to-transparent motion-safe:animate-[wfs-travel-y_3.6s_linear_infinite] motion-reduce:hidden" />
                      ) : null}
                    </span>
                    {/* horizontal connector (wide) */}
                    <span aria-hidden="true" className="relative hidden h-px flex-1 overflow-hidden @3xl:block">
                      <span className={cn("absolute inset-0 border-t", line)} />
                      {lit ? (
                        <span className="absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-transparent via-accent to-transparent motion-safe:animate-[wfs-travel-x_3.6s_linear_infinite] motion-reduce:hidden" />
                      ) : null}
                    </span>
                  </>
                )}
              </div>

              <div className={cn("min-w-0 flex-1 @3xl:flex-none @3xl:pb-0 @3xl:pr-4", last ? "pb-0" : "pb-5")}>
                <div className="relative flex flex-wrap items-baseline gap-x-2 @3xl:block">
                  <p
                    className={cn(
                      "text-[0.8125rem] leading-[1.125rem]",
                      isCurrent ? "font-semibold text-ink" : quiet ? "text-ink-3" : "font-medium text-ink-2",
                    )}
                    title={when ? `${step.finished_at ? "Finished" : "Started"} ${dateTime(when)}` : undefined}
                  >
                    {step.label}
                  </p>
                  {status ? (
                    <p className={cn("text-xs font-medium leading-[1.125rem]", status.className)}>{status.text}</p>
                  ) : (
                    <span className="sr-only">{titleCase(step.status)}</span>
                  )}
                </div>
                <p className={cn("mt-1 flex items-start gap-1.5 text-xs leading-4", quiet ? "text-ink-3" : "text-ink-2")}>
                  {/* the name follows in text (and may read "You"), so the tile is not read out as well */}
                  <span aria-hidden="true" className="inline-flex shrink-0">
                    <BotAvatar bot={step.actor} size="xs" className={quiet ? "opacity-60" : undefined} />
                  </span>
                  <span className="min-w-0 truncate @3xl:whitespace-normal @3xl:break-words">{actorName(step.actor, viewer)}</span>
                </p>
                {step.summary ? (
                  <p className="mt-1 text-xs leading-[1.125rem] text-ink-3 @3xl:line-clamp-4" title={readableText(step.summary)}>
                    {readableText(step.summary)}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
