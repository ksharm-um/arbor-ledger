"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
// the files, not the fx barrel: fx imports domain, so the barrel would be an import cycle
import { ToolCall } from "@/components/fx/agent";
import { RefText } from "@/components/fx/layout";
import { usePrefersReducedMotion } from "@/components/vendor/magicui/_shared";
import { dateFull, dateLong, dateShort, demoNow, readableText, timeAgo, timeOnly, toDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityEvent, EventKind, GuardrailClass } from "@/lib/types";
import { ActorChip } from "./actors";
import { GuardrailBadge } from "./chips";

/** Read out before each title, so the kind of event does not depend on anything visual. */
const KIND_LABEL: Record<EventKind, string> = {
  handoff: "Handoff",
  tool_call: "Tool call",
  guardrail: "Guardrail",
  approval: "Approval requested",
  decision: "Decision",
  webhook: "Webhook",
  message: "Message",
  learning: "Learning",
  system: "System",
  upload: "Upload",
  payment: "Payment",
  status: "Status",
};

/** A node takes a colour only where a person had to decide (class B the firm, class C the client) or work was blocked (D). */
const GATE_NODE: Partial<Record<GuardrailClass, string>> = {
  B: "bg-warn",
  C: "bg-info",
  D: "bg-danger",
};

const REF = "ui-mono text-xs";

function fullTimestamp(ts: string): string {
  return toDate(ts) ? `${dateFull(ts)} ${timeOnly(ts)}` : ts;
}

/** "just now", "12m ago", "4d ago", then a date. The compact gutter is narrow, so its dates drop the year (the tooltip has it). */
function relativeTime(ts: string, compact: boolean): string {
  const d = toDate(ts);
  if (!d) return timeAgo(ts);
  const seconds = (demoNow().getTime() - d.getTime()) / 1000;
  if (seconds < 0 && seconds > -90) return "just now"; // the server clock is a moment ahead of this one
  if (seconds < 0 || seconds >= 86_400 * 14) return compact ? dateShort(ts) : dateLong(ts);
  return timeAgo(ts);
}

function workflowHref(portal: "employee" | "client", id: string): string {
  return portal === "employee" ? `/employee/workflows/${encodeURIComponent(id)}` : `/client/documents#${encodeURIComponent(id)}`;
}

const NONE: ReadonlySet<string> = new Set<string>();

function latest(events: ActivityEvent[]): number {
  let max = 0;
  for (const e of events) max = Math.max(max, toDate(e.ts)?.getTime() ?? 0);
  return max;
}

/**
 * The ids of events that arrived while the feed was on screen, so only those rows animate in.
 * The first list never counts, and neither does a list that is swapped for another one (a filter, another client):
 * an arrival is at most three events, each newer than everything seen so far.
 */
function useArrivals(events: ActivityEvent[]): ReadonlySet<string> {
  const [track, setTrack] = useState<{ seen: ReadonlySet<string>; newest: number; fresh: ReadonlySet<string> }>(() => ({
    seen: new Set(events.map((e) => e.id)),
    newest: latest(events),
    fresh: NONE,
  }));

  const unseen = events.filter((e) => !track.seen.has(e.id));
  if (unseen.length > 0) {
    const arrived = track.seen.size > 0 && unseen.length <= 3 && unseen.every((e) => (toDate(e.ts)?.getTime() ?? 0) >= track.newest);
    const seen = new Set(track.seen);
    for (const e of unseen) seen.add(e.id);
    setTrack({ seen, newest: Math.max(track.newest, latest(unseen)), fresh: arrived ? new Set(unseen.map((e) => e.id)) : NONE });
  }

  // once the entrance has played, a row that is unmounted and shown again (a filter, "show earlier") must not replay it
  const { fresh } = track;
  useEffect(() => {
    if (fresh.size === 0) return;
    const timer = window.setTimeout(() => setTrack((t) => (t.fresh === fresh ? { ...t, fresh: NONE } : t)), 1200);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  return fresh;
}

/**
 * One row of the timeline. A row that arrives while the feed is on screen grows in with a short spring
 * (after Magic UI's animated list: https://magicui.design/docs/components/animated-list); every other row is a plain <li>.
 */
function FeedRow({ arrived, className, children }: { arrived: boolean; className: string; children: ReactNode }) {
  // decided once, when the row mounts: later renders must not swap the element type
  const [enter] = useState(arrived);
  const reducedMotion = usePrefersReducedMotion();
  if (enter && !reducedMotion) {
    return (
      <motion.li
        className={className}
        initial={{ height: 0, opacity: 0, overflow: "hidden" }}
        animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
        transition={{ type: "spring", stiffness: 350, damping: 40 }}
      >
        {children}
      </motion.li>
    );
  }
  return <li className={className}>{children}</li>;
}

/**
 * Audit trail / bot handoff timeline, newest first: a time gutter, a thin rail with a node per event, who acted,
 * one sentence, and one quiet line of detail and references.
 */
export function ActivityFeed({
  events,
  showClient = false,
  compact = false,
  emptyText,
  limit,
  linkWorkflows = null,
  onWorkflowClick,
  className,
}: {
  events: ActivityEvent[];
  showClient?: boolean;
  compact?: boolean;
  emptyText?: string;
  limit?: number;
  /** "employee" -> /employee/workflows/{id} · "client" -> /client/documents#{id} */
  linkWorkflows?: "employee" | "client" | null;
  /** optional: open the workflow in place (drawer) instead of navigating; takes priority over linkWorkflows */
  onWorkflowClick?: (workflowId: string) => void;
  className?: string;
}) {
  const all = useMemo(() => events ?? [], [events]);
  const rows = useMemo(() => {
    const sorted = [...all].sort((a, b) => {
      const ta = toDate(a.ts)?.getTime() ?? 0;
      const tb = toDate(b.ts)?.getTime() ?? 0;
      return tb - ta;
    });
    return limit && limit > 0 ? sorted.slice(0, limit) : sorted;
  }, [all, limit]);
  const arrivals = useArrivals(all);

  if (rows.length === 0) {
    return <p className={cn("text-[0.8125rem] leading-5 text-ink-3", className)}>{emptyText ?? "No activity yet."}</p>;
  }

  return (
    <ol className={cn("flex flex-col", className)}>
      {rows.map((e, index) => {
        const first = index === 0;
        const last = index === rows.length - 1;
        const gate = e.verdict ? GATE_NODE[e.verdict] : undefined;
        const isHandoff = e.kind === "handoff" && !!e.to_bot;
        const refs = compact ? [] : (e.evidence_refs ?? []);
        const hasLink = !!e.workflow_id && (!!linkWorkflows || !!onWorkflowClick);
        const client = showClient && e.client_name ? e.client_name : null;
        // the API writes its dates as ISO ("2026-11-24 - ACH DEBIT …", "…due 2026-12-13"): read them the way every
        // other date in the interface reads ("Nov 24"). Ids and links below are left exactly as they are.
        const title = readableText(e.title);
        const detail = readableText(e.detail);

        // the quiet line, part one: which client, and the detail sentence
        const context =
          client || detail ? (
            <>
              {client ? <span className="text-ink-2">{client}</span> : null}
              {client && detail ? <span className="text-ink-4"> · </span> : null}
              {detail}
            </>
          ) : null;

        // part two: the tool that was called (the one fx ToolCall chip, as everywhere else) and the references, as
        // mono text. It wraps as one unit. A workflow id that opens something is a RefText: a 28px hit area around
        // the id without moving the words beside it.
        const references =
          e.tool || hasLink || refs.length > 0 ? (
            <span className={cn("inline-flex min-h-[1.125rem] max-w-full flex-wrap items-center gap-x-2.5 gap-y-1", !compact && "align-top")}>
              {e.tool ? <ToolCall name={e.tool} className="max-w-full" /> : null}
              {e.workflow_id && onWorkflowClick ? (
                <RefText onClick={() => onWorkflowClick(e.workflow_id as string)} title="Open workflow">
                  <span className="sr-only">Open workflow for {title}, </span>{e.workflow_id}
                </RefText>
              ) : e.workflow_id && linkWorkflows ? (
                <RefText href={workflowHref(linkWorkflows, e.workflow_id)} title="Open workflow">
                  <span className="sr-only">Open workflow for {title}, </span>{e.workflow_id}
                </RefText>
              ) : null}
              {refs.slice(0, 4).map((ref) => (
                <span key={ref} className={REF} title="Evidence reference">
                  {ref}
                </span>
              ))}
              {refs.length > 4 ? <span>+{refs.length - 4} more</span> : null}
            </span>
          ) : null;

        return (
          <FeedRow
            key={e.id}
            arrived={arrivals.has(e.id)}
            className={cn("grid", compact ? "grid-cols-[3.25rem_1rem_minmax(0,1fr)]" : "grid-cols-[4.75rem_1rem_minmax(0,1fr)]")}
          >
            <time
              dateTime={e.ts}
              title={fullTimestamp(e.ts)}
              className="whitespace-nowrap text-[0.6875rem] leading-[1.125rem] tabular-nums text-ink-3"
            >
              {relativeTime(e.ts, compact)}
            </time>

            {/* the rail: a hairline with a gap around each node */}
            <span aria-hidden="true" className="relative flex justify-center">
              {first ? null : <span className="absolute top-0 h-0.5 w-px bg-line-2" />}
              <span className={gate ? cn("mt-[5px] size-2 rounded-[2.5px]", gate) : "mt-1.5 size-1.5 rounded-full bg-ink-4"} />
              {last ? null : <span className="absolute bottom-0 top-4 w-px bg-line-2" />}
            </span>

            <div className={cn("min-w-0", last ? "pb-0" : compact ? "pb-3" : "pb-4")}>
              {/* who, and the guardrail class when a person had to decide or work was blocked */}
              <div className="relative flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <ActorChip
                  actor={e.actor}
                  actorType={e.actor_type}
                  label={e.actor_label || undefined}
                  className="font-normal leading-[1.125rem] text-ink-3"
                />
                {isHandoff && e.to_bot ? (
                  // one unit, so the arrow moves to the next line together with the bot it points at
                  <span className="inline-flex min-w-0 max-w-full items-center gap-2">
                    <ArrowRight className="size-3 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
                    <span className="sr-only">hands off to</span>
                    <ActorChip actor={e.to_bot} actorType="bot" className="font-normal leading-[1.125rem] text-ink-3" />
                  </span>
                ) : null}
                {e.verdict ? <GuardrailBadge klass={e.verdict} compact={compact} className="text-xs leading-[1.125rem] text-ink-3" /> : null}
              </div>

              {/* compact: up to two lines, so a payee and an amount at the end of the sentence survive a narrow column */}
              <p
                className={cn("relative mt-0.5 font-medium text-ink", compact ? "line-clamp-2 text-[0.8125rem] leading-5" : "text-sm leading-5")}
                title={compact ? title : undefined}
              >
                <span className="sr-only">{KIND_LABEL[e.kind] ?? KIND_LABEL.status}: </span>
                {title}
              </p>

              {/* one quiet line. Normal: it flows as text and the references follow it. Compact: the sentence is cut to one line. */}
              {context || references ? (
                compact ? (
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-[1.125rem] text-ink-3">
                    {context ? (
                      <span className="max-w-full truncate" title={detail || undefined}>
                        {context}
                      </span>
                    ) : null}
                    {references}
                  </div>
                ) : (
                  <p className="mt-0.5 text-xs leading-[1.125rem] text-ink-3">
                    {context ? <span className={cn("whitespace-pre-line", references && "mr-2.5")}>{context}</span> : null}
                    {references}
                  </p>
                )
              ) : null}
            </div>
          </FeedRow>
        );
      })}
    </ol>
  );
}
