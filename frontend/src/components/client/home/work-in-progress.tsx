"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Upload } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { StatusChip, WorkflowStepper } from "@/components/domain";
import { money, readableText, timeAgo } from "@/lib/format";
import type { Workflow } from "@/lib/types";

/** A month-end close works on the books, not on a document: it has nothing to open on the Documents page. */
export function isCloseWorkflow(wf: Pick<Workflow, "type" | "subject_type">): boolean {
  return wf.subject_type === "close" || wf.type === "month_end_close";
}

/** Where a piece of work opens: its document on Documents, or for a close the month-end close card on Finances. */
export function workflowHref(wf: Pick<Workflow, "id" | "type" | "subject_type">): string {
  return isCloseWorkflow(wf) ? "/client/finances#overview" : `/client/documents#${encodeURIComponent(wf.id)}`;
}

/**
 * One piece of work: what it is, its status in the client's words, and the one-line rail of its steps. The row links
 * to where the work can be followed, except in a read-only preview.
 */
function WorkflowRow({ wf, readOnly }: { wf: Workflow; readOnly: boolean }) {
  const title = readableText(wf.title);
  const body = (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 flex-[1_1_14rem]">
          <p className="truncate text-sm font-medium leading-5 text-ink" title={title}>
            {title}
          </p>
          <p className="mt-0.5 text-xs leading-5 text-ink-3">
            {wf.type_label} · updated {timeAgo(wf.updated_at)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {wf.amount !== null && wf.amount !== undefined ? (
            <span className="font-mono text-[0.8125rem] tabular-nums tracking-[-0.02em] text-ink">{money(wf.amount)}</span>
          ) : null}
          <StatusChip kind="workflow" status={wf.status} viewer="client" />
        </div>
      </div>
      <WorkflowStepper steps={wf.steps} compact viewer="client" className="mt-2" />
    </div>
  );
  if (readOnly) return <li className="py-3.5">{body}</li>;
  return (
    <li>
      <Link
        href={workflowHref(wf)}
        className="group -mx-3 flex items-center gap-3 rounded-[var(--r-ctl)] px-3 py-3.5 transition-colors hover:bg-hover focus-visible:-outline-offset-2"
      >
        {body}
        <ChevronRight className="size-4 shrink-0 text-ink-4 transition-colors group-hover:text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}

/** "Work in progress": every workflow the firm is running for this client, each a link to where it can be followed. */
export function WorkInProgress({
  workflows,
  readOnly = false,
}: {
  workflows: Workflow[];
  /** a read-only preview (the employee portal's view of the client's Home): no links or buttons */
  readOnly?: boolean;
}) {
  return (
    <Section
      title="Work in progress"
      count={workflows.length}
      description="Work our team is doing for you right now"
      contentClassName={workflows.length === 0 ? "pt-1.5" : "pt-0"}
      action={
        readOnly ? undefined : (
          <LinkButton href="/client/documents" size="sm" variant="ghost" iconRight={<ArrowRight />} className="-mr-2.5">
            All documents
          </LinkButton>
        )
      }
    >
      {workflows.length === 0 ? (
        <EmptyLine
          action={
            readOnly ? undefined : (
              <LinkButton href="/client/documents" size="sm" variant="secondary" icon={<Upload />}>
                Upload a document
              </LinkButton>
            )
          }
        >
          Nothing in progress. Upload a bill or receipt and you can follow it here, step by step, until it is paid and booked.
        </EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {workflows.map((wf) => (
            <WorkflowRow key={wf.id} wf={wf} readOnly={readOnly} />
          ))}
        </ul>
      )}
    </Section>
  );
}
