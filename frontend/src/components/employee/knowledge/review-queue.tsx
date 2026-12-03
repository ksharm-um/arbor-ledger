"use client";

import { actorLabel } from "@/lib/bots";
import { ArrowUpRight, Inbox } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { ActorChip, GuardrailBadge, RuleSummary, StatusChip, TestResults } from "@/components/domain";
import { EmptyLine, Panel, RefText, Section } from "@/components/fx";
import { useAction } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import { dateTime, readableText, timeAgo, toDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Feedback, Knowledge, Rule } from "@/lib/types";
import { FeedbackDiff } from "./feedback-diff";
import { ApproveButton, RejectButton, RunTestsButton, useRuleActions } from "./rule-actions";

const KIND: Record<Feedback["kind"], string> = {
  correction: "Correction",
  confirmation: "Confirmation",
  rejection: "Rejection",
  client_preference: "Client preference",
  explanation: "Client explanation",
};

/** What kind of feedback it is, in words. The kind is not anybody's move, so it carries no colour. */
export function FeedbackKind({ kind, className }: { kind: Feedback["kind"]; className?: string }) {
  return <span className={cn("font-medium text-ink-2", className)}>{KIND[kind] ?? kind}</span>;
}

function newestFirst<T>(items: T[], at: (item: T) => string | null): T[] {
  return [...items].sort((a, b) => (toDate(at(b))?.getTime() ?? 0) - (toDate(at(a))?.getTime() ?? 0));
}

export function WorkflowLink({ id, className }: { id: string; className?: string }) {
  return (
    <LinkButton
      href={`/employee/workflows/${encodeURIComponent(id)}`}
      variant="ghost"
      size="sm"
      iconRight={<ArrowUpRight />}
      className={className}
    >
      Workflow <span className="font-mono text-xs tracking-[-0.01em]">{id}</span>
    </LinkButton>
  );
}

function When({ at }: { at: string }) {
  return (
    <time dateTime={at} title={dateTime(at)}>
      {timeAgo(at)}
    </time>
  );
}

// ───────────────────────────── a proposed rule: the decision ─────────────────────────────
function ProposedRulePanel({
  rule,
  source,
  onChanged,
  onOpen,
}: {
  rule: Rule;
  source: Feedback | null;
  onChanged: (rule: Rule) => void;
  onOpen: (ruleId: string) => void;
}) {
  const actions = useRuleActions(rule, onChanged);

  const evaluation = (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <h4 className="ui-label">Evaluation</h4>
      <TestResults run={rule.test_results} className="mt-2" />
    </div>
  );

  return (
    <Panel tone="warn" padded={false} className="@container">
      <div className="px-4 pb-4 pt-4 sm:px-5 sm:pt-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <RefText className="text-ink-2">{rule.id}</RefText>
            <StatusChip kind="rule" status={rule.status} />
          </div>
          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-5 text-ink-3">
            <span>Proposed by</span>
            <ActorChip actor={rule.proposed_by} />
            <span aria-hidden="true">·</span>
            <When at={rule.created_at} />
          </p>
        </div>
        <h3 className="mt-2.5 text-[0.9375rem] font-semibold leading-6 tracking-tight text-ink">{readableText(rule.title)}</h3>
        <RuleSummary rule={rule} className="mt-1 max-w-3xl" />
        {rule.description ? <p className="mt-3 max-w-3xl text-[0.8125rem] leading-5 text-ink-3">{readableText(rule.description)}</p> : null}
      </div>

      {source ? (
        <div className="grid border-t border-line @3xl:grid-cols-2">
          <div className="min-w-0 border-b border-line px-4 py-4 sm:px-5 @3xl:border-b-0 @3xl:border-r">
            <h4 className="ui-label">Learned from</h4>
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-ink-3">
              <FeedbackKind kind={source.kind} />
              <span aria-hidden="true">·</span>
              <span>{actorLabel(source.by)}</span>
              <span aria-hidden="true">·</span>
              <When at={source.at} />
            </p>
            <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{readableText(source.summary)}</p>
            <FeedbackDiff before={source.before} after={source.after} className="mt-3" />
          </div>
          {evaluation}
        </div>
      ) : (
        <div className="border-t border-line">{evaluation}</div>
      )}

      {/*
        The decision's actions together at the bottom, as in the rule drawer: approve, test again, or reject.
        In a narrow panel the primary action takes the first row and the other two share the row under it.
      */}
      <div className="flex flex-wrap items-center gap-2 rounded-b-[var(--r-card)] border-t border-line bg-well/50 px-4 py-3 sm:px-5">
        <ApproveButton actions={actions} className="@max-md:w-full" />
        <RunTestsButton actions={actions} />
        <RejectButton actions={actions} />
        <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {rule.workflow_id ? <WorkflowLink id={rule.workflow_id} /> : null}
          <Button size="sm" variant="ghost" onClick={() => onOpen(rule.id)}>
            Details and history
          </Button>
        </span>
      </div>
      {actions.dialogs}
    </Panel>
  );
}

// ───────────────────────────── a captured correction ─────────────────────────────
function CapturedRow({
  feedback,
  proposing,
  dismissing,
  disabled,
  onPropose,
  onDismiss,
}: {
  feedback: Feedback;
  proposing: boolean;
  dismissing: boolean;
  disabled: boolean;
  onPropose: (feedback: Feedback) => void;
  onDismiss: (feedback: Feedback) => void;
}) {
  return (
    <li className="flex flex-col gap-3 py-4 @3xl:flex-row @3xl:items-start @3xl:gap-8">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-ink-3">
          <FeedbackKind kind={feedback.kind} />
          <span aria-hidden="true">·</span>
          <RefText>{feedback.id}</RefText>
          <span aria-hidden="true">·</span>
          <span>{feedback.client_name}</span>
          <span aria-hidden="true">·</span>
          <span>
            {actorLabel(feedback.by)} · <When at={feedback.at} />
          </span>
        </p>
        <p className="mt-1 text-sm leading-6 text-ink">{readableText(feedback.summary)}</p>
        <FeedbackDiff before={feedback.before} after={feedback.after} className="mt-2.5 max-w-2xl" />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 @3xl:justify-end">
        <Button
          size="sm"
          variant="secondary"
          loading={proposing}
          disabled={disabled && !proposing}
          onClick={() => onPropose(feedback)}
        >
          Propose a rule
        </Button>
        <Button size="sm" variant="ghost" loading={dismissing} disabled={disabled && !dismissing} onClick={() => onDismiss(feedback)}>
          Dismiss
        </Button>
        {feedback.workflow_id ? <WorkflowLink id={feedback.workflow_id} /> : null}
      </div>
    </li>
  );
}

// ───────────────────────────── the tab ─────────────────────────────
export function ReviewQueue({
  knowledge,
  onRuleChanged,
  onOpenRule,
  onRefresh,
}: {
  knowledge: Knowledge;
  onRuleChanged: (rule: Rule) => void;
  onOpenRule: (ruleId: string) => void;
  onRefresh: () => Promise<void> | void;
}) {
  const action = useAction();

  const proposed = newestFirst(
    knowledge.rules.filter((r) => r.status === "proposed"),
    (r) => r.created_at,
  );
  const captured = newestFirst(
    knowledge.feedback.filter((f) => f.status === "captured"),
    (f) => f.at,
  );
  const handled = newestFirst(
    knowledge.feedback.filter((f) => f.status !== "captured"),
    (f) => f.at,
  ).slice(0, 12);
  const feedbackById = new Map(knowledge.feedback.map((f) => [f.id, f]));
  const ruleIds = new Set(knowledge.rules.map((r) => r.id));

  const propose = (feedback: Feedback) => {
    void action.run(() => employeeApi.proposeFromFeedback(feedback.id), {
      key: `propose:${feedback.id}`,
      error: "No rule was proposed",
      success: "The Learning Bot proposed a rule",
      onSuccess: (rule) => onRuleChanged(rule),
    });
  };

  const dismiss = (feedback: Feedback) => {
    void action.run(() => employeeApi.dismissFeedback(feedback.id), {
      key: `dismiss:${feedback.id}`,
      success: "Correction dismissed",
      error: "Correction was not dismissed",
      onSuccess: () => void onRefresh(),
    });
  };

  // A section renders only when it holds work: an empty one would be a title, a count, a description, a rule and a
  // line saying nothing. When both are empty they collapse into the one quiet line below.
  const proposedSection =
    proposed.length > 0 ? (
      <Section
        title="Proposed rules awaiting your approval"
        count={proposed.length}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2">
            <GuardrailBadge klass="B" compact />
            Learning deployment needs an employee sign-off.
          </span>
        }
      >
        <div className="space-y-4">
          {proposed.map((rule) => (
            <ProposedRulePanel
              key={rule.id}
              rule={rule}
              source={rule.feedback_id ? (feedbackById.get(rule.feedback_id) ?? null) : null}
              onChanged={onRuleChanged}
              onOpen={onOpenRule}
            />
          ))}
        </div>
      </Section>
    ) : null;

  const capturedSection =
    captured.length > 0 ? (
      <Section
        title="Captured corrections"
        count={captured.length}
        description="Human edits and client explanations not yet turned into a rule."
        contentClassName="pt-0"
      >
        <ul className="@container divide-y divide-line border-b border-line">
          {captured.map((feedback) => (
            <CapturedRow
              key={feedback.id}
              feedback={feedback}
              proposing={action.isBusy(`propose:${feedback.id}`)}
              dismissing={action.isBusy(`dismiss:${feedback.id}`)}
              disabled={action.busy}
              onPropose={propose}
              onDismiss={dismiss}
            />
          ))}
        </ul>
      </Section>
    ) : null;

  return (
    <div className="space-y-8">
      {proposedSection || capturedSection ? (
        <>
          {proposedSection}
          {capturedSection}
        </>
      ) : (
        <EmptyLine icon={<Inbox />}>
          Nothing is waiting for your review. Human corrections, client explanations and the rules the Learning Bot proposes from
          them all land here.
        </EmptyLine>
      )}

      <Section
        title="Recently handled"
        count={handled.length}
        description="Feedback that already became a rule or was dismissed."
        contentClassName={handled.length === 0 ? "pt-1.5" : "pt-0"}
      >
        {handled.length === 0 ? (
          <EmptyLine icon={<Inbox />}>Nothing handled yet. Feedback moves here once it is proposed, published or dismissed.</EmptyLine>
        ) : (
          <ul className="@container divide-y divide-line">
            {handled.map((feedback) => (
              <li
                key={feedback.id}
                className="grid grid-cols-1 gap-x-6 gap-y-1 py-3 @3xl:grid-cols-[9.5rem_minmax(0,1fr)_auto] @3xl:items-baseline"
              >
                <StatusChip kind="feedback" status={feedback.status} />
                <div className="min-w-0">
                  <p className="text-[0.8125rem] leading-5 text-ink-2">{readableText(feedback.summary)}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs leading-5 text-ink-3">
                    <FeedbackKind kind={feedback.kind} className="font-normal text-ink-3" />
                    <span aria-hidden="true">·</span>
                    <span>{actorLabel(feedback.by)}</span>
                    <span aria-hidden="true">·</span>
                    <When at={feedback.at} />
                  </p>
                </div>
                <div className="flex min-h-5 items-center @3xl:justify-end">
                  {feedback.rule_id && ruleIds.has(feedback.rule_id) ? (
                    <RefText onClick={() => onOpenRule(feedback.rule_id as string)} title="Open the rule">
                      {feedback.rule_id}
                    </RefText>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
