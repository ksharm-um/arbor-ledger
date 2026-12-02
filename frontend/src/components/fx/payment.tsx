"use client";

/**
 * PaymentCard: the payment summary a client authorizes. Payee, the amount as the largest thing on it, the invoice
 * facts in ruled rows, the status as a marker plus words, and a footer for the Authorize / Decline buttons.
 *
 * Usage reference: docs/FRONTEND_FX_AGENTIC.md
 */
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type PaymentStatus = "draft" | "awaiting" | "authorized" | "paid" | "blocked" | "declined";

export interface PaymentRow {
  label: string;
  value: ReactNode;
  /** set the value in the mono face: invoice numbers, references, account endings */
  mono?: boolean;
}

export interface PaymentCardProps {
  payee: ReactNode;
  /** USD */
  amount: number;
  /** one line under the amount: what the payment is for */
  memo?: ReactNode;
  /** label / value facts: invoice, due date, paid from, reference. Empty values render as a dash */
  rows?: PaymentRow[];
  /** drives the marker, the words and a quiet treatment: awaiting = info, paid = ok, blocked = danger, declined = muted */
  status?: PaymentStatus;
  /** replaces the default words for the status, e.g. "Needs your OK" */
  statusLabel?: string;
  /** the action buttons (kit Buttons): the primary last, so it sits at the right */
  footer?: ReactNode;
  className?: string;
}

const STATUS: Record<PaymentStatus, { label: string; marker: string; text: string; frame: string }> = {
  draft: { label: "Draft", marker: "bg-ink-4", text: "text-ink-3", frame: "" },
  awaiting: { label: "Awaiting authorization", marker: "bg-info", text: "text-info-fg", frame: "border-info-line" },
  authorized: { label: "Authorized", marker: "bg-accent", text: "text-accent-fg", frame: "" },
  paid: { label: "Paid", marker: "", text: "text-ok-fg", frame: "" },
  blocked: { label: "Blocked", marker: "bg-danger", text: "text-danger-fg", frame: "border-danger-line" },
  declined: { label: "Declined", marker: "bg-ink-4", text: "text-ink-3", frame: "" },
};

/** "$8,450" and ".00" apart, so the cents can sit back. */
function splitAmount(amount: number): { whole: string; cents: string } {
  const safe = Number.isFinite(amount) ? amount : 0;
  const [whole, cents = "00"] = Math.abs(safe).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(".");
  return { whole: `${safe < 0 ? "-" : ""}$${whole}`, cents };
}

function isEmpty(value: ReactNode): boolean {
  return value === null || value === undefined || value === "" || value === false;
}

/**
 * An ordinary card. It fills the width it is given: put it in a column of about 26 to 30rem. `className` goes on
 * the card and wins over its defaults.
 */
export function PaymentCard({ payee, amount, memo, rows, status, statusLabel, footer, className }: PaymentCardProps) {
  const look = status ? STATUS[status] : null;
  const muted = status === "declined";
  const { whole, cents } = splitAmount(amount);

  return (
    <div data-status={status} className={cn("ui-card @container overflow-hidden", look?.frame, className)}>
      <div className="p-5 @md:p-6">
        <div className="flex items-center justify-between gap-4">
          <p className="ui-label">Pay to</p>
          {look ? (
            <p className={cn("flex min-w-0 items-center gap-1.5 text-[0.8125rem] font-medium leading-5", look.text)}>
              {status === "paid" ? (
                <Check className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-[2px]", look.marker)} />
              )}
              <span className="truncate">{statusLabel ?? look.label}</span>
            </p>
          ) : null}
        </div>
        <p className={cn("mt-1 text-base font-semibold leading-6 tracking-[-0.011em]", muted ? "text-ink-2" : "text-ink")}>{payee}</p>

        <p className={cn("ui-figure mt-6 text-[2.5rem] @md:text-5xl", muted && "text-ink-3")}>
          {whole}
          {/* declined: the whole figure is already ink-3; ink-4 cents would fall below 3:1 even at this size */}
          <span className="text-ink-3">.{cents}</span>
        </p>
        {isEmpty(memo) ? null : <p className="mt-2.5 text-[0.8125rem] leading-5 text-ink-3">{memo}</p>}
      </div>

      {rows && rows.length > 0 ? (
        <dl className="border-t border-line">
          {rows.map((row, index) => {
            const empty = isEmpty(row.value);
            return (
              <div
                key={`${row.label}-${index}`}
                className="flex items-baseline justify-between gap-6 border-b border-line px-5 py-2.5 last:border-b-0 @md:px-6"
              >
                <dt className="shrink-0 text-[0.8125rem] leading-5 text-ink-3">{row.label}</dt>
                <dd
                  className={cn(
                    "min-w-0 break-words text-right leading-5",
                    row.mono ? "font-mono text-xs tabular-nums tracking-[-0.01em]" : "text-[0.8125rem] font-medium",
                    empty ? "text-ink-3" : "text-ink",
                  )}
                >
                  {empty ? "—" : row.value}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}

      {isEmpty(footer) ? null : (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-4 @md:px-6 @max-xs:[&>*]:flex-1">{footer}</div>
      )}
    </div>
  );
}
