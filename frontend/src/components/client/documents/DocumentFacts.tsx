"use client";

import { Fragment, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { LoadingBlock } from "@/components/ui";
import { StatusChip, StatusText, statusInfo } from "@/components/domain";
import { cn, dateAbsolute, dateLong, money, pct } from "@/lib/format";
import type { Doc, Extraction } from "@/lib/types";
import { flagLabel, flagTextClass, isInFlight, kindLabel, shownFlags, type DocView } from "./helpers";

/**
 * A document's status as the client reads it. A duplicate names the file it repeats ("Duplicate of
 * mitten-green-coffee.pdf"), never the firm's bill id; `short` keeps it to "Duplicate" (with the file as the tooltip)
 * where there is no room for a file name.
 */
export function DocStatusChip({
  view,
  short = false,
  wrap = false,
  className,
}: {
  view: Pick<DocView, "status" | "original">;
  short?: boolean;
  wrap?: boolean;
  className?: string;
}) {
  if (view.status === "duplicate" && view.original) {
    const info = statusInfo("doc", "duplicate", "client");
    const full = `Duplicate of ${view.original.filename}`;
    return (
      <StatusText tone={info.tone} wrap={wrap && !short} title={full} className={className}>
        {short ? info.label : full}
      </StatusText>
    );
  }
  return <StatusChip kind="doc" status={view.status} viewer="client" wrap={wrap} className={className} />;
}

/** Readings at or above this are simply right: no confidence is shown for them. */
const HIGH_CONFIDENCE = 0.9;

function confidenceWords(value: number): string {
  const v = Math.max(0, Math.min(1, value));
  return `${v >= 0.7 ? "Medium" : "Low"} confidence (${pct(v, 0)})`;
}

function isBlank(value: ReactNode): boolean {
  return value === null || value === undefined || value === false || value === "";
}

export interface Fact {
  key: string;
  label: string;
  /** null / "" prints a dim dash */
  value: ReactNode;
  /** the exact words on the page the value was read from: adds a "Source" toggle */
  source?: string | null;
  /** 0..1; shown only when below high */
  confidence?: number | null;
  strong?: boolean;
}

/** A compact two-column list: label left, value right, a hairline between rows. */
export function FactList({ facts, className }: { facts: Fact[]; className?: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const uid = useId();
  return (
    <dl className={cn("divide-y divide-line border-y border-line", className)}>
      {facts.map((fact) => {
        const labelId = `${uid}-${fact.key}`;
        const panelId = `${uid}-${fact.key}-source`;
        const isOpen = Boolean(open[fact.key]);
        const low = typeof fact.confidence === "number" && fact.confidence < HIGH_CONFIDENCE ? confidenceWords(fact.confidence) : null;
        return (
          <div key={fact.key} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-baseline gap-x-3 py-1.5">
            <dt id={labelId} className="text-[0.8125rem] leading-5 text-ink-3">
              {fact.label}
            </dt>
            <dd className={cn("min-w-0 break-words text-[0.8125rem] leading-5 text-ink", fact.strong && "font-semibold")}>
              {isBlank(fact.value) ? <span className="text-ink-3">—</span> : fact.value}
              {low ? <span className="mt-0.5 block text-xs leading-4 text-warn-fg">{low}</span> : null}
            </dd>
            <dd className="flex justify-end">
              {fact.source ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? panelId : undefined}
                  aria-describedby={labelId}
                  onClick={() => setOpen((prev) => ({ ...prev, [fact.key]: !prev[fact.key] }))}
                  className="-my-1 -mr-1.5 inline-flex min-h-7 items-center gap-0.5 rounded-[5px] px-1.5 text-xs font-medium leading-4 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                >
                  Source
                  <ChevronDown className={cn("size-3 transition-transform duration-150", isOpen && "rotate-180")} aria-hidden="true" />
                </button>
              ) : null}
            </dd>
            {fact.source && isOpen ? (
              <dd id={panelId} className="col-span-3 pb-0.5 pt-1.5">
                <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-[var(--r-ctl)] border border-line bg-well px-3 py-2 font-mono text-xs leading-relaxed text-ink-2">
                  {fact.source}
                </pre>
              </dd>
            ) : null}
          </div>
        );
      })}
    </dl>
  );
}

function lookup<T>(map: Record<string, T> | null | undefined, keys: string[]): T | null {
  if (!map) return null;
  for (const key of keys) {
    const value = map[key];
    if (value !== undefined && value !== null) return value;
  }
  return null;
}

/** What Document Intelligence read, field by field, with the field names it may have used for each. */
function extractionFacts(x: Extraction): Fact[] {
  const suffix = x.currency && x.currency.toUpperCase() !== "USD" ? ` ${x.currency.toUpperCase()}` : "";
  const cash = (n: number | null | undefined) => (n === null || n === undefined ? null : `${money(n)}${suffix}`);
  const specs: { key: string; label: string; value: string | null; aliases: string[]; mono?: boolean; strong?: boolean }[] = [
    { key: "vendor_name", label: "Vendor", value: x.vendor_name || null, aliases: ["vendor_name", "vendor"] },
    { key: "invoice_number", label: "Invoice number", value: x.invoice_number || null, aliases: ["invoice_number", "number"], mono: true },
    { key: "invoice_date", label: "Invoice date", value: x.invoice_date ? dateLong(x.invoice_date) : null, aliases: ["invoice_date", "date"] },
    { key: "due_date", label: "Due date", value: x.due_date ? dateLong(x.due_date) : null, aliases: ["due_date", "due"] },
    { key: "payment_terms", label: "Terms", value: x.payment_terms || null, aliases: ["payment_terms", "terms"] },
    { key: "subtotal", label: "Subtotal", value: cash(x.subtotal), aliases: ["subtotal"], mono: true },
    { key: "tax", label: "Tax", value: cash(x.tax), aliases: ["tax"], mono: true },
    { key: "total", label: "Total", value: cash(x.total), aliases: ["total", "total_due", "amount"], mono: true, strong: true },
    {
      key: "remit_to_bank_last4",
      label: "Remit-to bank",
      value: x.remit_to_bank_last4 ? `Account ending ••${x.remit_to_bank_last4}` : null,
      aliases: ["remit_to_bank_last4", "remit_to", "remit_to_bank", "bank_last4", "bank"],
    },
  ];
  return specs.map((spec) => {
    let value: ReactNode =
      spec.value === null ? (
        <span className="text-ink-3">Not on the document</span>
      ) : spec.mono ? (
        <span className="font-mono tabular-nums tracking-[-0.02em]">{spec.value}</span>
      ) : (
        spec.value
      );
    if (spec.key === "vendor_name" && !x.vendor_known) {
      value = (
        <>
          {value}
          <StatusText tone="amber" className="ml-2">
            New vendor
          </StatusText>
        </>
      );
    }
    return {
      key: spec.key,
      label: spec.label,
      value,
      strong: spec.strong,
      source: lookup(x.source_snippets, spec.aliases),
      confidence: spec.value === null ? null : lookup(x.field_confidence, spec.aliases),
    };
  });
}

/** A quiet line for something worth knowing: a marker and a sentence, not a banner. */
function Note({ tone, role, children }: { tone: "warn" | "danger"; role?: "alert" | "note"; children: ReactNode }) {
  return (
    <p role={role} className="flex items-start gap-2 text-[0.8125rem] leading-5 text-ink-2">
      <span aria-hidden="true" className={cn("mt-[0.4375rem] size-1.5 shrink-0 rounded-[2px]", tone === "danger" ? "bg-danger" : "bg-warn")} />
      <span>{children}</span>
    </p>
  );
}

/** Flags as words, comma separated; only a flag that stops or holds the work takes a colour. */
export function FlagWords({ flags }: { flags: string[] }) {
  return (
    <span>
      {flags.map((flag, index) => (
        <Fragment key={flag}>
          {index > 0 ? <span className="text-ink-4">, </span> : null}
          <span className={flagTextClass(flag)}>{flagLabel(flag)}</span>
        </Fragment>
      ))}
    </span>
  );
}

/** A small titled block inside the drawer: label, optional aside, then the content. */
export function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-3">
        <h3 className="ui-label">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** "the Mitten Coffee Importers invoice MC-5582": the original of a duplicate, in the words on the invoice. */
function invoiceWords(x: Extraction | null | undefined): string | null {
  if (!x) return null;
  const vendor = x.vendor_name?.trim();
  const number = x.invoice_number?.trim();
  if (vendor && number && number !== "UNKNOWN") return `the ${vendor} invoice ${number}`;
  return vendor ? `the ${vendor} invoice` : null;
}

/**
 * The document in facts: its own status and kind, any flags, then what was read off the page as a compact list
 * (confidence only where it is below high, the source words one click away), then the line items. A file that is not
 * a bill shows no invoice fields: anything read for it is a placeholder.
 */
export function DocumentFacts({
  doc,
  view,
  showStatus,
}: {
  doc: Doc;
  /** how the document reads to the client: its status, whether it is a bill, the original of a duplicate */
  view: DocView;
  /** false when the status line above already says it */
  showStatus: boolean;
}) {
  const x = view.notABill ? null : doc.extracted;
  const flags = shownFlags(doc, view);
  const facts: Fact[] = [];
  if (showStatus) facts.push({ key: "status", label: "Status", value: <DocStatusChip view={view} wrap /> });
  facts.push({ key: "kind", label: "Kind", value: kindLabel(doc) });
  if (flags.length > 0) facts.push({ key: "flags", label: "Flags", value: <FlagWords flags={flags} /> });
  if (x) facts.push(...extractionFacts(x));

  const overall = x && typeof x.confidence === "number" && x.confidence < HIGH_CONFIDENCE ? confidenceWords(x.confidence) : null;
  const lines = x?.line_items ?? [];
  // a document stopped as a duplicate says so in the status line above; the note is for one still being looked at
  const duplicate = Boolean(x?.duplicate_of) && view.status !== "duplicate";
  // a new vendor matters only for a bill that will be booked: not for a duplicate of one
  const newVendor = Boolean(x) && !x?.vendor_known && !duplicate && view.status !== "duplicate";
  const original = view.original;

  return (
    <>
      <Block title="Details" aside={overall ? <span className="text-xs leading-4 text-warn-fg">{overall}</span> : null}>
        {x && (x.injection_detected || duplicate || newVendor) ? (
          <div className="mb-3 space-y-2">
            {x.injection_detected ? (
              <Note tone="danger">
                <span className="font-medium text-ink">Instructions aimed at the AI were found.</span> They were treated as part of the
                document and ignored.
              </Note>
            ) : null}
            {duplicate ? (
              <Note tone="warn" role="alert">
                <span className="font-medium text-ink">Duplicate.</span>{" "}
                {original ? (
                  <>
                    This is the same invoice as <span className="break-all font-medium text-ink-2">{original.filename}</span>
                    {original.uploaded_at ? `, sent ${dateAbsolute(original.uploaded_at)}` : ""}.
                  </>
                ) : (
                  <>This is {invoiceWords(x) ?? "an invoice"} again, which we already have.</>
                )}{" "}
                It will not be booked or paid twice.
              </Note>
            ) : null}
            {newVendor ? (
              <Note tone="warn" role="note">
                <span className="font-medium text-ink">New vendor - not in the vendor file.</span> There is no payment history or verified bank
                account for this vendor yet, so an accountant reviews it before anything is booked.
              </Note>
            ) : null}
          </div>
        ) : null}

        <FactList facts={facts} />

        {x ? null : view.notABill ? (
          <p className="border-b border-line py-3 text-[0.8125rem] leading-5 text-ink-3">
            No bill details were read from this file.
          </p>
        ) : isInFlight(doc) ? (
          <div className="border-b border-line py-3">
            <LoadingBlock rows={4} />
            <p className="mt-2 text-xs leading-5 text-ink-3">Reading the document - the fields appear here in a moment.</p>
          </div>
        ) : (
          <p className="border-b border-line py-3 text-[0.8125rem] leading-5 text-ink-3">No fields were read from this document.</p>
        )}
      </Block>

      {x ? (
        <Block title="Line items">
          {lines.length === 0 ? (
            <p className="border-y border-line py-2.5 text-[0.8125rem] leading-5 text-ink-3">No line items were read from this document.</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {lines.map((line, index) => (
                <li key={`${line.description}-${index}`} className="flex items-start justify-between gap-4 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-[0.8125rem] leading-5 text-ink">{line.description}</p>
                    {line.quantity !== null && line.quantity !== undefined ? (
                      <p className="font-mono text-xs leading-4 tabular-nums tracking-[-0.02em] text-ink-3">
                        {line.quantity.toLocaleString("en-US")}
                        {line.unit_price !== null && line.unit_price !== undefined ? ` × ${money(line.unit_price)}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <span className="ui-num shrink-0 leading-5 text-ink">{money(line.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Block>
      ) : null}
    </>
  );
}
