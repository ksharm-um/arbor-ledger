"use client";

import { Bot } from "lucide-react";
import { ActorChip, GuardrailBadge, Money, StatusChip } from "@/components/domain";
import { EmptyLine } from "@/components/fx";
import { dateTime, readableText } from "@/lib/format";
import type { Approval, WorkflowDetail } from "@/lib/types";
import { ClientWaiting } from "./ClientWaiting";
import { DecisionPackage } from "./DecisionPackage";
import { newestFirst } from "./helpers";
import { hasOutcome, Outcome } from "./Outcome";
import { CollapsibleSection, SECTION_IDS, type AccountsState } from "./parts";

// ───────────────────────────── decision history ─────────────────────────────
function DecisionHistory({ approvals, defaultOpen }: { approvals: Approval[]; defaultOpen: boolean }) {
  const rows = newestFirst(approvals, (row) => row.decided_at ?? row.requested_at);
  return (
    <CollapsibleSection title="Decision history" count={rows.length} defaultOpen={defaultOpen}>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1.5 py-3.5 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-[1_1_20rem]">
              <div className="flex items-start gap-2.5">
                <GuardrailBadge klass={row.guardrail_class} kind={row.kind} compact className="mt-0.5" />
                <p className="min-w-0 text-sm font-medium leading-5 text-ink">{readableText(row.title)}</p>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pl-[1.625rem] text-xs leading-5 text-ink-3">
                <StatusChip kind="approval" status={row.status} className="text-xs" />
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                {row.decided_by ? (
                  <>
                    <span>Decided by</span>
                    <ActorChip actor={row.decided_by} actorType={row.audience === "client" ? "client" : "employee"} />
                  </>
                ) : (
                  <span>{row.status === "superseded" ? "Replaced by a newer proposal" : "No decision recorded"}</span>
                )}
                {row.decided_at ? <span className="tabular-nums">{dateTime(row.decided_at)}</span> : null}
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span>{row.audience === "client" ? "Client decision" : "Employee decision"}</span>
              </div>
              {row.decision_note ? (
                <p className="ml-[1.625rem] mt-2 border-l-2 border-line-2 pl-3 text-[0.8125rem] leading-5 text-ink-2">
                  <span className="sr-only">Note: </span>&ldquo;{row.decision_note}&rdquo;
                </p>
              ) : null}
            </div>
            {row.amount !== null ? <Money value={row.amount} className="shrink-0 pl-[1.625rem] font-mono text-[0.8125rem] text-ink-2 sm:pl-0" /> : null}
          </li>
        ))}
      </ul>
    </CollapsibleSection>
  );
}

// ───────────────────────────── section ─────────────────────────────
/**
 * The focal object of the page. A package that needs the firm's decision comes first; then whatever waits on the
 * client, read-only; with nothing pending, either a quiet line while the bots work or the outcome once it is finished.
 * The decision history follows.
 */
export function DecisionsSection({
  data,
  accounts,
  onDecided,
}: {
  data: WorkflowDetail;
  accounts: AccountsState;
  onDecided: () => Promise<void> | void;
}) {
  const pending = data.approvals.filter((approval) => approval.status === "pending");
  const mine = pending.filter((approval) => approval.audience === "employee");
  const theirs = pending.filter((approval) => approval.audience === "client");
  const decided = data.approvals.filter((approval) => approval.status !== "pending");
  const status = data.workflow.status;
  const botsWorking = status === "running" || status === "queued";
  const nothingPending = mine.length === 0 && theirs.length === 0;
  const outcome = nothingPending && !botsWorking && hasOutcome(data);

  if (nothingPending && decided.length === 0 && !botsWorking && !outcome) return null;

  return (
    <section id={SECTION_IDS.decisions} aria-label="Decisions" className="min-w-0 scroll-mt-6 space-y-10">
      {mine.length > 1 ? <p className="ui-label -mb-6 text-warn-fg">{mine.length} decisions need you</p> : null}
      {mine.map((approval) => (
        <DecisionPackage key={approval.id} approval={approval} context={data} accounts={accounts} onDecided={onDecided} />
      ))}
      {theirs.map((approval) => (
        <ClientWaiting key={approval.id} approval={approval} context={data} />
      ))}
      {nothingPending && botsWorking ? (
        <EmptyLine icon={<Bot />} className="border-y border-line py-2.5">
          <span className="font-medium text-ink-2">No decision needed right now.</span> The bots are working this workflow. A decision package appears
          here the moment a guardrail routes something to you (class B review or a class D block).
        </EmptyLine>
      ) : null}
      {outcome ? <Outcome data={data} /> : null}
      {decided.length > 0 ? <DecisionHistory approvals={decided} defaultOpen={pending.length === 0} /> : null}
    </section>
  );
}
