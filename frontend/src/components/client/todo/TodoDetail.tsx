"use client";

import { useId } from "react";
import { ActorChip, Money, StatusText } from "@/components/domain";
import { RefText } from "@/components/fx";
import { dateTime, timeAgo } from "@/lib/format";
import type { TodoItem } from "@/lib/types";
import { GenericDecision } from "./GenericDecision";
import { headline, kindLabel, outcomeOf } from "./helpers";
import { MissingDocument } from "./MissingDocument";
import { DecisionBanner, Unbroken } from "./parts";
import { PaymentAuthorization } from "./PaymentAuthorization";
import { TransactionExplanation } from "./TransactionExplanation";

/**
 * The selected to-do: what is being asked and by whom, then the decision itself laid out for its kind.
 * Read-only once decided: the label says what became of it and the banner who decided and when. The page remounts
 * it per item (key), which also resets every form and dialog.
 */
export function TodoDetail({ item, onDecided }: { item: TodoItem; onDecided: (updated: TodoItem) => void }) {
  const { approval } = item;
  const titleId = useId();
  const readOnly = approval.status !== "pending";
  const isPayment = approval.kind === "payment_authorization";
  // The amount goes beside the headline only when nothing below states it already (the payment card, the bank line
  // or the bill all carry it).
  const amountBelow = isPayment || Boolean(item.txn) || Boolean(item.bill);
  const showAmount = (readOnly || !isPayment) && !amountBelow && approval.amount !== null && approval.amount !== undefined;

  return (
    <article aria-labelledby={titleId} className="@container/detail min-w-0 motion-safe:animate-fade-in">
      <header>
        {readOnly ? (
          <StatusText className="font-medium">{outcomeOf(approval).title}</StatusText>
        ) : (
          <p className="text-[0.8125rem] font-medium leading-5 text-ink-2">{kindLabel(approval.kind)}</p>
        )}

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id={titleId} className="min-w-0 flex-[1_1_20rem] break-words text-xl font-semibold leading-7 tracking-[-0.015em] text-ink">
            <Unbroken text={headline(item)} />
          </h2>
          {showAmount ? <Money value={approval.amount} className="font-mono text-lg font-medium tracking-[-0.02em] text-ink" /> : null}
        </div>

        <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] leading-5 text-ink-3">
          <span>Asked by</span>
          <ActorChip actor={approval.requested_by} label={approval.requested_by_label} className="text-ink-2" />
          {approval.requested_at ? (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={approval.requested_at} title={dateTime(approval.requested_at)}>
                {timeAgo(approval.requested_at)}
              </time>
            </>
          ) : null}
          {approval.id ? (
            <>
              <span aria-hidden="true">·</span>
              <RefText>{approval.id}</RefText>
            </>
          ) : null}
        </p>
      </header>

      <div className="mt-7 space-y-8">
        {/* a transaction answer is shown in its own place in the panel below, so the banner leaves it out */}
        {readOnly ? <DecisionBanner approval={approval} showNote={approval.kind !== "transaction_explanation"} /> : null}
        {approval.kind === "payment_authorization" ? (
          <PaymentAuthorization item={item} readOnly={readOnly} onDecided={onDecided} />
        ) : approval.kind === "transaction_explanation" ? (
          <TransactionExplanation item={item} readOnly={readOnly} onDecided={onDecided} />
        ) : approval.kind === "missing_document" ? (
          <MissingDocument item={item} readOnly={readOnly} onDecided={onDecided} />
        ) : (
          <GenericDecision item={item} readOnly={readOnly} onDecided={onDecided} />
        )}
      </div>
    </article>
  );
}
