"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, Ban, ChevronLeft, ChevronRight, RefreshCw, RotateCcw } from "lucide-react";
import { ActorChip, DriverBadge, Marker, Money, StatusChip } from "@/components/domain";
import { BotFlow, flowFromWorkflow, WhoseMove, WorkingRow } from "@/components/fx";
import { Button, ConfirmDialog, IconButton, LinkButton, ProgressBar } from "@/components/ui";
import { usePortal, useToast } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { BOTS, isBotId } from "@/lib/bots";
import { cn, dateTime, demoNow, readableText, timeAgo } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import type { Approval, BotId, Task, Workflow } from "@/lib/types";
import { canCancel, canRetry, stepProgress, waitedFor } from "./helpers";
import { SECTION_IDS, scrollToSection } from "./parts";

/** Back to the list. The padding and the matching negative margin give it a 32px hit area without moving the words. */
export function BackToWorkflows() {
  return (
    <Link
      href="/employee/workflows"
      className="-mx-1.5 -mt-1.5 mb-3.5 inline-flex items-center gap-1.5 rounded-[var(--r-ctl)] px-1.5 py-1.5 text-[0.8125rem] font-medium leading-5 text-ink-3 transition-colors hover:text-ink"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      All workflows
    </Link>
  );
}

function Dot() {
  return (
    <span aria-hidden="true" className="text-ink-4">
      ·
    </span>
  );
}

/** The current time, refreshed on an interval, for "waiting for 4 min". */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => demoNow().getTime());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(demoNow().getTime()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** At an edge of the steps rail with more steps beyond it: the strip under the scroll button, then the fade. */
const RAIL_CLEAR = "1.75rem";
const RAIL_FADE = "4.5rem";

/**
 * The steps across the top. One row; on a narrow screen the row scrolls sideways inside its own wrapper and opens
 * on the step the workflow is on. An edge with more steps beyond it fades out and carries a small scroll button, so
 * a cut-off step reads as "more this way" rather than as broken text.
 */
function StepsRail({ workflow }: { workflow: Workflow }) {
  const wrap = useRef<HTMLDivElement>(null);
  const flow = useMemo(() => flowFromWorkflow({ steps: workflow.steps }, { viewer: "employee" }), [workflow.steps]);
  const [more, setMore] = useState({ before: false, after: false });

  const scroller = useCallback((): HTMLElement | null => {
    const node = wrap.current?.firstElementChild;
    return node instanceof HTMLElement ? node : null;
  }, []);

  // which edges have steps beyond them, kept current while the rail scrolls or the page resizes
  useEffect(() => {
    const el = scroller();
    if (!el) return;
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth;
      const next = { before: max > 1 && el.scrollLeft > 1, after: max > 1 && el.scrollLeft < max - 1 };
      setMore((prev) => (prev.before === next.before && prev.after === next.after ? prev : next));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [scroller, flow.nodes.length]);

  useEffect(() => {
    const el = scroller();
    const current = wrap.current?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!el || !current) return;
    if (el.scrollWidth <= el.clientWidth + 1) return;
    el.scrollLeft = Math.max(0, current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2);
  }, [scroller, flow.activeId]);

  const page = (direction: 1 | -1) => {
    const el = scroller();
    if (!el) return;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * Math.max(160, el.clientWidth * 0.6), behavior: reduce ? "auto" : "smooth" });
  };

  // a mask, not an overlay: the fade works on any background and never covers a control
  const mask =
    more.before || more.after
      ? `linear-gradient(to right, ${more.before ? `transparent ${RAIL_CLEAR}, black ${RAIL_FADE}` : "black, black"}, ${
          more.after ? `black calc(100% - ${RAIL_FADE}), transparent calc(100% - ${RAIL_CLEAR})` : "black"
        })`
      : undefined;

  return (
    <div className="relative min-w-0">
      <div ref={wrap} className="min-w-0" style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}>
        <BotFlow nodes={flow.nodes} activeId={flow.activeId} orientation="horizontal" viewer="employee" label={`${workflow.type_label} steps`} className="pb-1" />
      </div>
      {more.before ? (
        <IconButton
          label="Show earlier steps"
          variant="outline"
          size="sm"
          icon={<ChevronLeft />}
          onClick={() => page(-1)}
          className="absolute left-0 top-0"
        />
      ) : null}
      {more.after ? (
        <IconButton
          label="Show later steps"
          variant="outline"
          size="sm"
          icon={<ChevronRight />}
          onClick={() => page(1)}
          className="absolute right-0 top-0"
        />
      ) : null}
    </div>
  );
}

/** What a pending decision that blocks the workflow is about, as the status line says it. */
function blockedLead(decision: Approval): { lead: string; body: string | null } {
  if (decision.kind === "bank_change_verification") return { lead: "Blocked: bank details need verification", body: null };
  return { lead: "Blocked until you decide", body: readableText(decision.title) };
}

type NoticeTone = "danger" | "warn" | "muted";

const NOTICE_SURFACE: Record<NoticeTone, string | null> = {
  danger: "border-danger-line bg-danger-soft",
  warn: "border-warn-line bg-warn-soft",
  muted: null,
};

/**
 * One line under the steps: what is happening now, or who the workflow is waiting on and for how long. A workflow
 * that stopped and needs someone (blocked, failed, paused) says so on a surface in the colour of the stop, with the
 * one action that moves it on: Retry, Resume, or the decision that unblocks it.
 */
function NowLine({
  workflow,
  tasks,
  decision,
  retryable,
  retryLabel,
  retryBusy,
  onRetry,
}: {
  workflow: Workflow;
  tasks: Task[];
  /** the pending employee decision this workflow waits on, if any */
  decision: Approval | null;
  retryable: boolean;
  retryLabel: string;
  retryBusy: boolean;
  onRetry: () => void;
}) {
  const now = useNow(30_000);
  const portal = usePortal();
  const steps = workflow.steps ?? [];
  const { total, current } = stepProgress(steps);
  const step = current >= 0 ? steps[current] : null;
  const waited = waitedFor(step?.started_at ?? workflow.updated_at, now);
  const status = workflow.status;

  // A paused workflow waits on a paused bot (or the emergency pause): resuming that bot in AI Workforce puts the
  // workflow back in flight on its own. The roster says whether the pause is still on.
  const paused = status === "paused";
  const stageTask = paused ? (tasks.find((row) => row.stage === workflow.stage) ?? null) : null;
  const pausedBot: BotId | null = stageTask && isBotId(stageTask.bot) ? stageTask.bot : step && isBotId(step.actor) ? step.actor : null;
  const fleet = useApi(() => employeeApi.workforce(), { enabled: paused, topics: ["bots", "admin"], pollMs: 0 });
  const systemPaused = fleet.data?.system_paused ?? portal.meta.system_paused;
  // until the roster has loaded, the pause that stopped the workflow is taken to be on
  const pauseOn = systemPaused || !fleet.data || !pausedBot || (fleet.data.bots.find((bot) => bot.id === pausedBot)?.paused ?? false);

  const retryButton = (label: string) => (
    <Button size="sm" variant="secondary" icon={<RotateCcw />} loading={retryBusy} onClick={onRetry}>
      {label}
    </Button>
  );

  const meta = (...parts: (string | null | undefined | false)[]) => (
    <span className="text-[0.8125rem] leading-5 text-ink-3">
      {parts.filter(Boolean).map((part, index) => (
        <span key={index}>
          {index > 0 ? <span aria-hidden="true" className="text-ink-4"> · </span> : null}
          {part}
        </span>
      ))}
    </span>
  );

  // a stopped workflow: the reason in a sentence, coloured by who has to act
  const notice = (tone: NoticeTone, lead: string, body: ReactNode) => (
    <p className="flex min-w-0 items-start gap-2.5 text-[0.8125rem] leading-5">
      <Marker tone={tone === "danger" ? "rose" : tone === "warn" ? "amber" : "slate"} className="mt-[0.4375rem]" />
      <span className="min-w-0">
        <span className={cn("font-medium", tone === "danger" ? "text-danger-fg" : tone === "warn" ? "text-warn-fg" : "text-ink-2")}>{lead}</span>
        {body ? (
          <>
            <span aria-hidden="true" className="text-ink-3">
              {" · "}
            </span>
            <span className="whitespace-pre-line break-words text-ink-2">{body}</span>
          </>
        ) : null}
      </span>
    </p>
  );

  /** set by the branches that show a stopped workflow: the surface the line sits on */
  let stop: NoticeTone | null = null;
  let content: ReactNode;
  let action: ReactNode = null;
  if (status === "blocked" && decision) {
    // the package below explains the block in full and holds the only way out: point at it, do not repeat it
    const { lead, body } = blockedLead(decision);
    stop = "danger";
    content = notice(stop, lead, body);
    action = (
      <Button size="sm" variant="secondary" icon={<ArrowDown />} onClick={() => scrollToSection(SECTION_IDS.decisions)}>
        Go to decision
      </Button>
    );
  } else if (workflow.error) {
    stop = "danger";
    content = notice(stop, status === "blocked" ? "This workflow is blocked" : "This workflow hit an error", readableText(workflow.error));
    action = retryable ? retryButton(retryLabel) : null;
  } else if (status === "paused") {
    stop = "warn";
    const name = pausedBot ? BOTS[pausedBot].name : null;
    content = notice(
      stop,
      "This workflow is paused",
      !pauseOn
        ? "No bot will pick it up until it is resumed."
        : systemPaused
          ? "The emergency pause is on, so no bot starts new work. Resume all bots in AI Workforce and this workflow continues on its own."
          : name
            ? `${name} is paused in AI Workforce, so no bot picks up this step. Resume ${name} there and this workflow continues on its own.`
            : "Its bot is paused in AI Workforce. Resume that bot there and this workflow continues on its own.",
    );
    // while the pause is on, Resume here is refused: the way on is to resume the bot (its inspector opens from the link)
    action = pauseOn ? (
      <LinkButton
        size="sm"
        variant="secondary"
        iconRight={<ArrowRight />}
        href={pausedBot && !systemPaused ? `/employee/workforce#${pausedBot}` : "/employee/workforce"}
      >
        Open AI Workforce
      </LinkButton>
    ) : retryable ? (
      retryButton("Resume")
    ) : null;
  } else if (status === "running") {
    const task = tasks.find((row) => row.status === "running") ?? null;
    const bot = step && isBotId(step.actor) ? step.actor : (task?.bot ?? undefined);
    content = (
      <WorkingRow
        bot={bot}
        label={task ? readableText(task.title) : step ? `${step.label}: working now` : "Working now"}
        detail={step ? `${step.label} · step ${current + 1} of ${total}${step.summary ? ` · ${readableText(step.summary)}` : ""}` : undefined}
        since={step?.started_at}
        className="w-full"
      />
    );
  } else if (status === "queued") {
    content = <WorkingRow label="Queued for the bots" detail="The Chief of Staff bot picks it up in a moment." className="w-full" />;
  } else if (status === "awaiting_employee") {
    content = (
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <WhoseMove who="employee" label="Waiting on you" />
        {meta(workflow.stage_label, waited ? `for ${waited}` : null)}
      </p>
    );
  } else if (status === "awaiting_client") {
    content = (
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <WhoseMove who="client" label={`Waiting on ${workflow.client_name}`} />
        {meta(workflow.stage_label, waited ? `for ${waited}` : null)}
      </p>
    );
  } else if (status === "completed") {
    content = (
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <WhoseMove who="done" label="Completed" />
        {meta(`All ${total} steps finished`, dateTime(workflow.updated_at))}
      </p>
    );
  } else if (status === "blocked") {
    stop = "danger";
    content = notice(stop, "This workflow is blocked", readableText(step?.summary) || null);
    action = retryable ? retryButton(retryLabel) : null;
  } else {
    const stopped = steps.find((row) => row.status === "failed" || row.status === "blocked") ?? null;
    const word = status === "cancelled" ? "Cancelled" : status === "rejected" ? "Rejected" : "Failed";
    // a failed workflow still needs someone; a cancelled or rejected one is finished and stays quiet
    stop = status === "failed" ? "danger" : "muted";
    content = notice(stop, `${word} at ${workflow.stage_label}`, readableText(stopped?.summary) || null);
    action = status === "failed" && retryable ? retryButton(retryLabel) : null;
  }

  const surface = stop ? NOTICE_SURFACE[stop] : null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-2",
        surface ? cn("mt-4 rounded-[var(--r-ctl)] border px-4 py-3", surface) : "mt-4 min-h-14 border-y border-line py-3",
      )}
    >
      <div className="flex min-w-0 flex-[1_1_20rem] items-center">{content}</div>
      {action ? <div className="flex shrink-0 items-center">{action}</div> : null}
    </div>
  );
}

/**
 * The top of the workflow detail: what this is (id, title, client, type, driver, overall progress), the actions on
 * it, the steps across the top and one line saying what is happening now.
 */
export function WorkflowHeader({
  workflow,
  tasks,
  approvals,
  refreshing,
  onRefresh,
}: {
  workflow: Workflow;
  tasks: Task[];
  /** the workflow's approvals: a pending one is decided, not retried */
  approvals: Approval[];
  refreshing: boolean;
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const retry = useAction();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const pending = approvals.filter((approval) => approval.status === "pending");
  const decision = pending.find((approval) => approval.audience === "employee") ?? null;
  // the API refuses a retry while any decision is pending ("decide it instead of retrying"), so none is offered then
  const retryable = canRetry(workflow.status) && pending.length === 0;
  const cancellable = canCancel(workflow.status);
  const retryLabel = workflow.status === "paused" ? "Resume" : "Retry";
  const { total, current } = stepProgress(workflow.steps);
  const percent = Math.round(Math.min(1, Math.max(0, workflow.progress)) * 100);

  const runRetry = () =>
    retry.run(() => employeeApi.retryWorkflow(workflow.id), {
      error: "Retry did not start",
      onSuccess: (next) => {
        toast({
          title: workflow.status === "paused" ? "Workflow resumed" : "Retry started",
          description: `${next.id} is ${next.status_label.toLowerCase()}. The bots pick it up from ${next.stage_label}.`,
          tone: "success",
        });
        void onRefresh();
      },
    });

  const cancel = async () => {
    try {
      await employeeApi.cancelWorkflow(workflow.id);
    } catch (err) {
      const error = err instanceof Error ? err : new Error("The workflow could not be cancelled.");
      toast({ title: "Cancel did not go through", description: error.message, tone: "error" });
      throw error;
    }
    toast({
      title: "Workflow cancelled",
      description: "Bots stop working on it and pending decisions are withdrawn. The audit trail is kept.",
      tone: "success",
    });
    await onRefresh();
  };

  return (
    <div>
      <BackToWorkflows />
      <header className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
        <div className="min-w-0 flex-[1_1_30rem]">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] leading-5 text-ink-3">
            <span className="font-mono text-xs text-ink-2">{workflow.id}</span>
            <Dot />
            <span>{workflow.type_label}</span>
            <Dot />
            <DriverBadge driver={workflow.driver} label={workflow.driver_label} />
          </p>
          <h1 className="ui-title mt-2 text-balance text-[calc(1.375rem*var(--title-scale))] sm:text-[calc(1.75rem*var(--title-scale))]">
            {readableText(workflow.title)}
          </h1>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[0.8125rem] leading-5 text-ink-3">
            <Link
              href={`/employee/clients/${workflow.client_id}`}
              className="-mx-1.5 -my-1.5 rounded-[7px] px-1.5 py-1.5 font-medium text-ink-2 underline decoration-line-2 underline-offset-[3px] -outline-offset-4 transition-colors hover:text-ink hover:decoration-ink-3"
            >
              {workflow.client_name}
            </Link>
            {workflow.amount !== null ? (
              <>
                <Dot />
                <Money value={workflow.amount} className="text-ink-2" />
              </>
            ) : null}
            <Dot />
            <StatusChip kind="risk" status={workflow.risk} />
            <Dot />
            <span className="inline-flex flex-wrap items-center gap-1.5">
              Started by <ActorChip actor={workflow.created_by} className="text-ink-2" />
              <time dateTime={workflow.created_at} title={dateTime(workflow.created_at)} className="tabular-nums">
                {timeAgo(workflow.created_at)}
              </time>
            </span>
            <Dot />
            <span className="tabular-nums" title={dateTime(workflow.updated_at)}>
              updated {timeAgo(workflow.updated_at)}
            </span>
          </p>
        </div>

        <div className="flex flex-col items-start gap-4 @3xl:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <IconButton label="Refresh" variant="outline" icon={<RefreshCw />} loading={refreshing} onClick={() => void onRefresh()} />
            {/* Retry / Resume sit in the status line under the steps, next to the reason the workflow stopped */}
            {cancellable ? (
              <Button variant="secondary" icon={<Ban />} disabled={retry.busy} onClick={() => setConfirmCancel(true)}>
                Cancel workflow
              </Button>
            ) : null}
          </div>
          {total > 0 ? (
            <div className="flex items-center gap-3 text-xs leading-4 text-ink-3">
              <span className="tabular-nums">{current >= 0 ? `Step ${current + 1} of ${total}` : `${total} of ${total} steps`}</span>
              <ProgressBar value={workflow.progress} tone="slate" className="w-28" label={`Workflow ${percent}% complete`} />
              <span className="w-8 text-right font-mono tabular-nums text-ink-2">{percent}%</span>
            </div>
          ) : null}
        </div>
      </header>

      <div className="mt-7 border-t border-line pt-5">
        <StepsRail workflow={workflow} />
      </div>
      <NowLine
        workflow={workflow}
        tasks={tasks}
        decision={decision}
        retryable={retryable}
        retryLabel={retryLabel}
        retryBusy={retry.busy}
        onRetry={() => void runRetry()}
      />

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        tone="danger"
        title="Cancel this workflow?"
        description={`${workflow.id} stops where it is (${workflow.stage_label}). Nothing that already posted is reversed, and the audit trail is kept.`}
        confirmLabel="Cancel workflow"
        cancelLabel="Keep it running"
        onConfirm={cancel}
      />
    </div>
  );
}
