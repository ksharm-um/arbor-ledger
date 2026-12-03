"use client";

import Link from "next/link";
import { ChevronRight, ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { BotChip, Marker, GuardrailBadge, Money, StatusText } from "@/components/domain";
import { splitReasons } from "@/components/employee/workflows/helpers";
import { isBotId, actorLabel } from "@/lib/bots";
import { dateTime, readableText, timeAgo, titleCase } from "@/lib/format";
import type { Approval } from "@/lib/types";
import { approvalHref, clientHref } from "./helpers";

/** The client on a card's meta line: padded to a finger-sized hit area, pulled back so the line keeps its height. */
const CLIENT_LINK = "-my-1 truncate py-1 text-ink-2 underline-offset-2 transition-colors hover:text-ink hover:underline";

function hasAmount(a: Approval): a is Approval & { amount: number } {
  return a.amount !== null && a.amount !== undefined;
}

function Dot() {
  return (
    <span aria-hidden="true" className="shrink-0 text-ink-4">
      ·
    </span>
  );
}

/** The bot (or person) that raised the decision, in words: "from 06 Controller". */
function RequestedBy({ approval }: { approval: Approval }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      from
      {isBotId(approval.requested_by) ? (
        <BotChip bot={approval.requested_by} className="min-w-0 font-normal text-ink-2" />
      ) : (
        <span className="truncate text-ink-2">{actorLabel(approval.requested_by_label || approval.requested_by)}</span>
      )}
    </span>
  );
}

/** The policies that routed the decision to a person, by code ("POL-B1, POL-B2"); a policy without a code by name. */
export function DecisionRow({
  approval,
  showClient = true,
  waitingOnClient = false,
}: {
  approval: Approval;
  showClient?: boolean;
  /** the client (not the employee) has to act: the row becomes a read-only pointer to the workflow */
  waitingOnClient?: boolean;
}) {
  const a = approval;
  // the API joins the bot's reasons as "First.; Second."; read them as sentences
  const summary = readableText(splitReasons(a.summary).join(" "));
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 @2xl:flex-row @2xl:items-center @2xl:gap-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-5 text-ink-3">
          <GuardrailBadge klass={a.guardrail_class} kind={a.kind} className="text-xs text-ink-2" />
          <Dot />
          <span>{titleCase(a.kind)}</span>
          {waitingOnClient ? <StatusText tone="blue">Waiting on client</StatusText> : null}
          {showClient ? (
            <Link href={clientHref(a.client_id)} className={CLIENT_LINK}>
              {a.client_name}
            </Link>
          ) : null}
        </div>
        <p className="mt-1 text-sm font-medium leading-5 text-ink">{readableText(a.title)}</p>
        {summary ? <p className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-5 text-ink-3">{summary}</p> : null}
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
          <RequestedBy approval={a} />
          <Dot />
          <span className="tabular-nums" title={dateTime(a.requested_at)}>
            {timeAgo(a.requested_at)}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-4 @2xl:flex-col @2xl:items-end @2xl:gap-2">
        {hasAmount(a) ? (
          <Money value={a.amount} className="font-mono text-sm tracking-tight text-ink" />
        ) : (
          <span className="hidden @2xl:block" aria-hidden="true" />
        )}
        <LinkButton size="sm" variant={waitingOnClient ? "secondary" : "primary"} href={approvalHref(a)} iconRight={<ArrowRight />}>
          {waitingOnClient ? "View workflow" : "Open decision"}
        </LinkButton>
      </div>
    </li>
  );
}

/**
 * A decision for the employee, as a compact card in the Command Center's "Needs you" lane: the guardrail class, the
 * kind and the policies that routed it here; what has to be decided and the bot's first reason; for which client,
 * from which bot and since when; the amount and the way in. Everything is visible text: the decision page has the
 * full evidence, every reason and the policy names.
 */
export function DecisionCard({ approval }: { approval: Approval }) {
  const a = approval;
  return (
    <Link href={approvalHref(a)} className="workspace-row">
      <Marker tone={a.guardrail_class === "D" ? "rose" : "amber"} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{readableText(a.title)}</span>
        <span className="mt-1 block text-xs text-ink-3">{a.client_name} · {titleCase(a.kind)}</span>
      </span>
      {hasAmount(a) ? <Money value={a.amount} className="text-sm font-medium" /> : null}
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ink-3" />
    </Link>
  );
}
