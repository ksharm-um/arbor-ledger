"use client";

import type { ReactNode } from "react";
import { Money, StatusChip } from "@/components/domain";
import { RefText, Section } from "@/components/fx";
import { dateTime, readableText } from "@/lib/format";
import type { JournalEntry, WorkflowDetail } from "@/lib/types";
import { AP_ACCOUNT, paymentMethod } from "./helpers";
import { SECTION_IDS, scrollToSection } from "./parts";

function Row({ label, id, status, amount, children }: { label: string; id: ReactNode; status?: ReactNode; amount?: number | null; children?: ReactNode }) {
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="w-16 shrink-0 text-xs leading-5 text-ink-3">{label}</span>
          {id}
        </span>
        {amount !== null && amount !== undefined ? <Money value={amount} className="shrink-0 font-mono text-xs text-ink-2" /> : null}
      </div>
      {children || status ? (
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pl-[4.625rem] text-xs leading-5 text-ink-3">
          <span className="min-w-0 truncate">{children}</span>
          {status}
        </div>
      ) : null}
    </li>
  );
}

function debitText(entry: JournalEntry): string {
  const line = (entry.lines ?? []).find((row) => row.debit > 0 && row.account_code !== AP_ACCOUNT) ?? (entry.lines ?? []).find((row) => row.debit > 0);
  return line ? `Dr ${line.account_code} ${line.account_name}` : entry.memo;
}

/** Whether the workflow has put anything on the books yet (a posted entry, a payment or a rule). */
export function hasLedger(data: WorkflowDetail): boolean {
  return (
    data.journal_entries.some((entry) => entry.status === "posted") || !!data.bill?.payment_ref || !!data.bill?.paid_at || !!data.rule
  );
}

/**
 * What the workflow has booked so far, at a glance: the bill, the payment, the entries and the rule, each id a
 * jump to the full record further down the page.
 */
export function LedgerSummary({ data }: { data: WorkflowDetail }) {
  const { bill, rule } = data;
  const entries = data.journal_entries.filter((entry) => entry.status === "posted");
  const jump = (target: string, title: string, id: string) => (
    <RefText onClick={() => scrollToSection(target)} title={title}>
      {id}
    </RefText>
  );
  return (
    <Section title="Ledger" description="What this workflow has put on the books so far" contentClassName="pt-0">
      <ul className="divide-y divide-line">
        {bill ? (
          <Row
            label="Bill"
            id={jump(SECTION_IDS.evidence, "Show the bill on the page", bill.id)}
            amount={bill.amount}
            status={<StatusChip kind="bill" status={bill.status} viewer="employee" className="text-xs" />}
          >
            {bill.vendor_name} · {bill.invoice_number}
          </Row>
        ) : null}
        {bill && (bill.payment_ref || bill.paid_at) ? (
          <Row label="Payment" id={<span className="font-mono text-xs text-ink-2">{bill.payment_ref ?? "Recorded"}</span>}>
            {[paymentMethod(bill.payment_method), bill.paid_at ? dateTime(bill.paid_at) : null].filter(Boolean).join(" · ")}
          </Row>
        ) : null}
        {entries.map((entry) => (
          <Row key={entry.id} label="Posted" id={jump(SECTION_IDS.entries, "Show this entry on the page", entry.id)} amount={entry.total}>
            {debitText(entry)}
          </Row>
        ))}
        {rule ? (
          <Row label="Rule" id={jump(SECTION_IDS.rule, "Show this rule on the page", rule.id)} status={<StatusChip kind="rule" status={rule.status} className="text-xs" />}>
            {readableText(rule.title)}
          </Row>
        ) : null}
      </ul>
    </Section>
  );
}
