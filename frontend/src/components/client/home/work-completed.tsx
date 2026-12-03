"use client";

import { useMemo } from "react";
import { Figure, Section } from "@/components/fx";
import { Stat } from "@/components/ui";
import { ActivityFeed } from "@/components/domain";
import { pct, readableText } from "@/lib/format";
import type { ActivityEvent, ClientHome, Workflow } from "@/lib/types";
import { NumberStrip, stripCell } from "./number-strip";
import { isCloseWorkflow } from "./work-in-progress";

/** Whole numbers grouped, at most one decimal; a missing value prints a dim dash. */
const count = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
/** "1.3h": hours saved read the same here as everywhere else in the product. */
const hours = (n: number) => `${count(n)}h`;
const share = (n: number) => pct(n, 0);

/** A reference id closing a title: "Paid Sunrise Bakehouse Wholesale $1,846.59 (ACH-20261127-0071)", "(SIM-ACH-1A2B3C4D)". */
const TRAILING_REFERENCE = /\s*\([A-Z]+(?:-[A-Z0-9]+)+\)\s*$/;
/** The demo's own bookkeeping in a detail line: "Simulated settlement - no real money moved.", "Mock bank feed." */
const DEMO_NOTE = /\s*\b(?:Simulated (?:settlement|payment|connection)|Mock bank feed)\b[^.]*\.?/g;

/**
 * Work with no document to open: the close that is running, and any close whose events name their close period
 * (the "books are closed" event does, and it comes after every other event of that close).
 */
function closeWorkflowIds(events: ActivityEvent[], workflows: Workflow[]): ReadonlySet<string> {
  const ids = new Set(workflows.filter(isCloseWorkflow).map((wf) => wf.id));
  for (const event of events) {
    if (event.workflow_id && (event.evidence_refs ?? []).some((ref) => ref.startsWith("CLOSE-"))) ids.add(event.workflow_id);
  }
  return ids;
}

/**
 * The business owner's version of an event: what happened and who did it. The firm's plumbing stays in the employee
 * portal: no tool-call chips, no guardrail class tiles, no payment reference in the sentence, no demo notes. The
 * workflow reference stays as quiet mono text linked to its document, unless the work has no document to open.
 * Dates in the sentence read the interface's way: "due 2026-12-13" -> "due Dec 13". The sentence is the client's
 * wording of the event where it has one ("You authorized …"): the client API already sends it as the title, and a
 * preview fed by the firm's API carries it as `client_title`.
 */
function forClient(event: ActivityEvent, noDocument: ReadonlySet<string>): ActivityEvent {
  const title = event.client_title || event.title;
  return {
    ...event,
    title: readableText(title.replace(TRAILING_REFERENCE, "")),
    detail: readableText((event.detail ?? "").replace(DEMO_NOTE, "").trim()),
    tool: null,
    verdict: null,
    workflow_id: event.workflow_id && !noDocument.has(event.workflow_id) ? event.workflow_id : null,
  };
}

/** "Work completed for you": four 30-day numbers over the client-safe timeline of what bots and people did. */
export function WorkCompleted({
  events,
  stats,
  workflows = [],
  readOnly = false,
}: {
  events: ActivityEvent[];
  stats: ClientHome["stats"];
  /** the work in progress, to tell a running close (no document) from work that has one */
  workflows?: Workflow[];
  /** a read-only preview (the employee portal's view of the client's Home): the references are not links */
  readOnly?: boolean;
}) {
  const feed = useMemo(() => {
    const all = events ?? [];
    const noDocument = closeWorkflowIds(all, workflows);
    return all.map((event) => forClient(event, noDocument));
  }, [events, workflows]);

  return (
    <Section title="Work completed for you" description="What your accounting team and its AI assistants handled in the last 30 days">
      <NumberStrip count={4} label="The last 30 days">
        <Stat bare className={stripCell(4, 0)} label="Documents processed" value={<Figure value={stats.documents_processed_30d} format={count} />} />
        <Stat
          bare
          className={stripCell(4, 1)}
          label="Transactions categorized"
          value={<Figure value={stats.transactions_categorized_30d} format={count} />}
        />
        <Stat bare className={stripCell(4, 2)} label="Hours saved" value={<Figure value={stats.hours_saved_30d} format={hours} />} />
        <Stat bare className={stripCell(4, 3)} label="Handled automatically" value={<Figure value={stats.auto_rate} format={share} />} />
      </NumberStrip>
      <ActivityFeed
        className="mt-6"
        events={feed}
        compact
        limit={10}
        linkWorkflows={readOnly ? null : "client"}
        emptyText="Nothing to report yet. As soon as we process something for you it shows up here."
      />
    </Section>
  );
}
