"use client";

import { actorLabel } from "@/lib/bots";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { GuardrailBadge, Marker } from "@/components/domain";
import { Button, Disclosure, Drawer } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { dateLong, dateTime, money, readableText } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ApprovalKind, Approval, WorkflowDetail } from "@/lib/types";
import { BankChangeVerification } from "./BankChangeVerification";
import { CloseSignoff } from "./CloseSignoff";
import { GenericDecision } from "./GenericDecision";
import { JournalEntryReview } from "./JournalEntryReview";
import { LearningRuleDecision } from "./LearningRuleDecision";
import type { AccountsState, ControlProps } from "./parts";
import { useDecision } from "./use-decision";

const DETAIL_KINDS: ApprovalKind[] = ["journal_entry_review", "bank_change_verification", "close_signoff", "learning_rule"];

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
  const [open, setOpen] = useState(false);
  const decision = useDecision(approval, onDecided);
  const detail = useApi(() => employeeApi.approval(approval.id), {
    deps: [approval.id],
    topics: ["approvals", "finance", "documents", "knowledge"],
    pollMs: 12000,
    enabled: open && DETAIL_KINDS.includes(approval.kind),
  });
  const control: ControlProps = { approval, context, detail, decision };
  const title = readableText(approval.title);
  const summary = readableText(approval.summary).replace(/\.\s*;\s*/g, ". ").replace(/;\s*/g, ". ");
  const blocked = approval.guardrail_class === "D";

  return (
    <>
      <section id={approval.id} aria-label={title} className="workspace-row ui-card flex-wrap">
        <Marker tone={blocked ? "rose" : "amber"} />
        <div className="min-w-0 flex-[1_1_16rem]">
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-sm text-ink-3">{blocked ? "On hold for verification" : "Waiting for your review"}</p>
        </div>
        <Button aria-haspopup="dialog" iconRight={<ChevronRight />} onClick={() => setOpen(true)}>Review decision</Button>
      </section>
      <Drawer open={open} onClose={() => setOpen(false)} dismissible={!decision.busy} width="lg" padded={false} title={title}
        subtitle={[approval.client_name, approval.amount !== null ? money(approval.amount) : null, approval.due_date ? `Due ${dateLong(approval.due_date)}` : null].filter(Boolean).join(" · ")}>
        <div className="@container">
          <div className="space-y-4 px-5 pt-5">
            {summary ? <p className="text-base leading-6">{summary}</p> : null}
            <Disclosure title="Decision details">
              <GuardrailBadge klass={approval.guardrail_class} kind={approval.kind} />
              {approval.policy ? <p className="text-sm">{approval.policy}</p> : null}
              <p className="text-sm text-ink-3">{actorLabel(approval.requested_by_label || approval.requested_by)} · {dateTime(approval.requested_at)} · {approval.id}</p>
            </Disclosure>
          </div>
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
        </div>
      </Drawer>
    </>
  );
}
