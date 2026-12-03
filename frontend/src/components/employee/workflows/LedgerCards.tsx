"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  BalanceSheetTable,
  CashFlowTable,
  CloseChecklist,
  ExceptionsList,
  JournalEntryTable,
  PnLTable,
  ReconciliationCard,
  RuleSummary,
  StatusChip,
  TestResults,
  VarianceTable,
} from "@/components/domain";
import { EmptyLine, RefText } from "@/components/fx";
import { Card, LinkButton, Tabs } from "@/components/ui";
import { dateTime, readableText } from "@/lib/format";
import type { Bill, ClosePeriod, JournalEntry, Rule, Workflow } from "@/lib/types";
import { newestFirst } from "./helpers";
import { CollapsibleSection, SECTION_IDS, SectionLabel } from "./parts";

// ───────────────────────────── journal entries ─────────────────────────────
/** A proposal that never posted: replaced by a corrected one, or rejected. */
function notInEffect(entry: JournalEntry): boolean {
  return entry.status === "superseded" || entry.status === "rejected";
}

export function JournalEntriesCard({
  entries,
  workflow,
  bill = null,
  collapsed = false,
}: {
  entries: JournalEntry[];
  workflow: Workflow;
  /** the bill this workflow pays: older bills keep the link to their entries on the bill only */
  bill?: Bill | null;
  collapsed?: boolean;
}) {
  const rows = newestFirst(entries, (entry) => entry.created_at);
  const current = rows.filter((entry) => !notInEffect(entry));
  const replaced = rows.filter(notInEffect);
  const posted = rows.filter((entry) => entry.status === "posted").length;
  const proposed = rows.filter((entry) => entry.status === "proposed").length;
  const finished = workflow.status === "completed" || workflow.status === "rejected" || workflow.status === "cancelled";
  // a close proposes adjusting entries late in its run; a bill proposes one entry once its evidence is read
  const isClose = workflow.type === "month_end_close";
  const ledgerHref = `/employee/clients/${encodeURIComponent(workflow.client_id)}#ledger`;
  // entries booked for this bill that the page has not loaded (they live in the client ledger)
  const billEntries = [
    bill?.entry_id ? { id: bill.entry_id, label: "the bill" } : null,
    bill?.payment_entry_id ? { id: bill.payment_entry_id, label: "the payment" } : null,
  ].filter((item): item is { id: string; label: string } => !!item);
  const replacedLabel =
    replaced.every((entry) => entry.status === "superseded") ? "Superseded" : replaced.every((entry) => entry.status === "rejected") ? "Rejected" : "Superseded or rejected";

  return (
    <CollapsibleSection
      id={SECTION_IDS.entries}
      title="Journal entries"
      count={rows.length}
      subtitle={
        rows.length === 0
          ? billEntries.length > 0
            ? "The entries for this bill are in the client ledger."
            : "Entries this workflow proposes or posts to the ledger."
          : [
              `${posted} posted`,
              proposed > 0 || !finished ? `${proposed} awaiting approval` : null,
              collapsed ? "the proposed entries are in the decision package above" : null,
            ]
              .filter(Boolean)
              .join(" · ")
      }
      action={
        <LinkButton href={ledgerHref} variant="ghost" size="sm" iconRight={<ArrowRight />}>
          Client ledger
        </LinkButton>
      }
      defaultOpen={!collapsed}
    >
      {rows.length === 0 ? (
        billEntries.length > 0 ? (
          <EmptyLine>
            <span className="font-medium text-ink-2">Booked in the client ledger.</span>{" "}
            {billEntries.map((item, index) => (
              <span key={item.id}>
                {index > 0 ? " and " : null}
                <RefText>{item.id}</RefText> for {item.label}
              </span>
            ))}
            .
          </EmptyLine>
        ) : (
          <EmptyLine>
            <span className="font-medium text-ink-2">
              {finished ? "This workflow posted no entries." : isClose ? "No adjusting entries proposed yet." : "No entries proposed yet."}
            </span>{" "}
            {finished
              ? workflow.status === "completed"
                ? isClose
                  ? "The close needed no adjusting entries."
                  : "Nothing needed booking."
                : "It ended before anything reached the ledger."
              : isClose
                ? "The Accounting bot proposes adjusting entries after the bank feed is reconciled and the client has answered. Nothing posts until you sign off."
                : "The Accounting bot proposes a balanced entry once the evidence is extracted. Nothing posts without validation."}
          </EmptyLine>
        )
      ) : (
        <div className="space-y-6">
          {current.length > 0 ? (
            <div className="space-y-3">
              {current.map((entry) => (
                <JournalEntryTable key={entry.id} entry={entry} />
              ))}
            </div>
          ) : null}
          {replaced.length > 0 ? (
            // proposals that never posted keep full contrast; the dashed frame, the label and their status say so
            <div className="min-w-0">
              <SectionLabel aside={<span>Never posted</span>}>{replacedLabel}</SectionLabel>
              <div className="space-y-3">
                {replaced.map((entry) => (
                  <JournalEntryTable key={entry.id} entry={entry} className="border-dashed" />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </CollapsibleSection>
  );
}

// ───────────────────────────── month-end close ─────────────────────────────
type PackageTab = "pnl" | "bs" | "cf";

/**
 * Where the bank reconciliation is while there is none to show yet, read from the close workflow: being matched now,
 * not started, or stopped. Null when the workflow says nothing more than the shared card's own line.
 */
function reconciliationPending(workflow: Workflow | undefined): string | null {
  if (!workflow) return null;
  const { status, stage } = workflow;
  if (status === "failed" || status === "rejected" || status === "cancelled") {
    return "Not reconciled. The close stopped before the bank feed was matched to the ledger.";
  }
  if (stage === "kickoff" || status === "queued") {
    return "Not reconciled yet. The Accounting bot matches the bank feed to the ledger once the Chief of Staff bot has planned the close.";
  }
  if (stage === "reconcile") {
    return status === "running"
      ? "Reconciling now. The Accounting bot is matching the bank feed to the ledger."
      : "Not reconciled yet. The Accounting bot matches the bank feed to the ledger when the close continues.";
  }
  return null;
}

export function CloseCard({ close, collapsed, workflow }: { close: ClosePeriod; collapsed: boolean; workflow?: Workflow }) {
  const pending = close.reconciliation ? null : reconciliationPending(workflow);
  const [tab, setTab] = useState<PackageTab>("pnl");
  const published = !!close.published_at || close.status === "closed";
  const checklist = close.checklist ?? [];
  const exceptions = close.exceptions ?? [];
  const variances = close.variances ?? [];
  const openExceptions = exceptions.filter((item) => item.status === "open").length;
  const flagged = variances.filter((row) => row.flagged).length;
  const commentary = close.commentary ?? [];

  return (
    <CollapsibleSection
      id={SECTION_IDS.close}
      title={`Month-end close for ${close.label}`}
      subtitle={
        collapsed
          ? "The same workpapers are laid out in the sign-off package above."
          : close.signed_off_by
            ? `Signed off by ${close.signed_off_by}${close.signed_off_at ? ` on ${dateTime(close.signed_off_at)}` : ""}`
            : "Reconciliation, checks, exceptions and variance analysis for the period."
      }
      badge={<StatusChip kind="close" status={close.status} />}
      defaultOpen={!collapsed}
    >
      <div className="@container space-y-10">
        {pending ? (
          <p className="ui-card ui-card-pad text-[0.8125rem] leading-5 text-ink-3">{pending}</p>
        ) : (
          <ReconciliationCard status={close.status} rec={close.reconciliation} />
        )}

        <div className="grid gap-x-10 gap-y-9 @2xl:grid-cols-2">
          <div className="min-w-0">
            <SectionLabel>Close checklist</SectionLabel>
            <CloseChecklist checks={checklist} />
          </div>
          <div className="min-w-0">
            <SectionLabel
              aside={exceptions.length > 0 ? <span className={openExceptions > 0 ? "font-medium text-warn-fg" : undefined}>{openExceptions} open</span> : null}
            >
              Exceptions
            </SectionLabel>
            <ExceptionsList exceptions={exceptions} />
          </div>
        </div>

        <div className="min-w-0">
          <SectionLabel aside={flagged > 0 ? <span className="font-medium text-warn-fg">{flagged} flagged</span> : null}>
            Variance analysis vs prior month
          </SectionLabel>
          <Card padded={false} className="overflow-hidden">
            <VarianceTable rows={variances} className={variances.length === 0 ? "px-5 py-3" : undefined} />
          </Card>
        </div>

        {published ? (
          <div className="min-w-0">
            <SectionLabel aside={close.published_at ? <span className="tabular-nums">Published {dateTime(close.published_at)}</span> : null}>
              Package published to the client
            </SectionLabel>
            {commentary.length > 0 ? (
              <ul className="mb-6 space-y-1.5 border-t border-line pt-3.5">
                {commentary.map((line, index) => (
                  <li key={index} className="flex gap-2.5 text-sm leading-6 text-ink-2">
                    <span aria-hidden="true" className="mt-[0.6875rem] size-1 shrink-0 rounded-full bg-ink-3" />
                    <span className="min-w-0">{line}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {close.package ? (
              <Card padded={false} className="overflow-hidden">
                <Tabs
                  label="Financial statements in the package"
                  className="px-3"
                  value={tab}
                  onChange={(id) => setTab(id as PackageTab)}
                  tabs={[
                    { id: "pnl", label: "Profit & loss" },
                    { id: "bs", label: "Balance sheet" },
                    { id: "cf", label: "Cash flow" },
                  ]}
                />
                <div role="tabpanel" className="pb-2 pt-1">
                  {tab === "pnl" ? (
                    <PnLTable pnl={close.package.pnl} />
                  ) : tab === "bs" ? (
                    <BalanceSheetTable bs={close.package.balance_sheet} className="pt-3" />
                  ) : (
                    <CashFlowTable cf={close.package.cash_flow} />
                  )}
                </div>
              </Card>
            ) : (
              <p className="border-y border-line py-3 text-[0.8125rem] leading-5 text-ink-3">The statements for this period are not attached to the package.</p>
            )}
          </div>
        ) : null}
      </div>
    </CollapsibleSection>
  );
}

// ───────────────────────────── learned rule ─────────────────────────────
export function RuleCard({ rule, collapsed }: { rule: Rule; collapsed: boolean }) {
  return (
    <CollapsibleSection
      id={SECTION_IDS.rule}
      // learned only once it is published; a rejected or pending rule was proposed, its status says the rest
      title={rule.status === "published" ? "Rule learned from this workflow" : "Rule proposed from this workflow"}
      subtitle={
        collapsed ? (
          "The rule and its test run are in the decision package above."
        ) : (
          <>
            <span className="font-mono text-xs">{rule.id}</span> · proposed by {rule.proposed_by}
            {rule.approved_by ? ` · approved by ${rule.approved_by}` : ""}
          </>
        )
      }
      badge={<StatusChip kind="rule" status={rule.status} />}
      defaultOpen={!collapsed}
    >
      <div className="space-y-8">
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-semibold leading-6 text-ink">{readableText(rule.title)}</p>
          <RuleSummary rule={rule} className="mt-2" />
          {rule.description ? <p className="mt-3 max-w-3xl text-[0.8125rem] leading-5 text-ink-3">{readableText(rule.description)}</p> : null}
        </div>
        <div className="min-w-0">
          <SectionLabel>Evaluation</SectionLabel>
          <TestResults run={rule.test_results} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
          <p className="text-[0.8125rem] leading-5 text-ink-3">
            {rule.status === "published"
              ? `Live since ${dateTime(rule.published_at)}. Bots reuse it on the next matching item.`
              : rule.status === "proposed"
                ? "Not live. It needs an employee approval before any bot may apply it."
                : "Versioned with full history in Knowledge & Learning."}
          </p>
          <LinkButton href="/employee/knowledge" variant="secondary" size="sm" iconRight={<ArrowRight />}>
            Open in Knowledge &amp; Learning
          </LinkButton>
        </div>
      </div>
    </CollapsibleSection>
  );
}
