"use client";

import { actorLabel } from "@/lib/bots";
import type { ReactNode } from "react";
import { Button, Drawer, KeyValue } from "@/components/ui";
import { ActorChip, GuardrailBadge, RuleSummary, StatusChip, TestResults } from "@/components/domain";
import { EmptyLine, RefText } from "@/components/fx";
import { dateTime, money, readableText, timeAgo, titleCase, toDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Feedback, Rule } from "@/lib/types";
import { FeedbackDiff } from "./feedback-diff";
import { FeedbackKind } from "./review-queue";
import { ApproveButton, RejectButton, RollBackButton, RunTestsButton, useRuleActions } from "./rule-actions";

const TREATMENT: Record<Rule["action"]["treatment"], string> = {
  expense: "Expense",
  capitalize: "Capitalize (asset)",
  cogs: "Cost of goods sold",
  revenue: "Revenue",
  other: "Other",
};

/** A titled block inside the drawer: small title, hairline, content (the page Section, one heading level down). */
function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h3 className="border-b border-line pb-2 text-[0.8125rem] font-semibold leading-5 tracking-tight text-ink">{title}</h3>
      <div className="pt-3.5">{children}</div>
    </section>
  );
}

function HistoryTimeline({ rule }: { rule: Rule }) {
  const history = [...(rule.history ?? [])].sort(
    (a, b) => (toDate(b.at)?.getTime() ?? 0) - (toDate(a.at)?.getTime() ?? 0) || b.version - a.version,
  );
  if (history.length === 0) {
    return <EmptyLine>No history recorded yet.</EmptyLine>;
  }
  return (
    <ol className="relative">
      {history.map((entry, index) => {
        const last = index === history.length - 1;
        return (
          <li key={`${entry.version}-${entry.status}-${entry.at}-${index}`} className={cn("relative pl-6", !last && "pb-5")}>
            {/* the rail, then a node per version; the newest is drawn solid */}
            {!last ? <span aria-hidden="true" className="absolute bottom-0 left-[3.5px] top-4 w-px bg-line" /> : null}
            <span
              aria-hidden="true"
              className={cn("absolute left-0 top-1.5 size-2 rounded-full", index === 0 ? "bg-ink-2" : "border border-ink-4 bg-raised")}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono text-xs font-medium tabular-nums text-ink-2">v{entry.version}</span>
              <StatusChip kind="rule" status={entry.status} />
              <time className="text-xs text-ink-3" dateTime={entry.at} title={timeAgo(entry.at)}>
                {dateTime(entry.at)}
              </time>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] leading-5 text-ink-2">
              <ActorChip actor={entry.by} />
              {entry.note ? <span className="min-w-0 break-words text-ink-3">{entry.note}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Footer actions; the drawer only mounts this while a rule is open, so the hook always has a rule. */
function DrawerActions({ rule, onClose, onChanged }: { rule: Rule; onClose: () => void; onChanged: (rule: Rule) => void }) {
  const actions = useRuleActions(rule, onChanged);
  return (
    <>
      <Button variant="ghost" onClick={onClose} className="mr-auto">
        Close
      </Button>
      <RunTestsButton actions={actions} size="md" />
      <RollBackButton actions={actions} size="md" />
      <RejectButton actions={actions} size="md" />
      {/* on a phone the primary action takes the whole first row; the rest share the row under it */}
      <ApproveButton actions={actions} size="md" className="max-sm:order-first max-sm:w-full" />
      {actions.dialogs}
    </>
  );
}

/** Everything about one rule: the sentence, its fields, evaluation, version history and the allowed actions. */
export function RuleDrawer({
  rule,
  source,
  onClose,
  onChanged,
}: {
  /** null closes the drawer */
  rule: Rule | null;
  /** the feedback this rule was learned from, when it is known */
  source: Feedback | null;
  onClose: () => void;
  onChanged: (rule: Rule) => void;
}) {
  return (
    <Drawer
      open={!!rule}
      onClose={onClose}
      width="lg"
      title={rule ? readableText(rule.title) : "Rule"}
      subtitle={
        rule ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <RefText className="text-ink-2">{rule.id}</RefText>
            <StatusChip kind="rule" status={rule.status} />
            <span className="font-mono text-xs tabular-nums text-ink-3">v{rule.version}</span>
          </span>
        ) : undefined
      }
      footer={rule ? <DrawerActions rule={rule} onClose={onClose} onChanged={onChanged} /> : undefined}
    >
      {rule ? (
        <div className="space-y-7">
          <div className="space-y-3">
            <div className="rounded-[var(--r-ctl)] border border-line bg-well px-4 py-3.5">
              <RuleSummary rule={rule} />
            </div>
            {rule.description ? <p className="text-[0.8125rem] leading-6 text-ink-2">{readableText(rule.description)}</p> : null}
          </div>

          <Block title="Condition">
            <KeyValue
              columns={2}
              items={[
                { label: "Applies to", value: rule.condition.source === "bank_txn" ? "Bank transactions" : "Vendor bills" },
                { label: "Vendor", value: rule.condition.vendor_name },
                {
                  label: "Description contains",
                  value: rule.condition.description_contains ? (
                    <span className="font-mono text-[0.8125rem] tracking-[-0.01em]">{rule.condition.description_contains}</span>
                  ) : null,
                },
                {
                  label: "Amount range",
                  value:
                    rule.condition.min_amount === null && rule.condition.max_amount === null ? (
                      "Any amount"
                    ) : (
                      <span className="tabular-nums">
                        {rule.condition.min_amount === null ? "Up to " : `${money(rule.condition.min_amount)} `}
                        {rule.condition.max_amount === null
                          ? "or more"
                          : rule.condition.min_amount === null
                            ? money(rule.condition.max_amount)
                            : `to ${money(rule.condition.max_amount)}`}
                      </span>
                    ),
                },
              ]}
            />
          </Block>

          <Block title="Action">
            <KeyValue
              columns={2}
              items={[
                {
                  label: "Book to",
                  value: (
                    <span>
                      <span className="font-mono text-[0.8125rem] tabular-nums tracking-[-0.01em]">{rule.action.account_code}</span>{" "}
                      {rule.action.account_name}
                    </span>
                  ),
                },
                { label: "Treatment", value: TREATMENT[rule.action.treatment] ?? titleCase(rule.action.treatment) },
                {
                  label: "Automation",
                  value: (
                    <span className="flex flex-col items-start gap-1">
                      <GuardrailBadge klass={rule.action.auto_validate ? "A" : "B"} />
                      <span className="text-[0.8125rem] leading-5 text-ink-3">
                        {rule.action.auto_validate ? "Bots may apply it without review" : "Matches still go to employee review"}
                      </span>
                    </span>
                  ),
                },
                { label: "Times applied", value: <span className="tabular-nums">{rule.times_applied.toLocaleString("en-US")}</span> },
              ]}
            />
          </Block>

          <Block title="Provenance">
            <KeyValue
              columns={2}
              items={[
                { label: "Scope", value: rule.scope === "firm" ? "Firm-wide (all clients)" : (rule.client_name ?? "One client") },
                { label: "Proposed by", value: <ActorChip actor={rule.proposed_by} /> },
                { label: "Created", value: dateTime(rule.created_at) },
                { label: "Approved by", value: rule.approved_by ? <ActorChip actor={rule.approved_by} actorType="employee" /> : null },
                { label: "Published", value: rule.published_at ? dateTime(rule.published_at) : null },
                {
                  label: "Workflow",
                  value: rule.workflow_id ? (
                    <RefText href={`/employee/workflows/${encodeURIComponent(rule.workflow_id)}`} title="Open the workflow">
                      {rule.workflow_id}
                    </RefText>
                  ) : null,
                },
              ]}
            />
          </Block>

          {source ? (
            <Block title="Learned from">
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-ink-3">
                <FeedbackKind kind={source.kind} />
                <span aria-hidden="true">·</span>
                <RefText>{source.id}</RefText>
                <span aria-hidden="true">·</span>
                <span>
                  {actorLabel(source.by)} · {timeAgo(source.at)}
                </span>
              </p>
              <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{readableText(source.summary)}</p>
              <FeedbackDiff before={source.before} after={source.after} className="mt-3" />
            </Block>
          ) : null}

          <Block title="Evaluation">
            <TestResults run={rule.test_results} />
          </Block>

          <Block title="Version history">
            <HistoryTimeline rule={rule} />
          </Block>
        </div>
      ) : null}
    </Drawer>
  );
}
