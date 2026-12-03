"use client";

import { useEffect, useRef, useState } from "react";
import { CornerUpRight } from "lucide-react";
import { Button, Callout, Field, KeyValue, LinkButton, Modal, Select, Skeleton, Textarea } from "@/components/ui";
import { BotChip, StatusChip } from "@/components/domain";
import { useAction, useApi } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import { BOTS, BOT_ORDER, isBotId } from "@/lib/bots";
import { cn, readableText, titleCase } from "@/lib/format";
import type { Bot, Task, ToolSpec, Workflow, WorkflowDetail, WorkflowStatus } from "@/lib/types";
import { reassignTargets, type TaskWithEligible } from "./stage-tools";
import { canRedirect, WorkflowLink } from "./task-table";
import { sortBots } from "./util";

interface BotOption {
  id: string;
  number: string;
  name: string;
  paused: boolean;
}

function botOptions(bots: Bot[]): BotOption[] {
  if (bots.length > 0) return sortBots(bots).map((b) => ({ id: b.id, number: b.number, name: b.name, paused: b.paused }));
  // the roster has not loaded (or failed): the seven roles are still known
  return BOT_ORDER.map((id) => ({ id, number: BOTS[id].number, name: BOTS[id].name, paused: false }));
}

interface Gate {
  title: string;
  body: string;
  /** whose move it is: a pending decision waits on the employee (warning); finished work is done; the rest is the bots' */
  tone?: "warning" | "success" | "danger" | "ai";
}

const WAITING_ON_DECISION: Gate = {
  tone: "warning",
  title: "This step is waiting on a human decision",
  body: "It is parked at a human gate, so there is nothing for a bot to redo. Record the decision in the workflow and the bots continue from there.",
};

const FINISHED: Gate = {
  tone: "success",
  title: "This task is finished",
  body: "Only the step a workflow is currently on can be redirected. Open the workflow to see where it is now.",
};

const ENDED: ReadonlySet<WorkflowStatus> = new Set<WorkflowStatus>(["completed", "failed", "rejected", "cancelled"]);

/** Why a task in this state cannot be redirected (null = it can). The control plane enforces the same rules. */
function redirectGate(task: Task): Gate | null {
  if (canRedirect(task)) return null;
  if (task.status === "awaiting_employee" || task.status === "awaiting_client") return WAITING_ON_DECISION;
  if (task.status === "failed") {
    return {
      tone: "danger",
      title: "The workflow stopped on this task",
      body: "A failed workflow is restarted with Retry on its workflow page, not by redirecting a single task.",
    };
  }
  return FINISHED;
}

/** The step a workflow is on, in words ("Review", "Wrap-up"). */
function stageName(workflow: Workflow): string {
  return workflow.stage_label || titleCase(workflow.stage);
}

/**
 * Whether the workflow is past the task's step: the step is done or skipped, or it comes before the one the workflow
 * is on (the wrap-up comes after every step).
 */
function stepIsBehind(workflow: Workflow, stage: string): boolean {
  const steps = workflow.steps ?? [];
  const step = steps.find((s) => s.key === stage);
  if (step && (step.status === "done" || step.status === "skipped")) return true;
  if (stage === "wrapup") return false;
  if (workflow.stage === "wrapup") return true;
  const own = steps.findIndex((s) => s.key === stage);
  const current = steps.findIndex((s) => s.key === workflow.stage);
  return own >= 0 && current >= 0 && own < current;
}

/**
 * The control plane's other rules, read from the task's workflow: it has not ended, the task is the step it is on, and
 * no decision is pending on it (a step blocked for a bank-detail check, for one, waits on a person). Null while the
 * workflow is unknown: the control plane still makes the final call.
 */
function workflowGate(task: Task, detail: WorkflowDetail | undefined): Gate | null {
  if (!detail) return null;
  const { workflow, approvals } = detail;
  if (ENDED.has(workflow.status)) return FINISHED;
  if (workflow.stage !== task.stage) {
    // a list read a moment ago can still show a step the workflow has since finished
    return stepIsBehind(workflow, task.stage)
      ? {
          tone: "success",
          title: "This step is already done",
          body: `The workflow has moved on to ${stageName(workflow)}, and only the step it is on can be redirected.`,
        }
      : {
          tone: "ai",
          title: "This step has not started yet",
          body: `The workflow is at ${stageName(workflow)} now, and only the step it is on can be redirected.`,
        };
  }
  if (approvals.some((approval) => approval.status === "pending")) return WAITING_ON_DECISION;
  return null;
}

/**
 * Where the form goes while the workflow is being checked: its outline, so the dialog keeps its size when the form
 * arrives. Nothing in it can take focus, so focus stays on the dialog until the form (or the reason it cannot be
 * redirected) is known.
 */
function FormPlaceholder() {
  // the same boxes as the form: each field's label line, its control (the instruction box is four rows), its hint line
  const line = (height: string, width: string) => (
    <div className={cn("flex items-center", height)}>
      <Skeleton className={cn("h-3", width)} />
    </div>
  );
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">Checking where the workflow is…</span>
      <div>
        {line("mb-1.5 h-5", "w-36")}
        <Skeleton className="block h-[6.375rem] w-full rounded-[var(--r-ctl)]" />
        {line("mt-1.5 h-4", "w-60 max-w-full")}
      </div>
      <div>
        {line("mb-1.5 h-5", "w-24")}
        <Skeleton className="block h-9 w-full rounded-[var(--r-ctl)]" />
        {line("mt-1.5 h-4", "w-72 max-w-full")}
      </div>
      <div>
        {line("h-5", "w-full")}
        {line("h-5", "w-2/3")}
      </div>
    </div>
  );
}

/**
 * Redirect a task: re-run it with an optional human instruction and / or hand it to another bot that holds the tools
 * its step needs. Shared by the task queue, the roster and the bot inspector. Open it by passing a task.
 */
export function RedirectModal({
  task,
  bots,
  tools,
  onClose,
  onDone,
}: {
  task: Task | null;
  bots: Bot[];
  /** the tool registry, when the page has it (the dialog reads it itself otherwise) */
  tools?: ToolSpec[];
  onClose: () => void;
  onDone: (task: Task) => void;
}) {
  if (!task) return null;
  // keyed so the form starts clean for every task
  return <RedirectForm key={task.id} task={task} bots={bots} tools={tools} onClose={onClose} onDone={onDone} />;
}

function RedirectForm({
  task,
  bots,
  tools,
  onClose,
  onDone,
}: {
  task: Task;
  bots: Bot[];
  tools?: ToolSpec[];
  onClose: () => void;
  onDone: (task: Task) => void;
}) {
  const { busy, run } = useAction();
  const [instruction, setInstruction] = useState("");
  const [bot, setBot] = useState("");
  const instructionRef = useRef<HTMLTextAreaElement>(null);

  const options = botOptions(bots);
  const currentName = options.find((o) => o.id === task.bot)?.name ?? (isBotId(task.bot) ? BOTS[task.bot].name : task.bot);
  const text = instruction.trim();
  const statusGate = redirectGate(task);
  // the task's own status passes: check the workflow once, so a redirect that cannot work says so before any typing
  const checkWorkflow = !statusGate && Boolean(task.workflow_id);
  const workflow = useApi<WorkflowDetail>(() => employeeApi.workflow(task.workflow_id), {
    enabled: checkWorkflow,
    topics: [],
    pollMs: 0,
  });
  // which bots hold the step's tools: the control plane's list on the task, else the registry (the page's, or read here)
  const serverKnows = Array.isArray((task as TaskWithEligible).eligible_bots);
  const registry = useApi<ToolSpec[]>(() => employeeApi.tools(), {
    enabled: !statusGate && !tools && !serverKnows,
    topics: [],
    pollMs: 0,
  });
  const toolList = tools ?? registry.data;
  const checking =
    (checkWorkflow && !workflow.data && !workflow.error) || (!statusGate && !serverKnows && !toolList && !registry.error);
  const gate = statusGate ?? workflowGate(task, workflow.data);
  // null = it could not be told here (the control plane still refuses a bot without the step's tools)
  const targetIds = reassignTargets(
    task,
    workflow.data?.workflow.type,
    toolList,
    options.map((o) => o.id),
  );
  const choices = options.filter((o) => o.id !== task.bot && (!targetIds || (targetIds as string[]).includes(o.id)));
  const target = choices.find((o) => o.id === bot) ?? null;
  const canReassign = choices.length > 0;
  const showForm = !gate && !checking;
  const nothingSet = !text && !target;
  const title = readableText(task.title);

  // The dialog opened on the placeholder, so focus went to the dialog itself. Once the check lets the form in, the
  // instruction box takes focus, as it does when the form is there from the start (unless focus has moved on).
  useEffect(() => {
    if (!showForm || !checkWorkflow) return;
    const box = instructionRef.current;
    const active = document.activeElement;
    if (box && (active === null || active === document.body || active === box.closest('[role="dialog"]'))) {
      box.focus({ preventScroll: true });
    }
  }, [showForm, checkWorkflow]);

  const submit = () => {
    if (busy || gate || nothingSet || checking) return;
    void run(
      () =>
        employeeApi.redirectTask(task.id, {
          instruction: text || undefined,
          bot: target ? target.id : undefined,
        }),
      {
        success: target ? `Task handed to ${target.name}` : `Task sent back to ${currentName} with your instruction`,
        error: "Task was not redirected",
        onSuccess: (updated) => {
          onDone(updated);
          onClose();
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title="Redirect task"
      description="Send this step back with your instruction, or hand it to a different bot."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {gate ? "Close" : "Cancel"}
          </Button>
          {gate ? (
            task.workflow_id ? (
              <LinkButton href={`/employee/workflows/${encodeURIComponent(task.workflow_id)}`} onClick={onClose}>
                Open workflow
              </LinkButton>
            ) : null
          ) : (
            <Button
              icon={<CornerUpRight />}
              loading={busy}
              disabled={nothingSet || checking}
              onClick={submit}
              title={nothingSet ? "Add an instruction or pick another bot first" : checking ? "Checking the workflow" : undefined}
            >
              Redirect task
            </Button>
          )}
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="rounded-[var(--r-card)] border border-line bg-well px-4 py-3.5">
          <p className="text-sm font-medium leading-5 text-ink">{title}</p>
          <KeyValue
            className="mt-3.5"
            columns={2}
            items={[
              { label: "Assigned to", value: <BotChip bot={task.bot} size="sm" className="text-[0.8125rem]" /> },
              { label: "Status", value: <StatusChip kind="task" status={task.status} viewer="employee" /> },
              { label: "Client", value: task.client_name },
              { label: "Workflow", value: task.workflow_id ? <WorkflowLink id={task.workflow_id} /> : null },
              { label: "Task", value: <span className="font-mono text-xs text-ink-2">{task.id}</span> },
              // attempts counts the tries that made no progress: only worth a line when there was one
              ...(task.attempts > 0 ? [{ label: "Retries so far", value: <span className="tabular-nums">{task.attempts}</span> }] : []),
            ]}
          />
          {task.result_summary ? (
            <p className="mt-3.5 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-2">
              <span className="font-medium text-ink">Last result:</span> {readableText(task.result_summary)}
            </p>
          ) : null}
          {task.instruction ? (
            <p className="mt-2 text-[0.8125rem] leading-5 text-ink-2">
              <span className="font-medium text-ink">Previous instruction:</span> {task.instruction}
            </p>
          ) : null}
        </div>

        {gate ? (
          <Callout tone={gate.tone ?? "warning"} title={gate.title}>
            {gate.body}
          </Callout>
        ) : !showForm ? (
          <FormPlaceholder />
        ) : (
          <>
            <Field label="Instruction for the bot" hint="Added to the task brief for the next attempt.">
              <Textarea
                ref={instructionRef}
                rows={4}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="e.g. Use the vendor's history before proposing an account, and cite the invoice line you relied on."
                disabled={busy}
                data-autofocus=""
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    submit();
                  }
                }}
              />
            </Field>

            {canReassign ? (
              <Field
                label="Reassign to"
                hint={
                  targetIds
                    ? "Only bots that hold the tools this step needs are listed."
                    : "Only a bot that holds the tools this step needs can take it."
                }
              >
                <Select value={bot} onChange={(event) => setBot(event.target.value)} disabled={busy}>
                  <option value="">{`Keep with ${currentName}`}</option>
                  {choices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {`${o.number} · ${o.name}${o.paused ? " (paused)" : ""}`}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Reassign to">
                <p className="text-[0.8125rem] leading-5 text-ink-2">
                  No other bot holds the tools this step needs, so it stays with {currentName}.
                </p>
              </Field>
            )}

            {target?.paused ? (
              <Callout tone="warning">{target.name} is paused. The task waits in its queue until you resume that bot.</Callout>
            ) : (
              <p className="text-xs leading-5 text-ink-3">
                {canReassign
                  ? "Give an instruction, pick another bot, or both. The step runs again and the redirect is recorded in the audit trail."
                  : "Give an instruction and the step runs again with it. The redirect is recorded in the audit trail."}{" "}
                The same guardrails apply: a redirect cannot approve, pay or publish anything.
              </p>
            )}
          </>
        )}
      </form>
    </Modal>
  );
}
