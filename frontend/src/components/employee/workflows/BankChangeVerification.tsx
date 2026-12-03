"use client";

import { useState } from "react";
import { BadgeCheck, Phone, X } from "lucide-react";
import { Money, StatusText } from "@/components/domain";
import { Disclosure, Button, ConfirmDialog, CopyButton, Field, Input } from "@/components/ui";
import { cn, dateLong, readableText } from "@/lib/format";
import type { DecisionInput } from "@/lib/types";
import { hasInjection, payloadLast4, payloadText } from "./helpers";
import { EvidenceList, ExactAction, Impact, Policy, Recommendation } from "./package-parts";
import { BankEnding, DecisionBar, DocumentFlags, SectionLabel, type ControlProps } from "./parts";

/**
 * The decision with the account the employee verified by phone: the control plane compares its last four digits with
 * the account on the invoice and refuses a mismatch, saying both endings.
 */
type VerifiedDecision = DecisionInput & { verified_last4: string };

const FOUR_DIGITS = /^\d{4}$/;

/**
 * Class D block: the bank details on an invoice differ from the vendor file. A human must call the vendor on the
 * number already on file before any payment can be prepared.
 */
export function BankChangeVerification({ approval, context, detail, decision }: ControlProps) {
  const allowed = approval.allowed_decisions;
  const payload = approval.action.payload;
  const vendor = detail.data?.vendor ?? context.vendor;
  const bill = detail.data?.bill ?? context.bill;
  const doc = detail.data?.document ?? context.document;

  const onFile = vendor?.bank_last4 ?? payloadLast4(payload, "file");
  const onInvoice = payloadLast4(payload, "invoice") ?? doc?.extracted?.remit_to_bank_last4 ?? null;
  const vendorName = vendor?.name ?? bill?.vendor_name ?? doc?.extracted?.vendor_name ?? payloadText(payload, "vendor_name", "vendor") ?? "the vendor";
  const phone = vendor?.phone ?? null;
  const differs = !!onFile && !!onInvoice && onFile !== onInvoice;
  const invoiceNumber = bill?.invoice_number ?? doc?.extracted?.invoice_number ?? null;
  const amount = bill?.amount ?? approval.amount ?? doc?.extracted?.total ?? null;
  // instructions in the document send the entry to an employee review (POL-B5) before the client is asked to authorize
  const reviewFirst = hasInjection(doc);

  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  /** the last four digits of the account the vendor confirmed on the phone */
  const [verified, setVerified] = useState("");

  return (
    <>
      <div className="space-y-9 px-5 pb-8 pt-6">
        {/* the two accounts, side by side */}
        <div className="grid overflow-hidden rounded-[var(--r-ctl)] border border-line @lg:grid-cols-2">
          <div className="min-w-0 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="ui-label">Bank account on file</p>
              {vendor ? (
                vendor.bank_verified ? (
                  <StatusText tone="emerald">Verified</StatusText>
                ) : (
                  <StatusText tone="amber">Not verified</StatusText>
                )
              ) : null}
            </div>
            <p className="mt-3 text-[2rem] font-medium leading-none tracking-[-0.02em] text-ink">
              <BankEnding last4={onFile} />
            </p>
            <p className="mt-2.5 text-sm leading-5 text-ink-2">{vendorName}</p>
            <div className="mt-4 border-t border-line pt-3.5">
              <p className="ui-label">Vendor phone on file</p>
              {phone ? (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className="-my-1.5 inline-flex items-center gap-2 rounded-[4px] py-1.5 text-[0.9375rem] font-medium tabular-nums text-ink underline decoration-line-2 underline-offset-4 transition-colors hover:decoration-ink-3"
                  >
                    <Phone className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                    {phone}
                  </a>
                  <CopyButton value={phone} aria-label="Copy vendor phone number" />
                </div>
              ) : (
                <p className="mt-1 text-[0.8125rem] leading-5 text-warn-fg">
                  No phone number on file. Use a known contact from the client&apos;s records, never one from the invoice.
                </p>
              )}
              {vendor?.payment_terms ? <p className="mt-1.5 text-xs leading-4 text-ink-3">Terms on file: {vendor.payment_terms}</p> : null}
            </div>
          </div>

          <div
            className={cn(
              "min-w-0 border-t border-line p-4 sm:p-5 @lg:border-l @lg:border-t-0",
              differs || !onFile ? "bg-danger-soft" : null,
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="ui-label">Bank account on this invoice</p>
              {differs ? <StatusText tone="rose">Does not match</StatusText> : <StatusText tone="amber">Unverified</StatusText>}
            </div>
            <p className={cn("mt-3 text-[2rem] font-medium leading-none tracking-[-0.02em]", differs ? "text-danger-fg" : "text-ink")}>
              <BankEnding last4={onInvoice} />
            </p>
            <p className="mt-2.5 text-sm leading-5 text-ink-2">
              {invoiceNumber ? (
                <>
                  Invoice <span className="font-mono text-[0.8125rem]">{invoiceNumber}</span>
                </>
              ) : (
                "Requested on the uploaded invoice"
              )}
              {amount !== null ? (
                <>
                  <span aria-hidden="true" className="text-ink-4">
                    {" · "}
                  </span>
                  <Money value={amount} className="text-ink" />
                </>
              ) : null}
            </p>
            <div className="mt-4 space-y-1 border-t border-line pt-3.5 text-xs leading-5 text-ink-3">
              {bill?.due_date ? <p>Due {dateLong(bill.due_date)}. No payment is prepared while this block is open.</p> : null}
              <p>Contact details printed on the invoice are untrusted until the change is confirmed.</p>
            </div>
          </div>
        </div>

        {approval.summary ? <p className="max-w-3xl text-[0.9375rem] leading-relaxed text-ink">{readableText(approval.summary)}</p> : null}

        <div className="min-w-0">
          <SectionLabel>Verification procedure</SectionLabel>
          <ol className="space-y-2 text-sm leading-6 text-ink-2">
            {[
              <>
                Call {vendorName} on the number already on file{phone ? <>, <span className="font-mono text-[0.8125rem] text-ink">{phone}</span></> : null}. Never use a
                number from the invoice or an email.
              </>,
              <>Confirm the change with a known contact, and ask for the last 4 digits of the new account.</>,
              <>Enter those 4 digits and who you spoke with, and when, in the confirmation. Bots cannot clear this block.</>,
            ].map((step, index) => (
              <li key={index} className="flex gap-3">
                <span aria-hidden="true" className="w-4 shrink-0 font-mono text-xs leading-6 text-ink-3">
                  {index + 1}
                </span>
                <span className="min-w-0">{step}</span>
              </li>
            ))}
          </ol>
        </div>

      <div className="px-5 py-3"><Disclosure title="Evidence and policy">
        <DocumentFlags doc={doc} />

        <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
          <Recommendation approval={approval} />
          <Impact approval={approval} />
          <Policy approval={approval} />
          <ExactAction approval={approval} />
        </div>
        <EvidenceList approval={approval} context={context} />
      </Disclosure></div>
      </div>

      <DecisionBar
        hint="Either decision is recorded with your note on the audit trail. Bots cannot clear this block."
        primary={
          allowed.includes("approve") ? (
            <Button
              icon={<BadgeCheck />}
              disabled={decision.busy}
              loading={decision.busyKey === "approve"}
              onClick={() => {
                setVerified("");
                setDialog("approve");
              }}
            >
              Update bank details
            </Button>
          ) : null
        }
      >
        {allowed.includes("reject") ? (
          <Button variant="secondary" icon={<X />} disabled={decision.busy} loading={decision.busyKey === "reject"} onClick={() => setDialog("reject")}>
            Reject payment
          </Button>
        ) : null}
      </DecisionBar>

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title="Confirm the bank change was verified by phone"
        description={
          reviewFirst ? (
            <>
              The vendor file for {vendorName} is updated to the account ending{" "}
              <span className="font-mono font-medium text-ink">{onInvoice ?? "shown on the invoice"}</span>. Instructions were found in
              the document, so the entry then comes to you for review before the client authorizes the payment.
            </>
          ) : (
            <>
              The vendor file for {vendorName} is updated to the account ending{" "}
              <span className="font-mono font-medium text-ink">{onInvoice ?? "shown on the invoice"}</span> and the workflow resumes toward
              client authorization.
            </>
          )
        }
        confirmLabel="Update bank details"
        noteLabel="Who did you speak with, and when?"
        notePlaceholder="e.g. Spoke with Dana in accounts receivable at 2:15 PM on the number on file."
        noteRequired
        onConfirm={(note) => {
          if (!FOUR_DIGITS.test(verified)) throw new Error("Enter the last 4 digits of the account the vendor confirmed.");
          const input: VerifiedDecision = { decision: "approve", note, verified_last4: verified };
          return decision.submit("approve", input, undefined, { reviewFirst });
        }}
      >
        <Field
          label="Last 4 digits of the account the vendor confirmed"
          required
          hint="Exactly 4 digits, as the vendor gave them on the phone. They are checked against the account on the invoice."
        >
          <Input
            value={verified}
            onChange={(event) => setVerified(event.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            pattern="[0-9]{4}"
            spellCheck={false}
            data-autofocus=""
            className="w-28 font-mono tabular-nums tracking-[0.08em]"
          />
        </Field>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title="Reject this payment?"
        description="Use this when the change could not be verified. No payment is prepared to the account on the invoice, and the vendor file keeps the verified account."
        confirmLabel="Reject payment"
        noteLabel="What happened when you tried to verify?"
        notePlaceholder="e.g. Vendor's AR team confirmed they did not change banks."
        noteRequired
        onConfirm={(note) => decision.submit("reject", { decision: "reject", note })}
      />
    </>
  );
}
