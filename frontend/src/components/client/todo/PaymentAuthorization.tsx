"use client";

import { Disclosure } from "@/components/ui";
import { useState, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { Button, ConfirmDialog } from "@/components/ui";
import { DocumentPreview, Money } from "@/components/domain";
import { PaymentCard, type PaymentRow, type PaymentStatus } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { dateAbsolute, money } from "@/lib/format";
import type { TodoItem } from "@/lib/types";
import { daysUntil, outcomeWord, paymentFacts, policySentence, restatedOnPage } from "./helpers";
import { checkedContent, DecisionGrid, DueNote, ImpactNote, Lede, PolicyNote, WhoChecked } from "./parts";
import { useDecide } from "./useDecide";

const CHECKED_TITLE = "Who checked this";

/** The card's status: waiting on the client while open, then what became of the payment. */
function cardStatus(item: TodoItem, readOnly: boolean): { status: PaymentStatus; label?: string } {
  const { approval, bill } = item;
  if (!readOnly) return { status: "awaiting", label: "Needs your OK" };
  if (approval.status === "approved" || approval.status === "corrected") {
    return bill?.status === "paid" ? { status: "paid" } : { status: "authorized", label: outcomeWord(approval) };
  }
  if (approval.status === "rejected") return { status: "declined" };
  return { status: "draft", label: outcomeWord(approval) };
}

export function PaymentAuthorization({
  item,
  readOnly,
  onDecided,
}: {
  item: TodoItem;
  readOnly: boolean;
  onDecided: (updated: TodoItem) => void;
}) {
  const { approval, bill, document: doc } = item;
  const { meta } = usePortal();
  const facts = paymentFacts(item);
  const { busy, decide } = useDecide(approval.id, onDecided);
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);

  const allowed = approval.allowed_decisions ?? [];
  const canApprove = !readOnly && allowed.includes("approve");
  const canReject = !readOnly && allowed.includes("reject");

  const dueDate = bill?.due_date ?? approval.due_date;
  const days = bill ? bill.days_until_due : daysUntil(approval.due_date, meta.today);
  const payee = facts.payee ?? "the vendor";
  const bookedAs = item.booked_as ?? bill?.category_name ?? null;
  const status = cardStatus(item, readOnly);
  // The payment goes out on its payment date: today (or a date already past) means as soon as it is authorized.
  const payDays = facts.payDate ? daysUntil(facts.payDate, meta.today) : null;
  const paysNow = payDays !== null && payDays <= 0;
  const payDateText = facts.payDate ? (paysNow ? `${dateAbsolute(meta.today)} (today)` : dateAbsolute(facts.payDate)) : null;
  const whenItGoes = paysNow
    ? "Once you authorize it, the payment goes out today."
    : facts.payDate
      ? `Once you authorize it, the payment goes out on ${dateAbsolute(facts.payDate)}.`
      : null;

  // The facts the authorization covers, in the order a person checks them.
  const rows: PaymentRow[] = [];
  if (bill) {
    rows.push({ label: "Invoice", value: bill.invoice_number, mono: true }, { label: "Invoice date", value: dateAbsolute(bill.invoice_date) });
  }
  if (dueDate) {
    rows.push({
      label: "Due",
      value: (
        <>
          {dateAbsolute(dueDate)}
          {readOnly ? null : <DueNote days={days} />}
        </>
      ),
    });
  }
  if (bookedAs) rows.push({ label: "Booked as", value: bookedAs });
  if (facts.from) rows.push({ label: "Pays from", value: facts.from });
  rows.push({
    label: "Pays to",
    value: facts.toLast4 ? `Account ending ••${facts.toLast4}` : payee,
  });
  if (facts.method) rows.push({ label: "Payment method", value: facts.method });
  if (payDateText) rows.push({ label: "Payment date", value: readOnly ? dateAbsolute(facts.payDate) : payDateText });
  if (readOnly && bill?.payment_ref) rows.push({ label: "Payment reference", value: bill.payment_ref, mono: true });

  // What the confirmation restates, so the client sees exactly what the authorization covers.
  const restated: { label: string; value: ReactNode }[] = [
    { label: "Payee", value: payee },
    { label: "Amount", value: <Money value={facts.amount} className="font-semibold" /> },
  ];
  if (facts.toLast4) restated.push({ label: "To account ending", value: <span className="font-mono text-xs">••{facts.toLast4}</span> });
  if (facts.from) restated.push({ label: "From", value: facts.from });
  if (payDateText) restated.push({ label: "Payment date", value: payDateText });

  const footer =
    canApprove || canReject ? (
      <>
        {canReject ? (
          <Button variant="secondary" disabled={busy} onClick={() => setDialog("reject")}>
            Decline
          </Button>
        ) : null}
        {canApprove ? (
          <Button disabled={busy} onClick={() => setDialog("approve")}>
            Authorize payment
          </Button>
        ) : null}
      </>
    ) : null;

  // The reasons beside the card. The checks leave out what the card and the invoice below already show. Once decided,
  // the pre-decision copy goes ("ready to pay on ...", "What happens when you authorize", why it comes to you): the
  // banner above says what happened.
  const checked = checkedContent(approval, CHECKED_TITLE, {
    restated: restatedOnPage(item, { bill: Boolean(bill), document: Boolean(doc), bookedAs: Boolean(bookedAs) }),
  });
  const showImpact = !readOnly && Boolean(approval.impact);
  const showPolicy = !readOnly && Boolean(policySentence(approval.policy));
  const hasReasons = showImpact || Boolean(checked) || showPolicy;

  return (
    <div className="space-y-8">
      {!readOnly && approval.summary ? <Lede text={approval.summary} /> : null}

      <DecisionGrid
        main={
          <>
            <PaymentCard
              payee={facts.payee ?? "The vendor"}
              amount={facts.amount ?? 0}
              memo={bill?.description}
              status={status.status}
              statusLabel={status.label}
              rows={rows}
              footer={footer}
            />
            <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-ink-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Nothing leaves your account without you.{!readOnly && whenItGoes ? ` ${whenItGoes}` : ""} This demo simulates the
                payment - no real money moves.
              </span>
            </p>
          </>
        }
        aside={
          hasReasons ? (
            <>
              {showImpact ? <ImpactNote approval={approval} title="What happens when you authorize" /> : null}
              <WhoChecked approval={approval} content={checked} title={CHECKED_TITLE} />
              {showPolicy ? <PolicyNote policy={approval.policy} /> : null}
            </>
          ) : null
        }
      />

      {doc ? (
        <Disclosure title="Source invoice">
          <DocumentPreview key={doc.id} portal="client" doc={doc} className="h-[30rem] @2xl/detail:h-[38rem]" />
        </Disclosure>
      ) : null}

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title="Authorize this payment?"
        description="Your authorization covers exactly this payee, amount and bank account. If any of them changes, we ask you again."
        confirmLabel="Authorize payment"
        onConfirm={() => decide({ decision: "approve" }, "Payment authorized")}
      >
        <dl className="divide-y divide-line rounded-[var(--r-ctl)] border border-line bg-well px-3">
          {restated.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4 py-2">
              <dt className="shrink-0 text-[0.8125rem] leading-5 text-ink-3">{row.label}</dt>
              <dd className="min-w-0 break-words text-right text-[0.8125rem] font-medium leading-5 text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs leading-5 text-ink-3">
          {paysNow ? "The payment goes out as soon as you confirm. " : ""}This demo simulates the payment - no real money moves.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title="Decline this payment?"
        description={
          <>
            {facts.amount !== null ? `${money(facts.amount)} to ${payee}` : `The payment to ${payee}`} will not be sent. Your
            accountant sees your reason and follows up.
          </>
        }
        confirmLabel="Decline payment"
        noteLabel="Why are you declining?"
        notePlaceholder="For example: wrong amount, already paid, or I want to talk to the vendor first"
        noteRequired
        onConfirm={(note) => decide({ decision: "reject", note }, "Payment declined")}
      />
    </div>
  );
}
