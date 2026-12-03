"use client";

import { BotChip, GuardrailBadge } from "@/components/domain";
import { Figure, Panel, type MeterTone } from "@/components/fx";
import { employeeApi } from "@/lib/api";
import { GUARDRAILS } from "@/lib/bots";
import { cn, dateLong, dateTime, readableText, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ApprovalKind, Approval, GuardrailClass, WorkflowDetail } from "@/lib/types";
import { BankChangeVerification } from "./BankChangeVerification";
import { CloseSignoff } from "./CloseSignoff";
import { GenericDecision } from "./GenericDecision";
import { JournalEntryReview } from "./JournalEntryReview";
import { LearningRuleDecision } from "./LearningRuleDecision";
import type { AccountsState, ControlProps } from "./parts";
import { useDecision } from "./use-decision";

/** Whose move it is, by guardrail class: A the machine, B the firm, C the client, D blocked. */
const CLASS_TONE: Record<GuardrailClass, { tone: MeterTone; text: string }> = {
  A: { tone: "ok", text: "text-ok-fg" },
  B: { tone: "warn", text: "text-warn-fg" },
  C: { tone: "info", text: "text-info-fg" },
  D: { tone: "danger", text: "text-danger-fg" },
};

/** Kinds whose controls need the full approval detail (entry, vendor, close workpapers, rule). */
const DETAIL_KINDS: ApprovalKind[] = ["journal_entry_review", "bank_change_verification", "close_signoff", "learning_rule"];

/**
 * A decision package: the one thing a person must decide, as the focal object of the page. The header says what is
 * asked and under which guardrail; the body (by kind) lays the proposal beside its evidence; the footer holds every
 * action together, the primary last.
 */
export function DecisionPackage({
  approval,
  context,
  accounts,
  onDecided,
}: {
  approval: Approval;
  context: WorkflowDetail;
  accounts: AccountsState;
  onDecided: () => Promise<void> | void;
}) {
  const klass = approval.guardrail_class;
  const look = CLASS_TONE[klass] ?? CLASS_TONE.B;
  const guardrail = GUARDRAILS[klass];
  const decision = useDecision(approval, onDecided);
  const detail = useApi(() => employeeApi.approval(approval.id), {
    deps: [approval.id],
    topics: ["approvals", "finance", "documents", "knowledge"],
    pollMs: 12000,
    enabled: DETAIL_KINDS.includes(approval.kind),
  });
  const control: ControlProps = { approval, context, detail, decision };
  const headingId = `decision-${approval.id}`;
  const policy = approval.policy || guardrail?.description || "";

  return (
    <Panel
      padded={false}
      tone={look.tone}
      role="region"
      aria-labelledby={headingId}
      className="@container scroll-mt-6 overflow-clip"
    >
      <header className="px-5 pb-6 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 text-[0.8125rem] leading-5">
            <GuardrailBadge klass={klass} kind={approval.kind} className="shrink-0" />
            {policy ? (
              <>
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span className="min-w-0 truncate text-ink-3" title={policy}>
                  {policy}
                </span>
              </>
            ) : null}
          </div>
          <p className={cn("shrink-0 text-[0.8125rem] font-medium leading-5", look.text)}>
            {klass === "D" ? "Blocked until you decide" : "Needs your decision"}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 flex-[1_1_22rem]">
            <h2 id={headingId} className="text-balance text-lg font-semibold leading-7 tracking-[-0.015em] text-ink">
              {readableText(approval.title)}
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
              <span>Requested by</span>
              <BotChip bot={approval.requested_by} />
              <time dateTime={approval.requested_at} title={dateTime(approval.requested_at)} className="tabular-nums">
                {timeAgo(approval.requested_at)}
              </time>
              <span aria-hidden="true" className="text-ink-4">
                ·
              </span>
              <span className="font-mono">{approval.id}</span>
            </p>
          </div>
          {approval.amount !== null || approval.due_date ? (
            <div className="shrink-0 @lg:text-right">
              {approval.amount !== null ? <Figure value={approval.amount} className="ui-figure block text-[1.75rem]" /> : null}
              {approval.due_date ? <p className="mt-1.5 text-xs leading-4 text-ink-3">Due {dateLong(approval.due_date)}</p> : null}
            </div>
          ) : null}
        </div>
      </header>

      <div className="border-t border-line" />

      {approval.kind === "journal_entry_review" ? (
        <JournalEntryReview {...control} accounts={accounts} />
      ) : approval.kind === "bank_change_verification" ? (
        <BankChangeVerification {...control} />
      ) : approval.kind === "close_signoff" ? (
        <CloseSignoff {...control} />
      ) : approval.kind === "learning_rule" ? (
        <LearningRuleDecision {...control} />
      ) : (
        <GenericDecision {...control} />
      )}
    </Panel>
  );
}
