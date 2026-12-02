"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { BotChip, DriverBadge, Money, StatusChip } from "@/components/domain";
import { SegmentBar, WorkingBorder, type MeterTone } from "@/components/fx";
import { BOTS, isBotId } from "@/lib/bots";
import { dateTime, readableText, timeAgo } from "@/lib/format";
import type { Workflow } from "@/lib/types";
import { clientHref, currentStepIndex, workflowHref } from "./helpers";

const BLOCKED_STATUSES = new Set<Workflow["status"]>(["blocked", "failed", "paused"]);

/** Whose move the workflow is, as the tone of its progress bar. */
function toneOf(wf: Workflow): MeterTone {
  if (BLOCKED_STATUSES.has(wf.status)) return "danger";
  if (wf.status === "awaiting_client") return "info";
  if (wf.status === "awaiting_employee") return "warn";
  return "accent";
}

/**
 * A workflow as a compact card on the Command Center board: title, client, type and driver, the stage as a segment
 * bar, who has it now (the bot at work, or the person it waits on), and one way in. While a bot is working on it a
 * light travels the border. Blocked work says why and offers Resolve; everything else offers Open.
 */
export function WorkflowCard({ workflow }: { workflow: Workflow }) {
  const wf = workflow;
  const steps = wf.steps ?? [];
  const index = currentStepIndex(steps);
  const step = index >= 0 ? steps[index] : null;
  const working = wf.status === "running";
  const blocked = BLOCKED_STATUSES.has(wf.status);
  const botName = step && isBotId(step.actor) ? BOTS[step.actor].name : null;
  const title = readableText(wf.title);

  return (
    <WorkingBorder
      active={working}
      label={botName ? `${botName} bot is working on this` : "A bot is working on this"}
      className="h-full"
    >
      <article className="ui-card flex h-full flex-col p-3.5" aria-label={title}>
        {/* both links are padded to a finger-sized hit area; the title is pulled back so the card keeps its rhythm */}
        <Link
          href={workflowHref(wf.id)}
          className="-my-1 line-clamp-2 py-1 text-[0.8125rem] font-medium leading-5 text-ink underline-offset-2 hover:underline"
        >
          {title}
        </Link>
        <p className="mt-0.5 text-xs leading-5 text-ink-3">
          <Link href={clientHref(wf.client_id)} className="py-1.5 text-ink-2 underline-offset-2 transition-colors hover:text-ink hover:underline">
            {wf.client_name}
          </Link>
          <span aria-hidden="true" className="text-ink-4">
            {" · "}
          </span>
          {wf.type_label}
          <span aria-hidden="true" className="text-ink-4">
            {" · "}
          </span>
          <DriverBadge driver={wf.driver} label={wf.driver_label} />
        </p>

        {steps.length > 0 ? (
          <SegmentBar
            className="mt-3"
            size="xs"
            total={steps.length}
            value={index >= 0 ? index : steps.length}
            activeIndex={working && index >= 0 ? index : null}
            tone={toneOf(wf)}
            label={wf.type_label}
          />
        ) : null}

        <div className="mt-2 flex min-w-0 items-center justify-between gap-3 text-xs leading-5">
          <span className="flex min-w-0 items-center gap-1.5 text-ink-3">
            {working && step ? (
              <BotChip bot={step.actor} size="sm" className="shrink-0 text-ink-2" />
            ) : (
              <StatusChip kind="workflow" status={wf.status} viewer="employee" className="shrink-0 text-xs" />
            )}
            {step ? (
              <>
                <span aria-hidden="true" className="shrink-0 text-ink-4">
                  ·
                </span>
                <span className="truncate">{step.label}</span>
              </>
            ) : null}
          </span>
          {step ? (
            <span className="shrink-0 font-mono text-[0.6875rem] tabular-nums text-ink-3" title={`Step ${index + 1} of ${steps.length}`}>
              {index + 1}/{steps.length}
            </span>
          ) : null}
        </div>

        {blocked ? <p className="mt-2 line-clamp-3 text-xs leading-[1.125rem] text-ink-2">{readableText(wf.error) || wf.status_label}</p> : null}

        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="flex min-w-0 items-center gap-1.5 text-xs leading-5 text-ink-3">
            {wf.amount !== null && wf.amount !== undefined ? (
              <>
                <Money value={wf.amount} className="font-mono tracking-tight text-ink-2" />
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
              </>
            ) : null}
            <span className="truncate tabular-nums" title={`Updated ${dateTime(wf.updated_at)}`}>
              {timeAgo(wf.updated_at)}
            </span>
          </span>
          <LinkButton size="sm" variant="secondary" href={workflowHref(wf.id)} iconRight={<ArrowRight />} className="shrink-0">
            {blocked ? "Resolve" : "Open"}
          </LinkButton>
        </div>
      </article>
    </WorkingBorder>
  );
}
