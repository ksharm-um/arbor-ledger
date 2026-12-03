"use client";

import { useState, type ReactNode } from "react";
import { Check, FlaskConical, Undo2, X } from "lucide-react";
import { Button, Callout, ConfirmDialog } from "@/components/ui";
import { ruleSentence } from "@/components/domain";
import { useToast } from "@/components/providers/portal";
import { readableText } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import type { Rule } from "@/lib/types";

type Dialog = "approve" | "reject" | "rollback" | null;
type Size = "sm" | "md";

export interface RuleActionsState {
  rule: Rule;
  /** any action of this rule is in flight */
  busy: boolean;
  approving: boolean;
  testing: boolean;
  /** Approve and publish: a clean test run publishes straight away, anything else asks first */
  approve: () => void;
  runTests: () => void;
  /** opens the reject dialog */
  reject: () => void;
  /** opens the roll back dialog */
  rollBack: () => void;
  /** the three confirm dialogs; render them once next to the buttons */
  dialogs: ReactNode;
}

/**
 * The actions an employee may take on a rule, by status:
 *   proposed    -> Approve and publish · Run tests · Reject
 *   published   -> Run tests · Roll back
 *   anything else (approved, rejected, rolled back) -> Run tests
 * Each place that shows a rule (a review queue panel, the rule drawer) holds its own state and dialogs.
 * `onChanged` receives the rule as the API returned it.
 */
export function useRuleActions(rule: Rule, onChanged: (rule: Rule) => void): RuleActionsState {
  const { toast } = useToast();
  const test = useAction();
  const approve = useAction();
  const [dialog, setDialog] = useState<Dialog>(null);
  const busy = test.busy || approve.busy;

  const tests = rule.test_results;
  const untested = tests === null;
  const failing = tests !== null && tests.failed > 0;

  const runTests = () => {
    void test.run(() => employeeApi.testRule(rule.id), {
      error: "Tests did not run",
      onSuccess: (updated) => {
        const run = updated.test_results;
        toast(
          run
            ? run.failed === 0
              ? { title: `All ${run.total} test cases passed`, description: `${updated.id} · ${readableText(updated.title)}`, tone: "success" }
              : {
                  title: `${run.failed} of ${run.total} test cases failed`,
                  description: `${updated.id} · ${readableText(updated.title)}`,
                  tone: "warning",
                }
            : { title: "Tests ran", description: `${updated.id} recorded no cases`, tone: "info" },
        );
        onChanged(updated);
      },
    });
  };

  const publish = () =>
    approve.run(() => employeeApi.approveRule(rule.id), {
      success: `${rule.id} approved and published`,
      error: "Rule was not published",
      onSuccess: onChanged,
    });

  /** For the confirm dialogs: toast either way, and rethrow so the dialog stays open with the reason. */
  const confirmed = async (call: () => Promise<Rule>, done: string, failed: string) => {
    let updated: Rule;
    try {
      updated = await call();
    } catch (err) {
      toast({ title: failed, description: err instanceof Error ? err.message : undefined, tone: "error" });
      throw err;
    }
    toast({ title: done, description: updated.title, tone: "success" });
    onChanged(updated);
  };

  const dialogs = (
    <>
      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title={failing ? "Publish with failing tests?" : "Publish without a test run?"}
        description={ruleSentence(rule)}
        confirmLabel="Approve and publish"
        noteLabel="Sign-off note"
        notePlaceholder="Why this is safe to publish"
        onConfirm={(note) =>
          confirmed(
            () => employeeApi.approveRule(rule.id, note || undefined),
            `${rule.id} approved and published`,
            "Rule was not published",
          )
        }
      >
        <Callout tone="warning">
          {tests !== null && tests.failed > 0
            ? `${tests.failed} of ${tests.total} test cases fail. Once published, bots apply this rule to matching work.`
            : "This rule has not been evaluated yet. The cases run when you publish, but you will not have seen the result. Use Run tests first to review them."}
        </Callout>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title={`Reject ${rule.id}?`}
        description="The proposal is closed and bots never apply it. Your reason is kept in the rule's history and goes back to the Learning Bot."
        confirmLabel="Reject rule"
        noteLabel="Reason"
        notePlaceholder="e.g. Too broad: this vendor also sells consumables."
        noteRequired
        onConfirm={(note) => confirmed(() => employeeApi.rejectRule(rule.id, note), `${rule.id} rejected`, "Rule was not rejected")}
      />

      <ConfirmDialog
        open={dialog === "rollback"}
        onClose={() => setDialog(null)}
        tone="danger"
        title={`Roll back ${rule.id}?`}
        description="Bots stop applying this rule immediately. Entries it already produced are not changed; matching work goes back to employee review."
        confirmLabel="Roll back rule"
        noteLabel="Reason"
        notePlaceholder="e.g. Misclassified two invoices last week."
        noteRequired
        onConfirm={(note) =>
          confirmed(() => employeeApi.rollbackRule(rule.id, note), `${rule.id} rolled back`, "Rule was not rolled back")
        }
      />
    </>
  );

  return {
    rule,
    busy,
    approving: approve.busy,
    testing: test.busy,
    approve: () => {
      // a clean test run publishes straight away; anything else asks first
      if (untested || failing) setDialog("approve");
      else void publish();
    },
    runTests,
    reject: () => setDialog("reject"),
    rollBack: () => setDialog("rollback"),
    dialogs,
  };
}

// ───────────────────────────── the buttons ─────────────────────────────
// Each renders only for the statuses it applies to.

export function ApproveButton({ actions, size = "sm", className }: { actions: RuleActionsState; size?: Size; className?: string }) {
  if (actions.rule.status !== "proposed") return null;
  return (
    <Button
      size={size}
      icon={<Check />}
      loading={actions.approving}
      disabled={actions.busy && !actions.approving}
      onClick={actions.approve}
      className={className}
    >
      Approve and publish
    </Button>
  );
}

export function RunTestsButton({
  actions,
  size = "sm",
  variant = "secondary",
  className,
}: {
  actions: RuleActionsState;
  size?: Size;
  variant?: "secondary" | "ghost";
  className?: string;
}) {
  return (
    <Button
      size={size}
      variant={variant}
      icon={<FlaskConical />}
      loading={actions.testing}
      disabled={actions.busy && !actions.testing}
      onClick={actions.runTests}
      className={className}
    >
      Run tests
    </Button>
  );
}

export function RejectButton({ actions, size = "sm" }: { actions: RuleActionsState; size?: Size }) {
  if (actions.rule.status !== "proposed") return null;
  return (
    <Button size={size} variant="secondary" icon={<X />} disabled={actions.busy} onClick={actions.reject}>
      Reject
    </Button>
  );
}

export function RollBackButton({ actions, size = "sm" }: { actions: RuleActionsState; size?: Size }) {
  if (actions.rule.status !== "published") return null;
  return (
    <Button size={size} variant="secondary" icon={<Undo2 />} disabled={actions.busy} onClick={actions.rollBack}>
      Roll back
    </Button>
  );
}
