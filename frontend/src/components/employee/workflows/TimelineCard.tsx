"use client";

import { useMemo, useState } from "react";
import { ActivityFeed, ActorChip } from "@/components/domain";
import { Section, ToolCall } from "@/components/fx";
import { Button } from "@/components/ui";
import { cn, dateTime, readableText, timeAgo, toDate } from "@/lib/format";
import type { ActivityEvent, EventKind } from "@/lib/types";
import { SECTION_IDS } from "./parts";

type FilterId = "all" | "handoffs" | "tools" | "guardrails" | "decisions" | "webhooks";

const FILTERS: { id: FilterId; label: string; kinds: EventKind[] | null; empty: string }[] = [
  { id: "all", label: "All", kinds: null, empty: "Nothing has happened on this workflow yet." },
  { id: "handoffs", label: "Handoffs", kinds: ["handoff"], empty: "No bot has handed this work to another bot yet." },
  { id: "tools", label: "Tools", kinds: ["tool_call"], empty: "No controlled tool has been called yet." },
  { id: "guardrails", label: "Guardrails", kinds: ["guardrail"], empty: "No guardrail verdict has been recorded yet." },
  { id: "decisions", label: "Decisions", kinds: ["approval", "decision"], empty: "No decision has been requested or made yet." },
  { id: "webhooks", label: "Webhooks", kinds: ["webhook"], empty: "No webhook has fired for this workflow." },
];

const PAGE = 15;

const time = (event: ActivityEvent) => toDate(event.ts)?.getTime() ?? 0;

/** The controlled tool calls, newest first: one chip per call, the bot that made it and what it was for. */
function ToolCalls({ events, limit, emptyText }: { events: ActivityEvent[]; limit?: number; emptyText: string }) {
  const rows = useMemo(() => {
    const sorted = [...events].sort((a, b) => time(b) - time(a));
    return limit ? sorted.slice(0, limit) : sorted;
  }, [events, limit]);
  if (rows.length === 0) return <p className="text-[0.8125rem] leading-5 text-ink-3">{emptyText}</p>;
  return (
    <ol className="divide-y divide-line border-y border-line">
      {rows.map((event) => (
        <li key={event.id} className="py-2.5">
          <div className="flex items-center justify-between gap-3">
            <ToolCall name={event.tool ?? event.title} className="min-w-0" />
            <time dateTime={event.ts} title={dateTime(event.ts)} className="shrink-0 font-mono text-[0.6875rem] tabular-nums text-ink-3">
              {timeAgo(event.ts)}
            </time>
          </div>
          <div className="mt-1.5 flex min-w-0 items-center gap-2 text-xs leading-[1.125rem] text-ink-3">
            <ActorChip actor={event.actor} actorType={event.actor_type} label={event.actor_label || undefined} className="shrink-0 text-ink-3" />
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <span className="min-w-0 truncate" title={readableText(event.detail || event.title)}>
              <span className="sr-only">Tool call: </span>
              {readableText(event.title)}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The audit trail of one workflow: who did what, with which tool, under which guardrail, and who it went to next. */
export function TimelineCard({ events }: { events: ActivityEvent[] }) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [expanded, setExpanded] = useState(false);

  const counts = useMemo(() => {
    const result = {} as Record<FilterId, number>;
    for (const item of FILTERS) {
      result[item.id] = item.kinds ? events.filter((event) => item.kinds?.includes(event.kind)).length : events.length;
    }
    return result;
  }, [events]);

  const active = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const visible = useMemo(
    () => (active.kinds ? events.filter((event) => active.kinds?.includes(event.kind)) : events),
    [events, active],
  );
  const hidden = Math.max(0, visible.length - PAGE);

  return (
    <Section
      id={SECTION_IDS.timeline}
      title="Timeline"
      count={events.length}
      description={`Audit ${events.length === 1 ? "event" : "events"}, newest first`}
      contentClassName="pt-3"
    >
      <div role="group" aria-label="Filter the timeline" className="-mx-1 mb-4 flex flex-wrap gap-1">
        {FILTERS.map((item) => {
          const selected = item.id === filter;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setFilter(item.id);
                setExpanded(false);
              }}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-[var(--r-ctl)] px-2 text-xs font-medium transition-colors",
                selected ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-ink-3 hover:bg-hover hover:text-ink",
              )}
            >
              {item.label}
              <span className={cn("font-mono text-[0.6875rem] tabular-nums", selected ? "text-ink-2" : "text-ink-3")}>{counts[item.id]}</span>
            </button>
          );
        })}
      </div>
      {filter === "tools" ? (
        <ToolCalls events={visible} limit={expanded ? undefined : PAGE} emptyText={active.empty} />
      ) : (
        <ActivityFeed events={visible} limit={expanded ? undefined : PAGE} emptyText={active.empty} />
      )}
      {hidden > 0 ? (
        <div className="mt-3">
          <Button variant="ghost" size="sm" block aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
            {expanded ? "Show the latest only" : `Show ${hidden} earlier ${hidden === 1 ? "event" : "events"}`}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
