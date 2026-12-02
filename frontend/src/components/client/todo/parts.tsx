"use client";

import { useId, type ReactNode } from "react";
import {
  BookOpen,
  ChartLine,
  CircleCheck,
  FileText,
  Landmark,
  Receipt,
  Scale,
  StickyNote,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Callout } from "@/components/ui";
import { Money, StatusChip } from "@/components/domain";
import { Panel } from "@/components/fx";
import { dateAbsolute, dateTime } from "@/lib/format";
import type { Approval, BankTxn, Bill, Evidence } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  decisionNote,
  DUE_TEXT,
  dueInfo,
  evidenceDetail,
  ISO_DATE_IN_TEXT,
  outcomeOf,
  policySentence,
  readableDate,
  sameText,
} from "./helpers";

// ───────────────────────────── text ─────────────────────────────
/**
 * The runs a line must never break inside: ISO dates (shown as "Nov 24"), readable dates ("Nov 24", "Nov 24, 2025")
 * and hyphenated words and references (Co-op, MC-5582, ACH-20261127-0071, RULE-001).
 */
const UNBROKEN = new RegExp(
  `${ISO_DATE_IN_TEXT.source}|\\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{1,2}(?:, \\d{4})?\\b|[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+`,
  "g",
);
const ISO_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Text from the API as the page shows it: ISO dates in the same format as the cards ("2026-11-24" -> "Nov 24")
 * and every date and reference kept on one line.
 */
export function Unbroken({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(UNBROKEN)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <span key={start} className="whitespace-nowrap">
        {ISO_ONLY.test(match[0]) ? readableDate(match[0]) : match[0]}
      </span>,
    );
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

// ───────────────────────────── structure ─────────────────────────────
/** A titled block inside the detail: a small heading, a hairline, then the content. */
export function DetailSection({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn("min-w-0", className)}>
      <h3 id={headingId} className="border-b border-line pb-2 text-[0.8125rem] font-semibold leading-5 tracking-tight text-ink">
        {title}
      </h3>
      <div className="pt-3">{children}</div>
    </section>
  );
}

/**
 * The decision object (a payment card or an answer form) with the reasons beside it once the detail pane is wide
 * enough, and under it when it is not.
 */
export function DecisionGrid({ main, aside }: { main: ReactNode; aside?: ReactNode }) {
  if (!aside) return <div className="min-w-0 max-w-[36rem]">{main}</div>;
  return (
    <div className="grid items-start gap-8 @2xl/detail:grid-cols-[minmax(0,1fr)_17rem] @2xl/detail:gap-9">
      <div className="min-w-0">{main}</div>
      <div className="min-w-0 space-y-7">{aside}</div>
    </div>
  );
}

/** The surface a decision is made on. While it waits on the client its frame takes the client's colour. */
export function DecisionPanel({ waiting, children }: { waiting: boolean; children: ReactNode }) {
  return (
    <Panel padded={false} className={cn("@container/panel", waiting && "border-info-line")}>
      {children}
    </Panel>
  );
}

/** One band of a decision panel; every band after the first starts on a hairline. */
export function PanelBand({ children, divided = false, className }: { children: ReactNode; divided?: boolean; className?: string }) {
  return <div className={cn("px-4 py-4 @sm/panel:px-5", divided && "border-t border-line", className)}>{children}</div>;
}

/** The action row at the foot of a decision panel: an optional hint, then the buttons with the primary last. */
export function PanelFooter({ note, children }: { note?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-line px-4 py-4 @sm/panel:px-5">
      {note ? <p className="min-w-0 flex-[1_1_14rem] text-xs leading-5 text-ink-3">{note}</p> : null}
      <div className="flex w-full flex-col-reverse gap-2 @sm/panel:w-auto @sm/panel:flex-row">{children}</div>
    </div>
  );
}

/** The plain-English summary that opens a decision. */
export function Lede({ text }: { text: string }) {
  return (
    <p className="max-w-2xl break-words text-[0.9375rem] leading-relaxed text-ink-2">
      <Unbroken text={text} />
    </p>
  );
}

/** The question the client is asked, set a little larger than the text around it. */
export function Question({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="ui-label">{label}</p>
      <p className="mt-1.5 break-words text-[0.9375rem] leading-6 text-ink">
        <Unbroken text={text} />
      </p>
    </div>
  );
}

// ───────────────────────────── dates ─────────────────────────────
/** " · in 13 days" after a due date, coloured by how close it is. Nothing when the date is unknown. */
export function DueNote({ days }: { days: number | null }) {
  const info = dueInfo(days);
  if (!info) return null;
  return <span className={cn("whitespace-nowrap", DUE_TEXT[info.tone])}> · {info.text.replace(/^Due /, "")}</span>;
}

// ───────────────────────────── bank transaction ─────────────────────────────
/**
 * A line from the bank statement: the bank's own description in mono, date and account, the signed amount.
 * `showExplanation={false}` leaves out the explanation on file when the page shows the answer itself.
 */
export function StatementLine({ txn, label, showExplanation = true }: { txn: BankTxn; label?: string; showExplanation?: boolean }) {
  const moneyIn = txn.amount > 0;
  return (
    <div className="min-w-0">
      {label ? <p className="ui-label mb-2.5">{label}</p> : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words font-mono text-[0.8125rem] font-medium leading-5 tracking-[-0.01em] text-ink">{txn.description}</p>
          <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
            <span className="whitespace-nowrap">{dateAbsolute(txn.date)}</span> · <span className="whitespace-nowrap">{txn.account}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <Money value={txn.amount} className="block font-mono text-[0.9375rem] font-medium leading-5 tracking-[-0.02em] text-ink" />
          <p className="mt-1 text-xs leading-5 text-ink-3">{moneyIn ? "Money in" : "Money out"}</p>
        </div>
      </div>
      {showExplanation && txn.explanation ? (
        <p className="mt-3 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-2">
          <span className="font-medium text-ink">Explanation on file: </span>
          {txn.explanation}
        </p>
      ) : null}
    </div>
  );
}

// ───────────────────────────── bill ─────────────────────────────
/** A bill in two lines: vendor and amount, then invoice number, dates and its status. */
export function BillLines({ bill, label }: { bill: Bill; label?: string }) {
  return (
    <div className="min-w-0">
      {label ? <p className="ui-label mb-2.5">{label}</p> : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium leading-5 text-ink">{bill.vendor_name}</p>
          <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
            <span className="whitespace-nowrap">
              Invoice <span className="font-mono text-xs text-ink-2">{bill.invoice_number}</span>
            </span>{" "}
            · <span className="whitespace-nowrap">{dateAbsolute(bill.invoice_date)}</span> ·{" "}
            <span className="whitespace-nowrap">Due {dateAbsolute(bill.due_date)}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Money value={bill.amount} className="font-mono text-[0.9375rem] font-medium leading-5 tracking-[-0.02em] text-ink" />
          <StatusChip kind="bill" status={bill.status} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── reasons ─────────────────────────────
const EVIDENCE_ICON: Record<Evidence["type"], LucideIcon> = {
  document: FileText,
  journal_entry: BookOpen,
  bank_txn: Landmark,
  rule: Scale,
  report: ChartLine,
  note: StickyNote,
  vendor: Store,
  bill: Receipt,
};

/** A short attributed note: who said it, then what they said. */
function Quote({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cn("border-l-2 border-line-2 pl-3", className)}>
      <figcaption className="text-xs font-medium leading-4 text-ink-2">{title}</figcaption>
      <blockquote className="mt-1 break-words text-[0.8125rem] leading-5 text-ink-2">{children}</blockquote>
    </figure>
  );
}

/** What a "Who checked this" section has left to say once the repeats are taken out. */
export interface CheckedContent {
  /** the detail of the evidence row named like the section, which answers the section's question */
  lead: string | null;
  rows: Evidence[];
  recommendation: string | null;
}

/**
 * The evidence behind a request plus the bot's recommendation, without the repeats: rows the page already shows
 * (`restated`, see `restatedOnPage`), a row named like the section (its detail becomes the section's sentence), and
 * a recommendation that only repeats a row. Null when nothing is left. Pass `recommendation: false` to leave the
 * recommendation out (it is shown elsewhere, or it is pre-decision copy).
 */
export function checkedContent(
  approval: Approval,
  title: string,
  { restated, recommendation: withRecommendation = true }: { restated?: (item: Evidence) => boolean; recommendation?: boolean } = {},
): CheckedContent | null {
  const all = approval.evidence ?? [];
  const named = all.find((item) => sameText(item.label, title) && item.detail);
  const lead = named?.detail ?? null;
  const rows = all.filter((item) => item !== named && !sameText(item.label, title) && !restated?.(item));
  const said = approval.recommendation?.trim() || null;
  const recommendation =
    withRecommendation && said && !all.some((item) => sameText(item.detail, said) || sameText(item.label, said)) ? said : null;
  return lead || rows.length > 0 || recommendation ? { lead, rows, recommendation } : null;
}

/** The checks behind a request, from `checkedContent`. */
export function WhoChecked({
  approval,
  content,
  title = "Who checked this",
}: {
  approval: Approval;
  content: CheckedContent | null;
  title?: string;
}) {
  if (!content) return null;
  const { lead, rows, recommendation } = content;
  return (
    <DetailSection title={title}>
      {lead ? (
        <p className="break-words text-[0.8125rem] leading-5 text-ink-2">
          <Unbroken text={lead} />
        </p>
      ) : null}
      {rows.length > 0 ? (
        <ul className={cn("divide-y divide-line", lead ? "mt-1.5" : "-mt-1.5")}>
          {rows.map((item, index) => {
            const Icon = EVIDENCE_ICON[item.type] ?? StickyNote;
            const detail = evidenceDetail(item);
            return (
              <li key={`${item.type}-${item.id ?? index}-${index}`} className="flex items-start gap-2.5 py-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "break-words font-medium leading-5 text-ink",
                      item.type === "bank_txn" ? "font-mono text-xs tracking-[-0.01em]" : "text-[0.8125rem]",
                    )}
                  >
                    <Unbroken text={item.label} />
                  </p>
                  {detail ? (
                    <p className="mt-0.5 break-words text-xs leading-[1.125rem] text-ink-3">
                      <Unbroken text={detail} />
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {recommendation ? (
        rows.length > 0 ? (
          <Quote title={`Recommendation from ${approval.requested_by_label || "the firm"}`} className="mt-3">
            <Unbroken text={recommendation} />
          </Quote>
        ) : (
          <p className={cn("break-words text-[0.8125rem] leading-5 text-ink-2", lead && "mt-2")}>
            <Unbroken text={recommendation} />
          </p>
        )
      ) : null}
    </DetailSection>
  );
}

/**
 * How the client's answer to a question is used. The bot's note on a question it will not answer itself ("We do
 * not guess. Your answer decides how this is booked ..."), shown while the question is open.
 */
export function AnswerUse({ approval }: { approval: Approval }) {
  if (!approval.recommendation) return null;
  return (
    <DetailSection title="How we use your answer">
      <p className="break-words text-[0.8125rem] leading-5 text-ink-2">
        <Unbroken text={approval.recommendation} />
      </p>
    </DetailSection>
  );
}

export function ImpactNote({ approval, title = "What happens next" }: { approval: Approval; title?: string }) {
  if (!approval.impact) return null;
  return (
    <DetailSection title={title}>
      <p className="break-words text-[0.8125rem] leading-5 text-ink-2">
        <Unbroken text={approval.impact} />
      </p>
    </DetailSection>
  );
}

/** Why the request comes to the client, as a plain sentence (the policy's internal id is left out). */
export function PolicyNote({ policy }: { policy: string | null | undefined }) {
  const sentence = policySentence(policy);
  if (!sentence) return null;
  return (
    <DetailSection title="Why this comes to you">
      <p className="break-words text-[0.8125rem] leading-5 text-ink-2">
        <Unbroken text={sentence} />
      </p>
    </DetailSection>
  );
}

// ───────────────────────────── documents ─────────────────────────────
/** A file already arrived for a missing-document request that is still open. */
export function ReceivedNote({ filename }: { filename: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok-fg" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[0.8125rem] font-medium leading-5 text-ink">We received a file for this</p>
        <p className="mt-0.5 break-words text-[0.8125rem] leading-5 text-ink-2">
          <span className="font-medium text-ink">{filename}</span> is with the bots now. You can send a different file below if that
          was the wrong one.
        </p>
      </div>
    </div>
  );
}

// ───────────────────────────── decided items ─────────────────────────────
/**
 * Who decided a decided item and when ("Declined by Maya Okafor", then the time and the note), at the top of it.
 * The outcome itself is the item's label just above, so the banner does not repeat it when it can name the person.
 * `showNote={false}` when the page shows the note in its own place (a transaction answer).
 */
export function DecisionBanner({ approval, showNote = true }: { approval: Approval; showNote?: boolean }) {
  const outcome = outcomeOf(approval);
  const title = approval.decided_by && outcome.verb ? `${outcome.verb} by ${approval.decided_by}` : outcome.title;
  const note = showNote ? decisionNote(approval) : null;
  return (
    <Callout tone={outcome.tone} title={title}>
      {approval.decided_at ? (
        <p>
          <time dateTime={approval.decided_at}>{dateTime(approval.decided_at)}</time>
        </p>
      ) : null}
      {note ? (
        <p className="mt-1 break-words">
          <span className="font-medium text-ink">Note:</span> {note}
        </p>
      ) : null}
      {!approval.decided_at && !note ? <p>This item is closed. Nothing more is needed from you.</p> : null}
    </Callout>
  );
}
