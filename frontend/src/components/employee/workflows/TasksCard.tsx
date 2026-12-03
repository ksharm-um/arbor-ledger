"use client";

import { useState } from "react";
import { CornerDownRight, Shuffle } from "lucide-react";
import { BotChip, StatusChip, type BotState } from "@/components/domain";
import { EmptyLine, Section } from "@/components/fx";
import { Button, Field, Modal, Select, Textarea } from "@/components/ui";
import { useToast } from "@/components/providers/portal";
import { reassignTargets, type TaskWithEligible } from "@/components/employee/workforce/stage-tools";
import { retriesText } from "@/components/employee/workforce/task-table";
import { employeeApi } from "@/lib/api";
import { BOT_ORDER, BOTS, isBotId } from "@/lib/bots";
import { dateTime, readableText, timeAgo } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import type { Approval, Task, TaskStatus, ToolSpec, Workflow, WorkflowStatus, WorkflowType } from "@/lib/types";
import { newestFirst } from "./helpers";

/** The workflow states the control plane does not redirect in (a failed workflow is retried from its header). */
const ENDED: ReadonlySet<WorkflowStatus> = new Set<WorkflowStatus>(["completed", "failed", "rejected", "cancelled"]);

/**
 * The one step that can be redirected: the step the workflow is on, while it is still going and no decision on it is
 * pending (the control plane refuses everything else). Null when there is none.
 */
function redirectableStage(workflow: Workflow, approvals: Approval[]): string | null {
  if (ENDED.has(workflow.status) || approvals.some((approval) => approval.status === "pending")) return null;
  return workflow.stage;
}

/** What the bot is doing, shown on its tile: a light while it works, a corner marker while it waits or is blocked. */
const TILE_STATE: Partial<Record<TaskStatus, BotState>> = {
  running: "working",
  awaiting_employee: "waiting",
  awaiting_client: "waiting",
  blocked: "blocked",
  failed: "blocked",
};

function RedirectTaskModal({
  task,
  type,
  onClose,
  onDone,
}: {
  task: Task;
  type: WorkflowType;
  onClose: () => void;
  onDone: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const { busy, run } = useAction();
  const [instruction, setInstruction] = useState("");
  const [bot, setBot] = useState<string>("");
  // a step goes only to a bot that holds the tools it needs: the control plane's list on the task, else the registry
  const serverKnows = Array.isArray((task as TaskWithEligible).eligible_bots);
  const registry = useApi<ToolSpec[]>(() => employeeApi.tools(), { enabled: !serverKnows, topics: [], pollMs: 0 });
  const checking = !serverKnows && !registry.data && !registry.error;
  // null = it could not be told here (the control plane still refuses a bot without the step's tools)
  const targetIds = reassignTargets(task, type, registry.data, BOT_ORDER);
  const choices = BOT_ORDER.filter((id) => id !== task.bot && (!targetIds || targetIds.includes(id)));
  const reassigned = isBotId(bot) && choices.includes(bot);
  const hasInstruction = instruction.trim().length > 0;
  const currentName = BOTS[task.bot]?.name ?? "the current bot";
  const targetName = BOTS[reassigned ? (bot as keyof typeof BOTS) : task.bot]?.name ?? "the bot";

  const submit = async () => {
    const result = await run(() =>
      employeeApi.redirectTask(task.id, {
        instruction: hasInstruction ? instruction.trim() : undefined,
        bot: reassigned ? bot : undefined,
      }),
    );
    if (!result) return;
    toast({
      title: reassigned ? `Task reassigned to ${targetName}` : "Task sent back to the bot",
      description: hasInstruction
        ? "It re-runs with your instruction. Watch the timeline for the new attempt."
        : "It re-runs now. Watch the timeline for the new attempt.",
      tone: "success",
    });
    await onDone();
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title="Redirect this task"
      description={
        <>
          <span className="font-mono text-xs">{task.id}</span> · {readableText(task.title)}
        </>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button icon={<Shuffle />} loading={busy} onClick={() => void submit()}>
            {reassigned ? `Reassign to ${targetName}` : hasInstruction ? "Re-run with instruction" : "Re-run task"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-[var(--r-ctl)] bg-well px-3 py-2.5 text-xs leading-5 text-ink-3">
          <span>Currently with</span>
          <BotChip bot={task.bot} className="text-ink-2" />
          <StatusChip kind="task" status={task.status} viewer="employee" />
          {/* attempts counts the tries that made no progress: only worth saying when there was one */}
          {task.attempts > 0 ? <span className="tabular-nums">{retriesText(task.attempts)}</span> : null}
        </div>
        <Field label="Instruction" hint="Optional. The bot reads this before it tries again; it is recorded on the audit trail.">
          <Textarea
            rows={4}
            value={instruction}
            disabled={busy}
            data-autofocus=""
            placeholder="Tell the bot what to do differently"
            onChange={(event) => setInstruction(event.target.value)}
          />
        </Field>
        {checking ? (
          <Field label="Reassign to">
            <p role="status" className="text-[0.8125rem] leading-5 text-ink-3">
              Checking which bots hold the tools this step needs…
            </p>
          </Field>
        ) : choices.length > 0 ? (
          <Field
            label="Reassign to"
            hint={
              targetIds
                ? "Optional. Only bots that hold the tools this step needs are listed."
                : "Optional. Only a bot that holds the tools this step needs can take it."
            }
          >
            <Select value={bot} disabled={busy} onChange={(event) => setBot(event.target.value)}>
              <option value="">Keep with {currentName}</option>
              {choices.map((id) => (
                <option key={id} value={id}>
                  {BOTS[id].number} · {BOTS[id].name} ({BOTS[id].role})
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Reassign to">
            <p className="text-[0.8125rem] leading-5 text-ink-2">No other bot holds the tools this step needs, so it stays with {currentName}.</p>
          </Field>
        )}
      </div>
    </Modal>
  );
}

/**
 * The bot tasks behind a workflow. The task for the step the workflow is on can be re-run with a human instruction or
 * handed to another bot; finished steps, steps not reached yet and a step waiting on a decision get no Redirect.
 */
export function TasksCard({
  tasks,
  workflow,
  approvals,
  onChanged,
}: {
  tasks: Task[];
  workflow: Workflow;
  approvals: Approval[];
  onChanged: () => Promise<void> | void;
}) {
  const [target, setTarget] = useState<Task | null>(null);
  const rows = newestFirst(tasks, (task) => task.created_at);
  const current = redirectableStage(workflow, approvals);
  return (
    <Section
      title="Tasks"
      count={rows.length}
      description="One row per bot assignment. Redirect the step the workflow is on to steer its bot."
      contentClassName={rows.length === 0 ? "pt-1.5" : "pt-0"}
    >
      {rows.length === 0 ? (
        <EmptyLine>
          <span className="font-medium text-ink-2">No tasks yet.</span> Tasks appear as the Chief of Staff Bot plans and delegates the work.
        </EmptyLine>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((task) => (
            <li key={task.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <BotChip bot={task.bot} state={TILE_STATE[task.status]} className="text-ink-3" />
                <p className="mt-1.5 text-[0.8125rem] font-medium leading-5 text-ink">{readableText(task.title)}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 text-ink-3">
                  <StatusChip kind="task" status={task.status} viewer="employee" className="text-xs" />
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  {/* attempts counts the tries that made no progress: a task that went through has none to report */}
                  {task.attempts > 0 ? (
                    <>
                      <span className="tabular-nums">{retriesText(task.attempts)}</span>
                      <span aria-hidden="true" className="text-ink-4">
                        ·
                      </span>
                    </>
                  ) : null}
                  <span className="tabular-nums" title={dateTime(task.updated_at)}>
                    {timeAgo(task.updated_at)}
                  </span>
                </p>
                {task.result_summary ? <p className="mt-1 text-xs leading-[1.125rem] text-ink-3">{readableText(task.result_summary)}</p> : null}
                {task.instruction ? (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-[1.125rem] text-ink-2">
                    <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      <span className="font-medium text-ink">Your instruction:</span> {task.instruction}
                    </span>
                  </p>
                ) : null}
              </div>
              {task.stage === current ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Shuffle />}
                  onClick={() => setTarget(task)}
                  aria-label={`Redirect task: ${readableText(task.title)}`}
                  className="-mr-2 shrink-0"
                >
                  Redirect
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {target ? <RedirectTaskModal task={target} type={workflow.type} onClose={() => setTarget(null)} onDone={onChanged} /> : null}
    </Section>
  );
}
