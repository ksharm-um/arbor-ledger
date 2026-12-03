"use client";

import { DocumentPreview, ExtractionFields, Money, StatusChip, StatusText } from "@/components/domain";
import { KeyValue } from "@/components/ui";
import { dateLong, dateTime, fileSize, timeAgo } from "@/lib/format";
import type { Account, Bill, Doc, Vendor } from "@/lib/types";
import { paymentMethod } from "./helpers";
import { BankEnding, CollapsibleSection, DocumentFlags, fieldsBesideFlags, SECTION_IDS, SectionLabel } from "./parts";

function BillSummary({ bill }: { bill: Bill }) {
  const paid = bill.status === "paid";
  return (
    <div className="min-w-0">
      <SectionLabel aside={<StatusChip kind="bill" status={bill.status} viewer="employee" />}>Bill</SectionLabel>
      <KeyValue
        columns={2}
        className="border-t border-line pt-3.5"
        items={[
          { label: "Vendor", value: bill.vendor_name },
          { label: "Invoice number", value: bill.invoice_number ? <span className="font-mono text-[0.8125rem]">{bill.invoice_number}</span> : null },
          { label: "Invoice date", value: bill.invoice_date ? dateLong(bill.invoice_date) : null },
          {
            label: "Due date",
            value: bill.due_date ? (
              <span>
                {dateLong(bill.due_date)}
                {!paid && bill.status !== "rejected" ? (
                  <span className={bill.days_until_due < 0 ? "ml-1.5 text-xs font-medium text-ink" : "ml-1.5 text-xs text-ink-3"}>
                    {bill.days_until_due < 0
                      ? `${Math.abs(bill.days_until_due)}d overdue`
                      : bill.days_until_due === 0
                        ? "due today"
                        : `in ${bill.days_until_due}d`}
                  </span>
                ) : null}
              </span>
            ) : null,
          },
          { label: "Amount", value: <Money value={bill.amount} className="font-medium" /> },
          {
            label: "Category",
            value: bill.category_code ? (
              <span>
                <span className="font-mono text-[0.8125rem] text-ink-3">{bill.category_code}</span> {bill.category_name}
              </span>
            ) : null,
          },
          ...(bill.description ? [{ label: "Description", value: bill.description }] : []),
          ...(paid || bill.payment_ref || bill.paid_at
            ? [
                { label: "Payment reference", value: bill.payment_ref ? <span className="font-mono text-[0.8125rem]">{bill.payment_ref}</span> : null },
                {
                  label: "Paid",
                  value: bill.paid_at ? (
                    <span>
                      {dateTime(bill.paid_at)}
                      {bill.payment_method ? <span className="ml-1.5 text-xs text-ink-3">{paymentMethod(bill.payment_method)} (simulated)</span> : null}
                    </span>
                  ) : null,
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

/**
 * The vendor as the firm has it on file. The default account reads as the chart of accounts names it ("6500 Repairs &
 * Maintenance"); what the vendor usually supplies is its own line, so one code never appears under two names.
 */
function VendorSummary({ vendor, accounts }: { vendor: Vendor; accounts?: Account[] }) {
  const accountName = vendor.default_account ? (accounts?.find((a) => a.code === vendor.default_account)?.name ?? null) : null;
  return (
    <div className="min-w-0">
      <SectionLabel
        aside={vendor.bank_verified ? <StatusText tone="emerald">Bank verified</StatusText> : <StatusText tone="amber">Bank not verified</StatusText>}
      >
        Vendor file
      </SectionLabel>
      <KeyValue
        columns={2}
        className="border-t border-line pt-3.5"
        items={[
          { label: "Vendor", value: vendor.name },
          { label: "Bank account on file", value: <BankEnding last4={vendor.bank_last4} /> },
          { label: "W-9", value: vendor.w9_on_file ? "On file" : <span className="text-warn-fg">Missing</span> },
          { label: "Payment terms", value: vendor.payment_terms },
          { label: "Phone on file", value: vendor.phone ? <span className="tabular-nums">{vendor.phone}</span> : null },
          {
            label: "Default account",
            value: vendor.default_account ? (
              <span>
                <span className="font-mono text-[0.8125rem]">{vendor.default_account}</span>
                {accountName ? <span className="ml-1.5 text-ink-2">{accountName}</span> : null}
              </span>
            ) : null,
          },
          ...(vendor.category_hint ? [{ label: "Usually supplies", value: vendor.category_hint }] : []),
          ...(vendor.notes ? [{ label: "Notes", value: vendor.notes }] : []),
        ]}
      />
    </div>
  );
}

/**
 * The source document next to what the Document Intelligence bot extracted, plus the bill and vendor it maps to.
 * It folds while a pending review already shows the same document and fields in its decision package.
 */
export function EvidenceCard({
  doc,
  bill,
  vendor,
  accounts,
  collapsed = false,
  flagsShown = false,
}: {
  doc: Doc | null;
  bill: Bill | null;
  vendor: Vendor | null;
  /** the chart of accounts, so an account code reads with its name */
  accounts?: Account[];
  collapsed?: boolean;
  /** a pending decision package already spells out this document's flags */
  flagsShown?: boolean;
}) {
  if (!doc && !bill && !vendor) return null;
  const reading = !!doc && (doc.status === "extracting" || doc.status === "received");
  return (
    <CollapsibleSection
      id={SECTION_IDS.evidence}
      title="Evidence"
      subtitle={
        collapsed ? (
          "The source document and its extracted fields are in the decision package above."
        ) : doc ? (
          <>
            <span className="text-ink-2">{doc.filename}</span> · {fileSize(doc.size)} · uploaded by {doc.uploaded_by}{" "}
            <span title={dateTime(doc.uploaded_at)}>{timeAgo(doc.uploaded_at)}</span>
          </>
        ) : (
          "The bill and vendor this workflow is about."
        )
      }
      badge={
        doc ? (
          <span className="flex items-center gap-3">
            <span className="font-mono text-xs text-ink-3">{doc.id}</span>
            <StatusChip kind="doc" status={doc.status} />
          </span>
        ) : null
      }
      defaultOpen={!collapsed}
    >
      <div className="@container space-y-10">
        {flagsShown ? null : <DocumentFlags doc={doc} />}
        {doc ? (
          <div className="grid gap-x-10 gap-y-8 @5xl:grid-cols-2">
            <DocumentPreview portal="employee" doc={doc} scanning={doc.status === "extracting"} className="h-[34rem]" />
            <div className="min-w-0">
              {doc.extracted ? (
                // the flags (here, or in the decision package above when one is pending) carry the injection warning
                <ExtractionFields extraction={fieldsBesideFlags(doc.extracted)} />
              ) : (
                <div className="border-y border-line py-3">
                  <p className="text-sm font-medium leading-5 text-ink">{reading ? "Reading the document" : "Nothing extracted"}</p>
                  <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">
                    {reading
                      ? "The Document Intelligence Bot is extracting the fields. They appear here with confidence scores and source snippets."
                      : "No structured fields were extracted from this document."}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : null}
        {bill || vendor ? (
          <div className="grid gap-x-10 gap-y-10 @2xl:grid-cols-2">
            {bill ? <BillSummary bill={bill} /> : null}
            {vendor ? <VendorSummary vendor={vendor} accounts={accounts} /> : null}
          </div>
        ) : null}
      </div>
    </CollapsibleSection>
  );
}
