"use client";

import { useMemo, useState } from "react";
import { ListTodo } from "lucide-react";
import { Panel } from "@/components/fx";
import { Button, EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui";
import { toDate } from "@/lib/format";
import type { Task, TaskStatus } from "@/lib/types";
import { PanelBar } from "./parts";
import { SegmentedFilter } from "./segmented-filter";
import { TaskTable, taskIndex, type PendingDecisions } from "./task-table";

type QueueFilter = "all" | "queued" | "running" | "awaiting" | "completed" | "failed";

const FILTERS: { id: QueueFilter; label: string; statuses: TaskStatus[] | null; empty: string }[] = [
  { id: "all", label: "All", statuses: null, empty: "No task records yet." },
  { id: "queued", label: "Queued", statuses: ["queued"], empty: "Nothing is waiting in a queue." },
  { id: "running", label: "Running", statuses: ["running"], empty: "No bot is working on a task right now." },
  {
    id: "awaiting",
    label: "Awaiting",
    statuses: ["awaiting_employee", "awaiting_client"],
    empty: "No task is waiting on you or a client.",
  },
  { id: "completed", label: "Completed", statuses: ["completed", "validated", "executed"], empty: "No task has completed yet." },
  { id: "failed", label: "Failed", statuses: ["failed", "blocked"], empty: "No failed or blocked tasks." },
];

const PAGE = 40;

/** Firm-wide task queue: the application-owned records that coordinate the bots. */
export function TaskQueue({
  tasks,
  decisions,
  loading,
  error,
  refreshing,
  onRetry,
  onRedirect,
}: {
  tasks: Task[] | undefined;
  /** the workflows a decision is pending on: their steps get no Redirect */
  decisions?: PendingDecisions;
  loading: boolean;
  error: Error | null;
  refreshing: boolean;
  onRetry: () => void;
  onRedirect: (task: Task) => void;
}) {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [shown, setShown] = useState(PAGE);

  const sorted = useMemo(
    () =>
      [...(tasks ?? [])].sort(
        (a, b) => (toDate(b.updated_at)?.getTime() ?? 0) - (toDate(a.updated_at)?.getTime() ?? 0),
      ),
    [tasks],
  );
  const index = useMemo(() => taskIndex(tasks), [tasks]);
  const counts = useMemo(() => {
    const out = {} as Record<QueueFilter, number>;
    for (const f of FILTERS) out[f.id] = f.statuses ? sorted.filter((t) => f.statuses!.includes(t.status)).length : sorted.length;
    return out;
  }, [sorted]);

  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];
  const rows = active.statuses ? sorted.filter((t) => active.statuses!.includes(t.status)) : sorted;
  const visible = rows.slice(0, shown);

  return (
    <Panel padded={false}>
      <PanelBar
        scroll
        meta={
          <>
            {refreshing ? <Spinner className="h-3.5 w-3.5" /> : null}
            {tasks ? (
              <span className="tabular-nums">
                {rows.length} task{rows.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </>
        }
      >
        <SegmentedFilter
          label="Filter tasks by status"
          value={filter}
          onChange={(id) => {
            setFilter(id as QueueFilter);
            setShown(PAGE);
          }}
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, count: tasks ? counts[f.id] : null }))}
        />
      </PanelBar>

      {loading && !tasks ? (
        <div className="px-5 py-4">
          <LoadingBlock rows={6} />
        </div>
      ) : error && !tasks ? (
        <div className="p-4">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ListTodo />}
          title={active.empty}
          description={
            filter === "all"
              ? "A task record is created each time a workflow hands work to a bot."
              : "Try another status, or show every task."
          }
          action={
            filter === "all" ? undefined : (
              <Button variant="secondary" size="sm" onClick={() => setFilter("all")}>
                Show all tasks
              </Button>
            )
          }
        />
      ) : (
        <TaskTable
          tasks={visible}
          index={index}
          decisions={decisions}
          onRedirect={onRedirect}
          wrapperClassName="max-h-[min(40rem,72dvh)] overflow-y-auto overscroll-contain"
          footer={
            rows.length > visible.length ? (
              <div className="flex items-center justify-center border-t border-line px-4 py-2.5">
                <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                  Show {Math.min(PAGE, rows.length - visible.length)} more of {rows.length - visible.length}
                </Button>
              </div>
            ) : null
          }
        />
      )}
    </Panel>
  );
}
