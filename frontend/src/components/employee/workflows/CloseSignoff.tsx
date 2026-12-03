"use client";

import { useState } from "react";
import { Lock, TriangleAlert, Undo2 } from "lucide-react";
import { CloseChecklist, ExceptionsList, JournalEntryTable, Money, ReconciliationCard, VarianceTable } from "@/components/domain";
import { Disclosure, Button, Callout, ConfirmDialog, ErrorState, LoadingBlock } from "@/components/ui";
import { usePortal } from "@/components/providers/portal";
import { periodLabel } from "@/lib/format";
import { EvidenceList, ExactAction, Impact, Policy, Reasons, Recommendation } from "./package-parts";
import { DecisionBar, DocumentFlags, SectionLabel, type ControlProps } from "./parts";

/** Class B sign-off of a month-end close: review the workpapers, then sign (entries post, period locks) or return. */
export function CloseSignoff({ approval, context, detail, decision }: ControlProps) {
  const { user } = usePortal();
  const allowed = approval.allowed_decisions;
  const close = detail.data?.close ?? context.close;
  const checklist = close?.checklist ?? [];
  const exceptions = close?.exceptions ?? [];
  const variances = close?.variances ?? [];
  const adjustingIds = close?.adjusting_entry_ids ?? [];
  const entries =
    detail.data?.entries ??
    context.journal_entries.filter((entry) => (adjustingIds.length > 0 ? adjustingIds.includes(entry.id) : entry.status === "proposed"));
  const label = close?.label ?? (close?.period ? periodLabel(close.period) : "the period");

  const [dialog, setDialog] = useState<"approve" | "return" | null>(null);

  const failing = checklist.filter((check) => check.status === "fail").length;
  const openExceptions = exceptions.filter((item) => item.status === "open").length;
  const flagged = variances.filter((row) => row.flagged).length;
  const adjustmentTotal = entries.reduce((sum, entry) => sum + (entry.total || 0), 0);
  const entryPhrase =
    entries.length === 0 ? "any adjusting entries" : entries.length === 1 ? "the adjusting entry" : `the ${entries.length} adjusting entries`;

  return (
    <>
      <div className="space-y-10 px-5 pb-8 pt-6">
        {!close && detail.loading ? (
          <div className="rounded-[var(--r-ctl)] border border-line p-4">
            <LoadingBlock rows={5} />
          </div>
        ) : !close && detail.error ? (
          <ErrorState error={detail.error} onRetry={() => void detail.refresh()} title="The close workpapers did not load" />
        ) : !close ? (
          <p className="rounded-[var(--r-ctl)] border border-dashed border-line-2 px-3 py-4 text-sm text-ink-3">
            No close period is attached to this sign-off.
          </p>
        ) : (
          <>
            {failing > 0 || openExceptions > 0 ? (
              <Callout tone="warning" title="Review before you sign" icon={<TriangleAlert aria-hidden="true" />}>
                {failing > 0 ? `${failing} close check${failing === 1 ? " is" : "s are"} failing. ` : ""}
                {openExceptions > 0 ? `${openExceptions} exception${openExceptions === 1 ? " is" : "s are"} still open. ` : ""}
                You can return the close to the bots with a note.
              </Callout>
            ) : null}

      <div className="px-5 py-3"><Disclosure title="Reconciliation and checklist">
            <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
              <Reasons
                approval={approval}
                label="Where the close stands"
                parts={(approval.summary ?? "")
                  .split(/;\s+/)
                  .map((part) => part.trim())
                  .filter(Boolean)}
              />
              <Recommendation approval={approval} />
            </div>

            <ReconciliationCard status={close.status} rec={close.reconciliation} bare />

            <div className="grid gap-x-10 gap-y-9 @2xl:grid-cols-2">
              <div className="min-w-0">
                <SectionLabel>Close checklist</SectionLabel>
                <CloseChecklist checks={checklist} />
              </div>
              <div className="min-w-0">
                <SectionLabel>Exceptions</SectionLabel>
                <ExceptionsList exceptions={exceptions} />
              </div>
            </div>

            <div className="min-w-0">
              <SectionLabel aside={flagged > 0 ? <span className="font-medium text-warn-fg">{flagged} flagged</span> : null}>
                Variance analysis vs prior month
              </SectionLabel>
              <div className="-mx-5 border-y border-line">
                <VarianceTable rows={variances} className={variances.length === 0 ? "px-5 py-3" : undefined} />
              </div>
            </div>
      </Disclosure></div>
          </>
        )}

        <div className="min-w-0">
          <SectionLabel
            aside={
              entries.length > 0 ? (
                <span>
                  {entries.length} {entries.length === 1 ? "entry" : "entries"} · <Money value={adjustmentTotal} className="font-mono text-ink-2" />
                </span>
              ) : null
            }
          >
            Proposed adjusting entries
          </SectionLabel>
          {entries.length === 0 ? (
            <p className="rounded-[var(--r-ctl)] border border-dashed border-line-2 px-3 py-4 text-sm text-ink-3">
              {detail.loading ? "Loading the proposed entries…" : "No adjusting entries are proposed for this period."}
            </p>
          ) : (
            <div className="space-y-3">
              {entries.map((entry) => (
                <JournalEntryTable key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </div>

        <Disclosure title="Supporting evidence">
        <DocumentFlags doc={detail.data?.document ?? context.document} />

        <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
          <Impact approval={approval} />
          <Policy approval={approval} />
        </div>
        <EvidenceList approval={approval} context={context} />
        <ExactAction approval={approval} className="max-w-3xl" />
        </Disclosure>
      </div>

      <DecisionBar
        hint={`Signing off posts ${entryPhrase}, locks ${label} and releases the package to the client.`}
        primary={
          allowed.includes("approve") ? (
            <Button icon={<Lock />} disabled={decision.busy} loading={decision.busyKey === "approve"} onClick={() => setDialog("approve")}>
              Sign off and close {label}
            </Button>
          ) : null
        }
      >
        {allowed.includes("return") ? (
          <Button variant="secondary" icon={<Undo2 />} disabled={decision.busy} loading={decision.busyKey === "return"} onClick={() => setDialog("return")}>
            Return to bots
          </Button>
        ) : null}
      </DecisionBar>

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title={`Sign off and close ${label}?`}
        description={`You are signing off as ${user.name}. Entries will post and the period will lock.`}
        confirmLabel={`Sign off ${label}`}
        noteLabel="Sign-off note"
        notePlaceholder="Optional. Anything the next reviewer should know."
        onConfirm={(note) => decision.submit("approve", { decision: "approve", note: note || undefined }, label)}
      />
      <ConfirmDialog
        open={dialog === "return"}
        onClose={() => setDialog(null)}
        title="Return this close to the bots?"
        description="Nothing posts. The Controller bot reworks the close with your note and requests sign-off again."
        confirmLabel="Return to bots"
        noteLabel="What needs to change before you can sign?"
        noteRequired
        onConfirm={(note) => decision.submit("return", { decision: "return", note })}
      />
    </>
  );
}
