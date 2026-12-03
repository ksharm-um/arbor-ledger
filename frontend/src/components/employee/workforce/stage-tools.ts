import { isBotId } from "@/lib/bots";
import type { BotId, Task, ToolSpec, WorkflowType } from "@/lib/types";

/**
 * A task as a newer control plane sends it: with the bots that hold every tool its step needs (contract C6). An older
 * one leaves the list out, and the dialogs work it out here from the tool registry.
 */
export type TaskWithEligible = Task & { eligible_bots?: string[] | null };

/**
 * The tools each step of a workflow calls, as STAGE_TOOLS in backend/app/tools.py lists them. A step can be handed
 * only to a bot that holds every tool that does the step's work (the control plane refuses anything else and names the
 * missing tools), so the redirect dialogs offer only those bots. Which bot holds which tool comes from the registry.
 */
const STAGE_TOOLS: Record<WorkflowType, Record<string, readonly string[]>> = {
  ap_invoice: {
    extract: ["read_document", "lookup_source", "submit_extraction", "handoff"],
    classify: ["get_client_context", "lookup_source", "propose_journal_entry", "handoff"],
    review: ["get_client_context", "lookup_source", "review_proposal", "escalate", "handoff"],
    authorize: ["get_client_context", "prepare_payment", "request_client_authorization", "handoff"],
    execute: ["get_client_context", "execute_payment", "handoff"],
    sync: ["get_client_context", "send_client_update", "handoff", "submit_result"],
    learn: ["get_client_context", "propose_rule", "evaluate_rule", "request_learning_approval", "publish_rule", "submit_result"],
    wrapup: ["get_client_context", "submit_result", "complete_workflow", "escalate"],
  },
  month_end_close: {
    kickoff: ["get_client_context", "plan_workflow", "handoff", "escalate"],
    reconcile: [
      "get_client_context",
      "lookup_source",
      "reconcile_bank",
      "categorize_transaction",
      "request_explanation",
      "handoff",
      "submit_result",
    ],
    explain: ["get_client_context", "request_explanation", "draft_message", "handoff", "submit_result"],
    adjust: [
      "get_client_context",
      "lookup_source",
      "reconcile_bank",
      "categorize_transaction",
      "propose_adjusting_entry",
      "handoff",
      "submit_result",
    ],
    review: ["get_client_context", "lookup_source", "run_close_checks", "compute_report", "request_close_signoff", "escalate", "handoff"],
    publish: [
      "get_client_context",
      "compute_report",
      "publish_close_package",
      "send_client_update",
      "draft_message",
      "handoff",
      "submit_result",
    ],
    learn: ["get_client_context", "propose_rule", "evaluate_rule", "request_learning_approval", "publish_rule", "submit_result"],
    wrapup: ["get_client_context", "submit_result", "complete_workflow", "escalate"],
  },
};

/**
 * Tools any step can offer that do not do its own work: reading context, passing a note, stopping the line, an optional
 * draft or report (GENERIC_STAGE_TOOLS in backend/app/tools.py). Holding them does not make a bot able to take a step.
 */
const GENERIC_TOOLS: ReadonlySet<string> = new Set([
  "get_client_context",
  "lookup_source",
  "handoff",
  "submit_result",
  "escalate",
  "draft_message",
  "compute_report",
]);

/** The tools that do a step's work, or null for a step this list does not know. */
export function stageTools(type: WorkflowType, stage: string): string[] | null {
  const names = STAGE_TOOLS[type]?.[stage];
  return names ? names.filter((name) => !GENERIC_TOOLS.has(name)) : null;
}

/** The step's tools that `bot` does not hold. Tools the registry does not list are left out, as the control plane does. */
export function missingStageTools(type: WorkflowType, stage: string, bot: string, registry: readonly ToolSpec[]): string[] | null {
  const names = stageTools(type, stage);
  if (!names) return null;
  const byName = new Map(registry.map((tool) => [tool.name, tool]));
  return names.filter((name) => {
    const tool = byName.get(name);
    return !!tool && !(tool.bots as string[]).includes(bot);
  });
}

/**
 * The bots a task may be handed to: every bot in `candidates`, other than the one on it, that holds all of the step's
 * tools. The control plane's own list on the task wins; without it the list is worked out from the registry. Null when
 * neither is there (an unknown step, or the registry has not loaded): the control plane still makes the final call.
 */
export function reassignTargets(
  task: TaskWithEligible,
  type: WorkflowType | null | undefined,
  registry: readonly ToolSpec[] | null | undefined,
  candidates: readonly string[],
): BotId[] | null {
  const others = (ids: readonly string[]) => candidates.filter((id): id is BotId => isBotId(id) && id !== task.bot && ids.includes(id));
  if (Array.isArray(task.eligible_bots)) return others(task.eligible_bots);
  if (!type || !registry || registry.length === 0) return null;
  const names = stageTools(type, task.stage);
  if (!names) return null;
  // a step with no work tools of its own is nobody's to take over, as the control plane has it
  if (names.length === 0) return [];
  return others(candidates.filter((id) => (missingStageTools(type, task.stage, id, registry) ?? ["?"]).length === 0));
}
