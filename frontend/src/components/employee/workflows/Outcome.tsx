"use client";

import type { ReactNode } from "react";
import { StatusChip } from "@/components/domain";
import { PaymentCard, RefText, type PaymentStatus } from "@/components/fx";
import { dateTime, readableText } from "@/lib/format";
import type { BillStatus, JournalEntry, WorkflowDetail } from "@/lib/types";
import { AP_ACCOUNT, newestFirst, paymentMethod } from "./helpers";
import { SECTION_IDS, scrollToSection } from "./parts";

/** "1 entry", "7 entries" */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A list of ids carried in an action payload, or null when the key is not a list of strings. */
function idList(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value : null;
}

const BILL_PAYMENT: Partial<Record<BillStatus, PaymentStatus>> = {
  paid: "paid",
  rejected: "declined",
  blocked: "blocked",
  awaiting_authorization: "awaiting",
  approved: "authorized",
};

/** The debit side of an entry in words: "1500 Equipment". */
function debitOf(entry: JournalEntry): ReactNode {
  const line = (entry.lines ?? []).find((row) => row.debit > 0 && row.account_code !== AP_ACCOUNT) ?? (entry.lines ?? []).find((row) => row.debit > 0);
  if (!line) return entry.memo;
  return (
    <>
      <span className="font-mono text-[0.8125rem] text-ink-3">{line.account_code}</span> {line.account_name}
    </>
  );
}

/** Where a payment came from: the credit side of the payment entry, "from 1000 Operating Cash". */
function paidFrom(entry: JournalEntry): ReactNode {
  const line = (entry.lines ?? []).find((row) => row.credit > 0);
  if (!line) return entry.memo;
  return (
    <>
      From <span className="font-mono text-[0.8125rem] text-ink-3">{line.account_code}</span> {line.account_name}
    </>
  );
}

function Row({ label, children, note }: { label: string; children: ReactNode; note?: string | null }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 @lg:grid-cols-[7.5rem_minmax(0,1fr)]">
      <dt className="text-[0.8125rem] leading-5 text-ink-3">{label}</dt>
      <dd className="min-w-0 text-sm leading-5 text-ink">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">{children}</div>
        {note ? <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">{note}</p> : null}
      </dd>
    </div>
  );
}

/**
 * A quiet text link down to the journal entries further down the page. The padding and the equal negative margin give
 * it a 32px hit area without moving the words around it.
 */
function ShowEntries() {
  return (
    <button
      type="button"
      onClick={() => scrollToSection(SECTION_IDS.entries)}
      className="-mx-1.5 -my-1.5 rounded-[7px] px-1.5 py-1.5 text-[0.8125rem] text-ink-2 underline decoration-line-2 underline-offset-[3px] -outline-offset-4 transition-colors hover:text-ink hover:decoration-ink-3"
    >
      Show the entries
    </button>
  );
}

/** An entry this page cannot show, by its id: plain mono text, not a jump. */
function EntryId({ id }: { id: string }) {
  return <RefText title="In the client ledger">{id}</RefText>;
}

function entryRef(entry: JournalEntry) {
  return (
    <RefText onClick={() => scrollToSection(SECTION_IDS.entries)} title="Show this entry on the page">
      {entry.id}
    </RefText>
  );
}

/** Whether there is an outcome to show for a workflow that has nothing pending. */
export function hasOutcome(data: WorkflowDetail): boolean {
  const { status } = data.workflow;
  return status === "completed" || status === "rejected" || status === "cancelled";
}

/**
 * What a finished workflow left behind, in place of an empty decision area: for a bill, the payment as the client
 * saw it beside what was booked, paid and learned; for a close, the locked period; for a stopped workflow, why.
 */
export function Outcome({ data }: { data: WorkflowDetail }) {
  const { workflow, bill, rule, close } = data;
  const steps = workflow.steps ?? [];
  const stepNote = (key: string) => {
    const summary = steps.find((step) => step.key === key)?.summary ?? null;
    return summary === null ? null : readableText(summary);
  };
  const posted = data.journal_entries.filter((entry) => entry.status === "posted");
  const billEntry = posted.find((entry) => entry.source_type !== "payment") ?? null;
  const paymentEntry = posted.find((entry) => entry.source_type === "payment") ?? null;

  if (!hasOutcome(data)) return null;

  if (workflow.status === "completed" && bill) {
    return (
      <section aria-label="Outcome" className="grid items-start gap-x-10 gap-y-8 @3xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <PaymentCard
          payee={bill.vendor_name}
          amount={bill.amount}
          memo={bill.description || undefined}
          status={BILL_PAYMENT[bill.status]}
          rows={[
            { label: "Invoice", value: bill.invoice_number, mono: true },
            { label: "Paid", value: bill.paid_at ? dateTime(bill.paid_at) : null },
            { label: "Method", value: bill.payment_method ? `${paymentMethod(bill.payment_method)} (simulated)` : null },
            { label: "Reference", value: bill.payment_ref, mono: true },
          ]}
        />
        <div className="min-w-0">
          <p className="ui-label">Outcome</p>
          <h2 className="mt-1 text-lg font-semibold leading-7 tracking-[-0.015em] text-ink">Booked, paid and closed out</h2>
          <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3" title={dateTime(workflow.updated_at)}>
            Completed {dateTime(workflow.updated_at)}. Every step is on the timeline.
          </p>
          <dl className="@container mt-5 divide-y divide-line border-y border-line">
            <Row label="Booked" note={stepNote("review") ?? stepNote("classify")}>
              {billEntry ? (
                <>
                  <span>{debitOf(billEntry)}</span>
                  {entryRef(billEntry)}
                </>
              ) : bill.entry_id || bill.category_code ? (
                // the entry is in the client ledger but not on this page: say what the bill was booked to
                <>
                  {bill.category_code ? (
                    <span>
                      <span className="font-mono text-[0.8125rem] text-ink-3">{bill.category_code}</span> {bill.category_name}
                    </span>
                  ) : null}
                  {bill.entry_id ? <EntryId id={bill.entry_id} /> : null}
                </>
              ) : (
                <span className="text-ink-3">No entry was posted for the bill</span>
              )}
            </Row>
            <Row label="Paid" note={stepNote("execute")}>
              {paymentEntry ? (
                <>
                  <span>{paidFrom(paymentEntry)}</span>
                  {entryRef(paymentEntry)}
                </>
              ) : bill.payment_ref || bill.payment_entry_id ? (
                <>
                  {bill.payment_ref ? <span className="font-mono text-[0.8125rem]">{bill.payment_ref}</span> : null}
                  {bill.payment_entry_id ? <EntryId id={bill.payment_entry_id} /> : null}
                </>
              ) : (
                <span className="text-ink-3">No payment was made</span>
              )}
            </Row>
            <Row label="Learned" note={stepNote("learn")}>
              {rule ? (
                <>
                  <span className="min-w-0">{readableText(rule.title)}</span>
                  <RefText onClick={() => scrollToSection(SECTION_IDS.rule)} title="Show this rule on the page">
                    {rule.id}
                  </RefText>
                  <StatusChip kind="rule" status={rule.status} />
                </>
              ) : (
                <span className="text-ink-3">No new rule</span>
              )}
            </Row>
          </dl>
        </div>
      </section>
    );
  }

  if (workflow.status === "completed" && close) {
    // the "adjust" step still says what was *proposed*; once the period is signed off, say what posted with it
    const signoff = newestFirst(
      data.approvals.filter((approval) => approval.kind === "close_signoff" && approval.status === "approved"),
      (approval) => approval.decided_at,
    )[0];
    const signedIds = new Set(idList(signoff?.action.payload?.entry_ids) ?? close.adjusting_entry_ids ?? []);
    const atSignoff = posted.filter((entry) => signedIds.has(entry.id));
    const adjusting = atSignoff.filter((entry) => entry.source_type === "adjustment").length;
    const postedNote =
      atSignoff.length === 0
        ? null
        : adjusting === atSignoff.length
          ? `${count(adjusting, "adjusting entry", "adjusting entries")} approved at sign-off.`
          : `${atSignoff.length} approved at sign-off${adjusting > 0 ? `, including ${count(adjusting, "adjusting entry", "adjusting entries")}` : ""}.`;
    return (
      <section aria-label="Outcome" className="@container min-w-0">
        <p className="ui-label">Outcome</p>
        <h2 className="mt-1 text-lg font-semibold leading-7 tracking-[-0.015em] text-ink">{close.label} is closed</h2>
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">The period is locked and the package is with the client. Every step is on the timeline.</p>
        <dl className="mt-5 divide-y divide-line border-y border-line">
          <Row label="Signed off">
            {close.signed_off_by ? <span>{close.signed_off_by}</span> : <span className="text-ink-3">Not recorded</span>}
            {close.signed_off_at ? <span className="text-[0.8125rem] text-ink-3">{dateTime(close.signed_off_at)}</span> : null}
          </Row>
          <Row label="Posted" note={postedNote}>
            <span>{count(posted.length, "entry", "entries")}</span>
            <ShowEntries />
          </Row>
          <Row label="Published" note={stepNote("publish")}>
            {close.published_at ? <span>{dateTime(close.published_at)}</span> : <span className="text-ink-3">Not published</span>}
          </Row>
          <Row label="Learned" note={stepNote("learn")}>
            {rule ? (
              <>
                <span className="min-w-0">{readableText(rule.title)}</span>
                <RefText onClick={() => scrollToSection(SECTION_IDS.rule)} title="Show this rule on the page">
                  {rule.id}
                </RefText>
                <StatusChip kind="rule" status={rule.status} />
              </>
            ) : (
              <span className="text-ink-3">No new rule</span>
            )}
          </Row>
        </dl>
      </section>
    );
  }

  // rejected, cancelled, or a finished workflow without a bill or a close
  const stopped = steps.find((step) => step.status === "failed" || step.status === "blocked") ?? null;
  const lastDecision = [...data.approvals]
    .filter((approval) => approval.decided_by && approval.decided_at && approval.decision_note)
    .sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? ""))[0];
  const ended = workflow.status === "cancelled" ? "Cancelled" : workflow.status === "rejected" ? "Rejected" : "Finished";
  return (
    <section aria-label="Outcome" className="@container min-w-0">
      <p className="ui-label">Outcome</p>
      <h2 className="mt-1 text-lg font-semibold leading-7 tracking-[-0.015em] text-ink">
        {ended} at {workflow.stage_label}
      </h2>
      <dl className="mt-5 divide-y divide-line border-y border-line">
        {stopped?.summary ? <Row label="Why">{readableText(stopped.summary)}</Row> : null}
        {lastDecision && !(stopped?.summary ?? "").includes(lastDecision.decision_note ?? "") ? (
          <Row label="Decision">
            <span>
              {lastDecision.decided_by}: &ldquo;{lastDecision.decision_note}&rdquo;
            </span>
          </Row>
        ) : null}
        <Row label="Ledger">
          {posted.length === 0 ? (
            <span>Nothing was booked or paid.</span>
          ) : (
            <>
              <span>
                {posted.length} {posted.length === 1 ? "entry was" : "entries were"} posted before it ended. Nothing that already posted is reversed.
              </span>
              <ShowEntries />
            </>
          )}
        </Row>
      </dl>
    </section>
  );
}
