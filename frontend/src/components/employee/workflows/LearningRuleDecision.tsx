"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { RuleSummary, StatusChip, TestResults } from "@/components/domain";
import { Disclosure, Button, Callout, ConfirmDialog, ErrorState, LinkButton, LoadingBlock } from "@/components/ui";
import { readableText } from "@/lib/format";
import { EvidenceList, ExactAction, Impact, Policy, Recommendation } from "./package-parts";
import { DecisionBar, DocumentFlags, SectionLabel, type ControlProps } from "./parts";

/** Class B learning deployment: a rule the Learning bot proposed from a human decision, with its test run. */
export function LearningRuleDecision({ approval, context, detail, decision }: ControlProps) {
  const allowed = approval.allowed_decisions;
  const rule = detail.data?.rule ?? (context.rule && (!approval.rule_id || context.rule.id === approval.rule_id) ? context.rule : null);
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const failed = rule?.test_results?.failed ?? 0;

  return (
    <>
      <div className="space-y-9 px-5 pb-8 pt-6">
        {rule ? (
          <>
            <div className="min-w-0">
              <SectionLabel
                aside={
                  <>
                    <span className="font-mono text-ink-3">{rule.id}</span>
                    <StatusChip kind="rule" status={rule.status} />
                  </>
                }
              >
                Proposed rule
              </SectionLabel>
              <p className="text-[0.9375rem] font-semibold leading-6 text-ink">{readableText(rule.title)}</p>
              <RuleSummary rule={rule} className="mt-2" />
              {rule.description ? <p className="mt-3 max-w-3xl text-[0.8125rem] leading-5 text-ink-3">{readableText(rule.description)}</p> : null}
            </div>
      <div className="px-5 py-3"><Disclosure title="Rule test results">
            <div className="min-w-0">
              <SectionLabel>Evaluation before deployment</SectionLabel>
              <TestResults run={rule.test_results} />
            </div>
      </Disclosure></div>
            {failed > 0 ? (
              <Callout tone="warning" title={`${failed} test case${failed === 1 ? "" : "s"} failed`}>
                Publishing a rule with failing cases means bots may code some items differently from past human decisions.
              </Callout>
            ) : null}
          </>
        ) : detail.loading ? (
          <div className="rounded-[var(--r-ctl)] border border-line p-4">
            <LoadingBlock rows={4} />
          </div>
        ) : detail.error ? (
          <ErrorState error={detail.error} onRetry={() => void detail.refresh()} title="The proposed rule did not load" />
        ) : (
          <p className="rounded-[var(--r-ctl)] border border-dashed border-line-2 px-3 py-4 text-sm text-ink-3">No rule is attached to this decision.</p>
        )}

        <Disclosure title="Supporting evidence">
        <DocumentFlags doc={detail.data?.document ?? context.document} />

        <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
          <Recommendation approval={approval} />
          <Impact approval={approval} />
          <Policy approval={approval} />
          <ExactAction approval={approval} />
        </div>
        <EvidenceList approval={approval} context={context} />
        </Disclosure>
      </div>

      <DecisionBar
        hint="Published rules are versioned. You can test, roll back or reject them later in Knowledge."
        primary={
          allowed.includes("approve") ? (
            <Button icon={<Check />} loading={decision.busyKey === "approve"} disabled={decision.busy} onClick={() => setDialog("approve")}>
              Approve and publish
            </Button>
          ) : null
        }
      >
        <LinkButton href="/employee/knowledge" variant="ghost">
          Open Knowledge
        </LinkButton>
        {allowed.includes("reject") ? (
          <Button variant="secondary" icon={<X />} disabled={decision.busy} loading={decision.busyKey === "reject"} onClick={() => setDialog("reject")}>
            Reject rule
          </Button>
        ) : null}
      </DecisionBar>

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title="Publish this rule?"
        description={
          <>
            {rule ? <span className="font-mono">{rule.id}</span> : "The rule"} goes live: bots apply it to matching items from now on
            {failed > 0 ? `, although ${failed} test case${failed === 1 ? "" : "s"} failed` : ""}. You can roll it back in Knowledge.
          </>
        }
        confirmLabel="Approve and publish"
        onConfirm={() => decision.submit("approve", { decision: "approve" })}
      />
      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title="Reject this rule?"
        description="The rule is not deployed. Bots keep routing matching items to employee review."
        confirmLabel="Reject rule"
        noteLabel="Why is this rule wrong or too broad?"
        noteRequired
        onConfirm={(note) => decision.submit("reject", { decision: "reject", note })}
      />
    </>
  );
}
