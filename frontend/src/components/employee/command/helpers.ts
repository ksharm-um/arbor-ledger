"use client";

/** Small helpers shared by the Command Center, the Clients list and Client 360. */
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { employeeApi } from "@/lib/api";
import { periodLabel } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import type { Approval, PortfolioRow, Workflow, WorkflowStatus, WorkflowStep } from "@/lib/types";

/** Where an employee opens a decision package: its workflow, or Knowledge & Learning for rule approvals. */
export function approvalHref(a: Approval): string {
  return a.workflow_id ? "/employee/workflows/" + a.workflow_id : "/employee/knowledge";
}

export function workflowHref(id: string): string {
  return `/employee/workflows/${encodeURIComponent(id)}`;
}

export function clientHref(id: string): string {
  return `/employee/clients/${encodeURIComponent(id)}`;
}

const TERMINAL: WorkflowStatus[] = ["completed", "failed", "rejected", "cancelled"];

export function isOpenWorkflow(wf: Workflow): boolean {
  return !TERMINAL.includes(wf.status);
}

/**
 * Open client to-dos across the portfolio: requests waiting on a client (payment authorizations, transaction
 * explanations, missing documents). The one count behind every "waiting on client" figure on these pages.
 */
export function clientWaits(portfolio: PortfolioRow[]): number {
  return portfolio.reduce((sum, row) => sum + row.waiting_on_client, 0);
}

export interface ClientRequests {
  clientId: string;
  clientName: string;
  /** open requests for this client that no workflow card stands for */
  count: number;
  /** workflow cards on the board that already wait on this client */
  shown: number;
}

/**
 * The client to-dos the board's workflow cards do not show: per client, the open requests beyond the workflows that
 * wait on that client, such as a receipt asked for outside any workflow.
 */
export function requestsBeyond(portfolio: PortfolioRow[], waiting: Workflow[]): ClientRequests[] {
  return portfolio.flatMap((row) => {
    const shown = waiting.filter((wf) => wf.client_id === row.client.id).length;
    const count = row.waiting_on_client - shown;
    return count > 0 ? [{ clientId: row.client.id, clientName: row.client.name, count, shown }] : [];
  });
}

/**
 * The step a workflow is on: the first running, waiting, blocked or failed step, else the first pending one.
 * -1 when every step is finished. Reads the steps the same way as the domain WorkflowStepper.
 */
export function currentStepIndex(steps: WorkflowStep[] | null | undefined): number {
  if (!steps || steps.length === 0) return -1;
  const active = steps.findIndex(
    (step) => step.status === "running" || step.status === "waiting" || step.status === "blocked" || step.status === "failed",
  );
  if (active >= 0) return active;
  return steps.findIndex((step) => step.status === "pending");
}

/**
 * Starts a month-end close (fires the close webhook to Grok Bot) and opens the new workflow.
 * One hook can drive many row buttons: `loading={isBusy(clientId)}`.
 */
export function useStartClose() {
  const router = useRouter();
  const { busy, isBusy, run } = useAction();

  const start = useCallback(
    (clientId: string, period: string, clientName?: string) =>
      run(() => employeeApi.startClose(clientId, period), {
        key: clientId,
        success: `${periodLabel(period)} close started${clientName ? ` for ${clientName}` : ""}`,
        error: "Could not start the close",
        onSuccess: (workflow) => router.push(workflowHref(workflow.id)),
      }),
    [router, run],
  );

  return { start, busy, isBusy };
}
