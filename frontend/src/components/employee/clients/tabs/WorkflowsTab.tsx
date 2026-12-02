"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight, Workflow as WorkflowIcon } from "lucide-react";
import { Card, LinkButton, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { DriverBadge, Money, StatusChip, WorkflowStepper } from "@/components/domain";
import { dateTime, readableText, timeAgo } from "@/lib/format";
import type { Workflow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isOpenWorkflow, workflowHref } from "../../command/helpers";
import { FILTER_IN_CONTENT, FILTER_IN_HEADER, LIST_ONLY, TABLE_ONLY } from "../parts";
import { Segmented } from "../Segmented";

type WorkflowFilter = "open" | "done" | "all";

/**
 * "WF-2017 · Bill to Pay · $8,450.00 · medium risk · started by Maya Okafor". Risk is words here, not a second status
 * marker: the row has one status, in its own column. High risk is set in medium weight so it still stands out.
 */
function WorkflowMeta({ wf }: { wf: Workflow }) {
  return (
    <>
      <span className="font-mono">{wf.id}</span> · {wf.type_label}
      {wf.amount !== null && wf.amount !== undefined ? (
        <>
          {" "}
          · <Money value={wf.amount} className="font-mono text-ink-2" />
        </>
      ) : null}
      {wf.risk !== "low" ? (
        <>
          {" "}
          · <span className={cn(wf.risk === "high" && "font-medium text-ink-2")}>{wf.risk} risk</span>
        </>
      ) : null}{" "}
      · started by {wf.created_by}
    </>
  );
}

export function WorkflowsTab({ workflows }: { workflows: Workflow[] }) {
  const sorted = useMemo(() => [...workflows].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [workflows]);
  const open = sorted.filter(isOpenWorkflow);
  const done = sorted.filter((wf) => !isOpenWorkflow(wf));
  const [picked, setPicked] = useState<WorkflowFilter | null>(null);
  // default to the open work when there is some, otherwise show everything
  const filter: WorkflowFilter = picked ?? (open.length > 0 ? "open" : "all");
  const visible = filter === "open" ? open : filter === "done" ? done : sorted;

  const filterControl = (
    <Segmented<WorkflowFilter>
      label="Filter workflows"
      value={filter}
      onChange={setPicked}
      options={[
        { id: "open", label: "In progress", count: open.length },
        { id: "done", label: "Finished", count: done.length },
        { id: "all", label: "All", count: sorted.length },
      ]}
    />
  );

  return (
    <Section
      title="Workflows"
      description="Every bill-to-pay and month-end close for this client, step by step."
      action={<div className={FILTER_IN_HEADER}>{filterControl}</div>}
      contentClassName={visible.length === 0 ? "@2xl:pt-1.5" : undefined}
    >
      <div className={FILTER_IN_CONTENT}>{filterControl}</div>
      {visible.length === 0 ? (
        <EmptyLine icon={<WorkflowIcon />}>
          {workflows.length === 0
            ? "No workflows yet. A workflow starts when the client uploads a bill or when you start a month-end close."
            : "No workflows in this view. Switch the filter to see the other workflows."}
        </EmptyLine>
      ) : (
        <Card padded={false}>
          {/* narrow columns: a ruled list of links, as on the Workflows page; every row opens the workflow */}
          <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
            {visible.map((wf) => (
              <li key={wf.id}>
                <Link href={workflowHref(wf.id)} className="block px-4 py-3.5 transition-colors -outline-offset-2 hover:bg-hover">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-sm font-medium leading-5 text-ink">{readableText(wf.title)}</span>
                    <ChevronRight className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-ink-3">
                    <WorkflowMeta wf={wf} />
                  </span>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <WorkflowStepper steps={wf.steps} compact viewer="employee" className="min-w-0" />
                    <StatusChip kind="workflow" status={wf.status} viewer="employee" />
                  </div>
                  {wf.error ? <span className="mt-2 block text-xs leading-5 text-danger-fg">{readableText(wf.error)}</span> : null}
                  <span className="mt-1.5 block text-xs leading-5 text-ink-3">
                    <DriverBadge driver={wf.driver} label={wf.driver_label} /> ·{" "}
                    <span title={dateTime(wf.updated_at)}>updated {timeAgo(wf.updated_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className={TABLE_ONLY}>
            <Table>
              <THead>
                <Tr>
                  <Th>Workflow</Th>
                  <Th>Progress</Th>
                  <Th>Status</Th>
                  <Th>Driver</Th>
                  <Th>Updated</Th>
                  <Th>
                    <span className="sr-only">Open</span>
                  </Th>
                </Tr>
              </THead>
              <TBody>
                {visible.map((wf) => (
                  <Tr key={wf.id}>
                    <Td className="min-w-[16rem] max-w-[26rem]">
                      <Link
                        href={workflowHref(wf.id)}
                        className="rounded-[3px] font-medium text-ink underline decoration-transparent underline-offset-[3px] transition-colors hover:decoration-ink-3"
                      >
                        {readableText(wf.title)}
                      </Link>
                      <p className="mt-0.5 text-xs leading-5 text-ink-3">
                        <WorkflowMeta wf={wf} />
                      </p>
                      {wf.error ? <p className="mt-1 text-xs leading-5 text-danger-fg">{readableText(wf.error)}</p> : null}
                    </Td>
                    <Td className="min-w-[15rem]">
                      {/* the employee reads this page: a step waiting on the firm says "Waiting on you" */}
                      <WorkflowStepper steps={wf.steps} compact viewer="employee" />
                    </Td>
                    <Td>
                      <StatusChip kind="workflow" status={wf.status} viewer="employee" />
                    </Td>
                    <Td>
                      <DriverBadge driver={wf.driver} label={wf.driver_label} />
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-ink-3">
                      <span title={dateTime(wf.updated_at)}>{timeAgo(wf.updated_at)}</span>
                    </Td>
                    <Td className="text-right">
                      <LinkButton size="sm" variant="ghost" className="-mr-2" href={workflowHref(wf.id)} iconRight={<ArrowRight />}>
                        Open
                      </LinkButton>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>
      )}
    </Section>
  );
}
