"use client";

import type { ReactNode } from "react";
import { CornerUpRight } from "lucide-react";
import { BotChip, StatusChip } from "@/components/domain";
import { RefText } from "@/components/fx";
import { Button, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { cn, dateTime, readableText, timeAgo, titleCase } from "@/lib/format";
import type { Approval, Task, TaskStatus } from "@/lib/types";
import { ScrollFade } from "./parts";

const FINISHED: ReadonlySet<TaskStatus> = new Set<TaskStatus>(["completed", "validated", "executed"]);

/** The firm's task records by id, to look up the step before a task (`parent_task_id`). */
export function taskIndex(tasks: Task[] | undefined): Map<string, Task> {
  return new Map((tasks ?? []).map((task) => [task.id, task]));
}

/**
 * The workflows a decision is pending on, by id (from the firm's pending decisions). The control plane refuses to
 * redirect a step of these workflows: the decision is made in the workflow instead. `null` while the list is loading.
 */
export type PendingDecisions = ReadonlySet<string> | null;

/** The pending decisions as a set of workflow ids. */
export function pendingDecisionSet(approvals: readonly Approval[]): ReadonlySet<string> {
  return new Set(approvals.filter((a) => a.status === "pending" && a.workflow_id).map((a) => a.workflow_id as string));
}

/**
 * Only the step a workflow is currently on can be redirected, and not while it waits on a person: a running or
 * blocked task, or a queued one whose previous step has finished, on a workflow with no decision pending. A workflow
 * creates every step's task up front, as queued, so a queued task behind an unfinished step is not current yet and
 * the control plane would refuse it. A blocked step is the other case to read with care: a class D bank-detail check
 * blocks its step and raises a decision (decided, not redirected), while an escalation blocks it with none (the
 * redirect is the answer to it). So a blocked task waits for `decisions` while they load (null).
 * With no `index` (or the previous step not in it), or no `decisions` (left out), the task's own status counts; the
 * control plane makes the final call.
 */
export function canRedirect(task: Task, index?: ReadonlyMap<string, Task>, decisions?: PendingDecisions): boolean {
  if (decisions?.has(task.workflow_id)) return false;
  if (task.status === "running") return true;
  if (task.status === "blocked") return decisions !== null;
  if (task.status !== "queued") return false;
  const previous = task.parent_task_id ? index?.get(task.parent_task_id) : undefined;
  return !previous || FINISHED.has(previous.status);
}

/** Link to a workflow's detail page, shown as its id (mono text, never a chip). */
export function WorkflowLink({ id }: { id: string }) {
  return (
    <RefText href={`/employee/workflows/${encodeURIComponent(id)}`} title="Open workflow">
      {id}
    </RefText>
  );
}

/** `task.attempts` counts the tries that made no progress, each followed by another try: "1 retry", "3 retries". */
export function retriesText(attempts: number): string {
  return `${attempts} ${attempts === 1 ? "retry" : "retries"}`;
}

/**
 * Below a width of its own (a container query on the table's box) the table folds into a list: the task cell
 * carries the status, bot, client, time and workflow under the title, the action stays beside it, and the other
 * columns and the head are hidden. The firm-wide queue, with its bot column, needs a wider box for the full table
 * than a bot's inspector does. Hidden cells still count for the kit's first / last cell gutters, so the task cell sets
 * its own while folded.
 */
const FOLD = {
  withBot: {
    table: "min-w-0 @5xl/tasks:min-w-[44rem]",
    head: "hidden @5xl/tasks:table-header-group",
    column: "hidden @5xl/tasks:table-cell",
    folded: "@5xl/tasks:hidden",
    taskCell: "pl-4 sm:pl-5 @5xl/tasks:min-w-[19rem] @5xl/tasks:max-w-[32rem] @5xl/tasks:pl-3",
    lastCell: "pr-4 sm:pr-5 @5xl/tasks:pr-3",
  },
  single: {
    table: "min-w-0 @3xl/tasks:min-w-[44rem]",
    head: "hidden @3xl/tasks:table-header-group",
    column: "hidden @3xl/tasks:table-cell",
    folded: "@3xl/tasks:hidden",
    taskCell: "@3xl/tasks:min-w-[13rem] @3xl/tasks:max-w-[24rem]",
    lastCell: "pr-4 sm:pr-5 @3xl/tasks:pr-3",
  },
} as const;

/**
 * Quiet facts on one line, separated by middle dots. Every fact carries its dot in front, and the row is shifted left
 * by one dot inside a clipping box, so when the facts wrap on a narrow screen the dot that would start a line is cut
 * off instead of dangling. Only for plain facts: the box would also clip a focus ring.
 */
function MetaLine({ items, className }: { items: ReactNode[]; className?: string }) {
  const shown = items.filter((item) => item !== null && item !== undefined && item !== false && item !== "");
  return (
    <div className={cn("overflow-hidden", className)}>
      <p className="-ml-3 flex min-w-0 flex-wrap items-center gap-y-0.5 text-xs leading-5 text-ink-3">
        {shown.map((item, i) => (
          <span key={i} className="relative inline-flex min-w-0 max-w-full items-center pl-3">
            <span aria-hidden="true" className="absolute left-0 w-3 text-center text-ink-4">
              ·
            </span>
            {item}
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * Application-owned task records. Shared by the firm-wide task queue and by a bot's Queue / Recent tabs.
 * Renders nothing but the table: the caller owns loading, error and empty states.
 */
export function TaskTable({
  tasks,
  index,
  decisions,
  showBot = true,
  showResult = false,
  onRedirect,
  footer,
  wrapperClassName,
}: {
  tasks: Task[];
  /** the firm's task records by id (`taskIndex`), so a step queued behind an unfinished one gets no Redirect */
  index?: ReadonlyMap<string, Task>;
  /** the workflows a decision is pending on, so a step waiting on that decision gets no Redirect */
  decisions?: PendingDecisions;
  /** the bot column (off inside a single bot's inspector) */
  showBot?: boolean;
  /** show each task's result summary under its title */
  showResult?: boolean;
  /** adds the "Redirect" action, on the rows whose step can still be redirected */
  onRedirect?: (task: Task) => void;
  footer?: ReactNode;
  /** on the scrolling wrapper, e.g. a max height */
  wrapperClassName?: string;
}) {
  const fold = showBot ? FOLD.withBot : FOLD.single;
  // finished work, work parked at a person or waiting on a decision, and steps not reached yet cannot be redirected:
  // those rows get no action at all, and a list with nothing to redirect gets no action column
  const redirectable = (task: Task) => canRedirect(task, index, decisions);
  const redirect = onRedirect && tasks.some(redirectable) ? onRedirect : undefined;

  return (
    <div className="@container/tasks min-w-0">
      <ScrollFade last={!footer}>
        <Table wrapperClassName={wrapperClassName} className={fold.table}>
          <THead className={fold.head}>
            <Tr>
              {showBot ? <Th>Bot</Th> : null}
              <Th>Task</Th>
              <Th>Client</Th>
              <Th>Status</Th>
              <Th numeric title="Tries that made no progress and were run again">
                Retries
              </Th>
              <Th>Updated</Th>
              <Th>Workflow</Th>
              {redirect ? (
                <Th className="text-right">
                  <span className="sr-only">Actions</span>
                </Th>
              ) : null}
            </Tr>
          </THead>
          <TBody>
            {tasks.map((task) => (
              <Tr key={task.id}>
                {showBot ? (
                  <Td className={cn("whitespace-nowrap align-top", fold.column)}>
                    <BotChip bot={task.bot} className="leading-5" />
                  </Td>
                ) : null}
                <Td className={cn("align-top", fold.taskCell, !redirect && fold.lastCell)}>
                  <p className="font-medium leading-5 text-ink">{readableText(task.title)}</p>
                  {/* folded: what the hidden columns say, under the title */}
                  <MetaLine
                    className={cn("mt-1", fold.folded)}
                    items={[
                      <StatusChip key="status" kind="task" status={task.status} viewer="employee" className="text-xs" />,
                      showBot ? <BotChip key="bot" bot={task.bot} /> : null,
                      task.client_name ? <span key="client">{task.client_name}</span> : null,
                      <time key="time" dateTime={task.updated_at} title={dateTime(task.updated_at)}>
                        {timeAgo(task.updated_at)}
                      </time>,
                    ]}
                  />
                  <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-5 text-ink-3">
                    <span className="font-mono">{task.id}</span>
                    {task.stage ? <span>· {titleCase(task.stage)}</span> : null}
                    {task.workflow_id ? (
                      <span className={cn("inline-flex items-center gap-x-1.5", fold.folded)}>
                        <span aria-hidden="true" className="text-ink-4">
                          ·
                        </span>
                        <WorkflowLink id={task.workflow_id} />
                      </span>
                    ) : null}
                    {task.attempts > 0 ? (
                      <span className={cn("font-medium text-ink-2", fold.folded)}>· {retriesText(task.attempts)}</span>
                    ) : null}
                  </p>
                  {showResult && task.result_summary ? (
                    <p className="mt-1 text-xs leading-[1.125rem] text-ink-2">{readableText(task.result_summary)}</p>
                  ) : null}
                  {task.instruction ? (
                    <p className="mt-1.5 rounded-[var(--r-ctl)] border border-line bg-well px-2 py-1 text-xs leading-[1.125rem] text-ink-2">
                      <span className="font-medium text-ink">Human instruction:</span> {task.instruction}
                    </p>
                  ) : null}
                </Td>
                <Td className={cn("align-top text-ink-2", showBot ? "whitespace-nowrap" : "min-w-[8rem]", fold.column)}>
                  {task.client_name || "—"}
                </Td>
                <Td className={cn("whitespace-nowrap align-top", fold.column)}>
                  <StatusChip kind="task" status={task.status} viewer="employee" />
                </Td>
                <Td numeric className={cn("align-top", task.attempts > 0 ? "font-medium text-ink" : "text-ink-3", fold.column)}>
                  {task.attempts}
                </Td>
                <Td className={cn("whitespace-nowrap align-top text-ink-3", fold.column)} title={dateTime(task.updated_at)}>
                  {timeAgo(task.updated_at)}
                </Td>
                <Td className={cn("whitespace-nowrap align-top", fold.column)}>
                  {task.workflow_id ? <WorkflowLink id={task.workflow_id} /> : <span className="text-ink-3">—</span>}
                </Td>
                {redirect ? (
                  <Td className="whitespace-nowrap py-1.5 text-right align-top">
                    {redirectable(task) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<CornerUpRight />}
                        onClick={() => redirect(task)}
                        aria-label={`Redirect task ${task.id}: ${readableText(task.title)}`}
                        className="-mr-2.5"
                      >
                        Redirect
                      </Button>
                    ) : null}
                  </Td>
                ) : null}
              </Tr>
            ))}
          </TBody>
        </Table>
      </ScrollFade>
      {footer}
    </div>
  );
}
