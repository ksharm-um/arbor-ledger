"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { DriverBadge, Money, StatusText } from "@/components/domain";
import { SegmentBar, WhoseMove } from "@/components/fx";
import { Card, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { cn, dateTime, readableText, timeAgo } from "@/lib/format";
import type { Workflow } from "@/lib/types";
import { moveOf, stepProgress } from "./helpers";

function href(workflow: Workflow): string {
  return `/employee/workflows/${encodeURIComponent(workflow.id)}`;
}

/** A title's closing amount: " - $4,024.00" (also with an en dash, an em dash or a middle dot). */
const TRAILING_AMOUNT = /\s+[-–—·]\s+-?\$\d[\d,]*(?:\.\d+)?\s*$/;

/**
 * The title for the table, where the Amount column carries the amount: "Mitten Coffee Importers - MC-5582" instead of a
 * title cut off mid-figure ("… - $4,0…"), which reads like a wrong amount. Titles without an amount stay as they are.
 */
function tableTitle(workflow: Workflow): string {
  const title = readableText(workflow.title);
  return workflow.amount !== null && workflow.amount !== undefined ? title.replace(TRAILING_AMOUNT, "") || title : title;
}

/**
 * Where the workflow is: a segment per step in the colour of whose move it is, the stage and its place. A finished
 * workflow is a full bar in a lighter neutral and says "Done", so it never reads like one that has not started.
 */
function Stage({ workflow }: { workflow: Workflow }) {
  const { total, done, current } = stepProgress(workflow.steps);
  if (total === 0) return <span className="text-[0.8125rem] text-ink-3">{workflow.stage_label || "Not planned"}</span>;
  const move = moveOf(workflow.status);
  const complete = workflow.status === "completed";
  return (
    <span className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
      <SegmentBar
        total={total}
        value={complete ? total : done}
        tone={move.tone}
        activeIndex={move.live && current >= 0 ? current : null}
        label={
          complete
            ? `${workflow.type_label}, all ${total} steps done`
            : `${workflow.type_label}, step ${current >= 0 ? current + 1 : total} of ${total}, ${workflow.stage_label}`
        }
        // the muted tone is drawn in the same grey as steps not yet reached: a finished bar is drawn lighter
        className={cn("w-16 shrink-0", complete && "[&>span]:bg-ink-3")}
      />
      <span className="min-w-0 truncate text-[0.8125rem] leading-5 text-ink-2">{complete ? "Done" : workflow.stage_label}</span>
    </span>
  );
}

/** The status in words, coloured by whose move it is. Finished work is nobody's move. */
function Move({ workflow }: { workflow: Workflow }) {
  const move = moveOf(workflow.status);
  if (move.who === "ended") return <StatusText tone="slate">{move.label}</StatusText>;
  return <WhoseMove who={move.who} label={move.label} live={move.live} />;
}

/** "WF-2017 · Kerrytown Coffee Roasters · Simulation": what the narrower layouts carry under the title. */
function Meta({ workflow, className }: { workflow: Workflow; className?: string }) {
  return (
    <span className={cn("block truncate text-xs leading-4 text-ink-3", className)}>
      <span className="font-mono">{workflow.id}</span>
      <span aria-hidden="true"> · </span>
      {workflow.client_name}
      <span aria-hidden="true"> · </span>
      <DriverBadge driver={workflow.driver} label={workflow.driver_label} />
    </span>
  );
}

/**
 * The workflow queue: a table from a laptop's width and a ruled list of links on a phone. Every row opens the
 * workflow. Below 69rem of page width the table folds its ID, Client and Driver columns into a line under the title
 * (the title cell then takes the outer gutter the ID cell had).
 */
export function WorkflowTable({ workflows }: { workflows: Workflow[] }) {
  const router = useRouter();
  const wide = "hidden @[69rem]:table-cell";
  return (
    <>
      <Card padded={false} className="hidden overflow-hidden @[44rem]:block">
        <Table>
          <THead>
            <Tr>
              <Th className={wide}>ID</Th>
              <Th className="@max-[69rem]:pl-5">Workflow</Th>
              <Th className={wide}>Client</Th>
              <Th>Stage</Th>
              <Th>Status</Th>
              <Th className={wide}>Driver</Th>
              <Th numeric>Amount</Th>
              <Th numeric>Updated</Th>
            </Tr>
          </THead>
          <TBody>
            {workflows.map((workflow) => (
              <Tr key={workflow.id} onClick={() => router.push(href(workflow))}>
                <Td className={cn(wide, "whitespace-nowrap font-mono text-xs text-ink-3")}>{workflow.id}</Td>
                {/* the one flexible column: it takes the room the others leave and truncates inside it */}
                <Td className="w-full min-w-[13rem] max-w-0 @max-[69rem]:pl-5 @[69rem]:min-w-[16rem]">
                  <Link
                    href={href(workflow)}
                    title={readableText(workflow.title)}
                    className="block truncate rounded-[3px] font-medium text-ink decoration-ink-4 underline-offset-[3px] hover:underline"
                  >
                    {tableTitle(workflow)}
                  </Link>
                  <Meta workflow={workflow} className="mt-0.5 @[69rem]:hidden" />
                  {workflow.error ? (
                    <p className="mt-0.5 truncate text-xs leading-4 text-danger-fg" title={readableText(workflow.error)}>
                      {readableText(workflow.error)}
                    </p>
                  ) : null}
                </Td>
                <Td className={cn(wide, "whitespace-nowrap")}>
                  <span className="block max-w-[12rem] truncate" title={workflow.client_name}>
                    {workflow.client_name}
                  </span>
                </Td>
                <Td className="whitespace-nowrap">
                  <Stage workflow={workflow} />
                </Td>
                <Td className="whitespace-nowrap">
                  <Move workflow={workflow} />
                </Td>
                <Td className={cn(wide, "whitespace-nowrap")}>
                  <DriverBadge driver={workflow.driver} label={workflow.driver_label} />
                </Td>
                <Td numeric className="whitespace-nowrap text-[0.8125rem] text-ink-2">
                  {workflow.amount !== null ? (
                    <Money value={workflow.amount} />
                  ) : (
                    <>
                      <span aria-hidden="true" className="text-ink-3">
                        —
                      </span>
                      <span className="sr-only">No amount</span>
                    </>
                  )}
                </Td>
                <Td numeric className="whitespace-nowrap text-xs text-ink-3" title={dateTime(workflow.updated_at)}>
                  {timeAgo(workflow.updated_at)}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </Card>

      <Card padded={false} className="overflow-hidden @[44rem]:hidden">
        <ul className="divide-y divide-line">
          {workflows.map((workflow) => (
            <li key={workflow.id}>
              <Link href={href(workflow)} className="block px-4 py-3.5 transition-colors -outline-offset-2 hover:bg-hover">
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 text-sm font-medium leading-5 text-ink">{readableText(workflow.title)}</span>
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="mt-1 flex items-baseline justify-between gap-3 text-xs leading-4 text-ink-3">
                  <Meta workflow={workflow} className="min-w-0" />
                  <span className="shrink-0 tabular-nums" title={dateTime(workflow.updated_at)}>
                    {timeAgo(workflow.updated_at)}
                  </span>
                </span>
                <span className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <Stage workflow={workflow} />
                  <Move workflow={workflow} />
                </span>
                {workflow.error ? <span className="mt-2 line-clamp-2 block text-xs leading-4 text-danger-fg">{readableText(workflow.error)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
