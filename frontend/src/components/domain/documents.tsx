"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown, ExternalLink, FileText } from "lucide-react";
import { Callout } from "@/components/ui";
import { fileUrl } from "@/lib/api";
import { cn, dateLong, fileSize, money, pct, readableText } from "@/lib/format";
import { ThemeScope } from "@/lib/theme";
import type { Doc, Extraction, Portal } from "@/lib/types";
import { Marker } from "./chips";

// ───────────────────────────── DocumentPreview ─────────────────────────────
function previewKind(doc: Doc): "pdf" | "image" | "other" {
  const mime = (doc.mime || "").toLowerCase();
  const name = (doc.filename || "").toLowerCase();
  if (mime.includes("pdf") || name.endsWith(".pdf")) return "pdf";
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(name)) return "image";
  return "other";
}

/**
 * The source document itself (PDF in an iframe, images inline) in a frame with a slim title bar and an
 * "Open in new tab" link. The document is paper, so the page is white in both themes. `scanning` lays a slow
 * scan line and a "Reading…" label over it while a bot is extracting.
 *
 * A PDF page is drawn at the proportions of a letter page (8.5 by 11), at most as tall as the frame: the browser's
 * PDF viewer then has no room to show its own dark grey backdrop under the page, and a frame taller than the page
 * shows the quiet `well` instead. A file that cannot be served shows the fallback with a link to the original.
 */
export function DocumentPreview({
  portal,
  doc,
  scanning = false,
  className,
}: {
  portal: Portal;
  doc: Doc;
  /** optional: a bot is reading this document right now */
  scanning?: boolean;
  className?: string;
}) {
  const url = fileUrl(portal, doc.id);
  const kind = previewKind(doc);
  // per file: a frame that is handed another document starts over
  const [view, setView] = useState({ url, loaded: false, failed: false });
  if (view.url !== url) setView({ url, loaded: false, failed: false });
  const loaded = view.url === url && view.loaded;
  const failed = view.url === url && view.failed;
  const markLoaded = () => setView((current) => (current.url === url ? { ...current, loaded: true } : current));
  const markFailed = () => setView((current) => (current.url === url ? { ...current, failed: true } : current));

  // An iframe reports no error, so ask the server for the first byte: a PDF that is gone or not ours to read shows
  // the fallback card instead of an empty frame.
  useEffect(() => {
    if (kind !== "pdf") return undefined;
    const controller = new AbortController();
    fetch(url, { headers: { Range: "bytes=0-0" }, signal: controller.signal })
      .then((response) => {
        if (!response.ok) setView((current) => (current.url === url ? { ...current, failed: true } : current));
        void response.body?.cancel().catch(() => undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted) setView((current) => (current.url === url ? { ...current, failed: true } : current));
      });
    return () => controller.abort();
  }, [url, kind]);

  const page = kind === "pdf" && !failed;

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-[var(--r-card)] border border-line bg-surface", className)}>
      <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-line pl-3 pr-1">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate text-[0.8125rem] font-medium leading-5 text-ink" title={doc.filename}>
            {doc.filename}
          </span>
          <span className="hidden shrink-0 font-mono text-xs tabular-nums tracking-[-0.01em] text-ink-3 sm:inline">{fileSize(doc.size)}</span>
        </div>
        {/* 28px tall, a comfortable target on a phone, inside the 36px bar */}
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-[5px] px-2 py-1.5 text-xs font-medium leading-4 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          Open in new tab
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>

      <div className={cn("relative flex min-h-0 flex-1 flex-col", page && "bg-well")}>
        {/* the page: paper, whatever theme the frame sits in */}
        <ThemeScope
          theme="paper"
          className={cn("relative w-full overflow-hidden bg-white", page ? "aspect-[8.5/11] max-h-full shrink-0" : "min-h-[12rem] flex-1")}
        >
          {kind !== "other" && !loaded && !failed ? (
            <div className="absolute inset-0 flex flex-col gap-3 p-8" aria-hidden="true">
              <span className="ui-skeleton h-4 w-1/3" />
              <span className="ui-skeleton h-3 w-2/3" />
              <span className="ui-skeleton h-3 w-1/2" />
              <span className="ui-skeleton mt-4 h-32 w-full" />
            </div>
          ) : null}

          {page ? (
            // Larger than the page box by the PDF viewer's own margin (10px each side, 3px on top, its shadow below):
            // at "fit width" the page then fills the box exactly and the viewer's dark backdrop falls outside the box,
            // which clips it
            <iframe
              key={url}
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
              title={`Preview of ${doc.filename}`}
              onLoad={markLoaded}
              className="absolute -left-2.5 -top-[3px] h-[calc(100%+1.5rem)] w-[calc(100%+1.25rem)] max-w-none border-0"
            />
          ) : kind === "image" && !failed ? (
            // eslint-disable-next-line @next/next/no-img-element -- vault files are served by the API with a token
            <img
              key={url}
              src={url}
              alt={`Preview of ${doc.filename}`}
              onLoad={markLoaded}
              onError={markFailed}
              className="absolute inset-0 h-full w-full object-contain p-2"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-6 text-center">
              <FileText className="mb-1 h-5 w-5 text-ink-4" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-sm font-medium leading-5 text-ink">
                {failed ? "This file could not be displayed here" : "No inline preview for this file type"}
              </p>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-7 items-center gap-1 rounded-[4px] px-1 text-[0.8125rem] font-medium leading-5 text-ink-2 underline decoration-line-2 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink-3"
              >
                Open the original
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          )}

          {scanning ? (
            <div className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden" aria-hidden="true">
              <div
                className="absolute inset-y-0 left-0 w-1/4 animate-scan border-r border-accent bg-linear-to-r from-transparent to-accent-soft"
                style={{ animationDuration: "3.6s" }}
              />
            </div>
          ) : null}
        </ThemeScope>

        {scanning ? (
          <p
            role="status"
            className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-[var(--r-ctl)] border border-line-2 bg-raised py-1 pl-2 pr-2.5 text-xs font-medium leading-4 text-ink shadow-pop"
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse-dot rounded-[2px] bg-accent" />
            Reading…
          </p>
        ) : null}
      </div>
    </div>
  );
}

// ───────────────────────────── ExtractionFields ─────────────────────────────
/** ok when the reading is solid; anything less is the accountant's to check, so it reads warn. */
function confidenceTone(c: number): { fill: string; text: string; label: string } {
  if (c >= 0.9) return { fill: "bg-ok", text: "text-ink-3", label: "High confidence" };
  if (c >= 0.7) return { fill: "bg-warn", text: "text-warn-fg", label: "Medium confidence" };
  return { fill: "bg-warn", text: "text-warn-fg", label: "Low confidence" };
}

const CELLS = [0, 1, 2, 3, 4];

/** Five small cells plus the percentage. */
function ConfidenceCells({ value, wide = false }: { value: number | null; wide?: boolean }) {
  if (value === null || Number.isNaN(value)) {
    return <span className="text-xs text-ink-3">—</span>;
  }
  const v = Math.max(0, Math.min(1, value));
  const tone = confidenceTone(v);
  const filled = v <= 0 ? 0 : Math.max(1, Math.round(v * CELLS.length));
  return (
    <span className="inline-flex items-center gap-1.5" title={`${tone.label}: ${pct(v, 0)}`}>
      <span className="flex gap-0.5" aria-hidden="true">
        {CELLS.map((i) => (
          <span key={i} className={cn("h-2.5 rounded-[1.5px]", wide ? "w-2" : "w-1.5", i < filled ? tone.fill : "bg-line-2")} />
        ))}
      </span>
      <span className={cn("w-8 text-right font-mono text-[0.6875rem] font-medium leading-4 tabular-nums tracking-[-0.02em]", tone.text)}>{pct(v, 0)}</span>
      <span className="sr-only">{tone.label}</span>
    </span>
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

interface FieldRow {
  key: string;
  label: string;
  value: ReactNode;
  /** keys tried in field_confidence / source_snippets, in order */
  aliases: string[];
  strong?: boolean;
  empty: boolean;
}

function buildRows(x: Extraction): FieldRow[] {
  const suffix = x.currency && x.currency.toUpperCase() !== "USD" ? ` ${x.currency.toUpperCase()}` : "";
  const cash = (n: number | null) => (n === null || n === undefined ? null : `${money(n)}${suffix}`);
  const rows: { key: string; label: string; value: string | null; aliases: string[]; strong?: boolean; mono?: boolean }[] = [
    { key: "vendor_name", label: "Vendor", value: x.vendor_name || null, aliases: ["vendor_name", "vendor"] },
    { key: "invoice_number", label: "Invoice number", value: x.invoice_number || null, aliases: ["invoice_number", "number"], mono: true },
    { key: "invoice_date", label: "Invoice date", value: x.invoice_date ? dateLong(x.invoice_date) : null, aliases: ["invoice_date", "date"] },
    { key: "due_date", label: "Due date", value: x.due_date ? dateLong(x.due_date) : null, aliases: ["due_date", "due"] },
    { key: "payment_terms", label: "Terms", value: x.payment_terms, aliases: ["payment_terms", "terms"] },
    { key: "subtotal", label: "Subtotal", value: cash(x.subtotal), aliases: ["subtotal"], mono: true },
    { key: "tax", label: "Tax", value: cash(x.tax), aliases: ["tax"], mono: true },
    { key: "total", label: "Total", value: cash(x.total), aliases: ["total", "total_due", "amount"], strong: true, mono: true },
    {
      key: "remit_to_bank_last4",
      label: "Remit-to bank",
      value: x.remit_to_bank_last4 ? `Account ending ••${x.remit_to_bank_last4}` : null,
      aliases: ["remit_to_bank_last4", "remit_to", "remit_to_bank", "bank_last4", "bank"],
    },
  ];
  return rows.map((r) => ({
    key: r.key,
    label: r.label,
    aliases: r.aliases,
    strong: r.strong,
    empty: r.value === null,
    value:
      r.value === null ? (
        <span className="font-normal text-ink-3">Not on the document</span>
      ) : r.mono ? (
        <span className="font-mono text-[0.8125rem] tabular-nums tracking-[-0.02em]">{r.value}</span>
      ) : (
        r.value
      ),
  }));
}

const edge = "px-3 first:pl-0 last:pr-0";
const headCell = cn(edge, "whitespace-nowrap border-b border-line py-2 text-left text-xs font-medium leading-4 text-ink-3");
const bodyCell = cn(edge, "border-b border-line py-2 align-top");
const totalCell = cn(edge, "border-t border-line-2 py-2.5 font-medium text-ink");
/** A quiet line for something the accountant should know: a warn marker and a sentence, not a banner. */
const note = "flex items-start gap-2 text-[0.8125rem] leading-5 text-ink-3";
const noteMark = "mt-[0.4375rem] h-1.5 w-1.5 shrink-0 rounded-[2px] bg-warn";

/** What Document Intelligence read off the page: every field with its confidence and the exact source text. */
export function ExtractionFields({ extraction, className }: { extraction: Extraction; className?: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const uid = useId();
  const rows = buildRows(extraction);
  const overall = confidenceTone(Math.max(0, Math.min(1, extraction.confidence ?? 0)));
  const lines = extraction.line_items ?? [];
  // the instruction itself, as Document Intelligence quoted it from the page
  const injected = extraction.source_snippets?.injection?.trim() || null;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {extraction.injection_detected ? (
        <Callout tone="danger" title="Instructions aimed at the AI were found">
          {injected ? (
            <>
              The page says <q className="break-words font-medium text-ink">{injected}</q>
              {/[.!?]$/.test(injected) ? "" : "."} It was treated as data and ignored.
            </>
          ) : (
            "It was treated as data and ignored."
          )}
        </Callout>
      ) : null}
      {extraction.duplicate_of ? (
        <p role="alert" className={note}>
          <span aria-hidden="true" className={noteMark} />
          <span>
            <span className="font-medium text-ink">Possible duplicate.</span> This looks like the same invoice as{" "}
            <span className="font-mono text-ink-2">{extraction.duplicate_of}</span>. It will not be booked or paid twice.
          </span>
        </p>
      ) : null}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-2">
          <p className="ui-label">Extracted fields</p>
          <span className="inline-flex items-center gap-2 text-xs leading-4 text-ink-3">
            Overall confidence
            <ConfidenceCells value={extraction.confidence ?? null} wide />
            <span className={cn("hidden font-medium sm:inline", overall.text === "text-ink-3" ? "text-ink-2" : overall.text)}>
              {overall.label.replace(" confidence", "")}
            </span>
          </span>
        </div>

        {extraction.summary ? <p className="pb-3 text-[0.8125rem] leading-5 text-ink-2">{readableText(extraction.summary)}</p> : null}

        <dl className="@container divide-y divide-line border-y border-line">
          {rows.map((row) => {
            const conf = lookup(extraction.field_confidence, row.aliases);
            const snippet = lookup(extraction.source_snippets, row.aliases);
            const isOpen = !!open[row.key];
            const panelId = `${uid}-src-${row.key}`;
            return (
              <div key={row.key} className="py-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <dt className="w-full text-xs leading-4 text-ink-3 @md:w-28 @md:shrink-0">{row.label}</dt>
                  <dd className={cn("min-w-[8rem] flex-1 break-words text-[0.84375rem] leading-5 text-ink", row.strong ? "font-semibold tabular-nums" : null)}>
                    {row.value}
                    {/* the status grammar (marker plus words), not a boxed badge: the accountant checks a new vendor */}
                    {row.key === "vendor_name" && !extraction.vendor_known ? (
                      <span className="ml-2 inline-flex items-center gap-1.5 whitespace-nowrap align-baseline text-xs font-medium leading-5 text-warn-fg">
                        <Marker tone="amber" />
                        New vendor
                      </span>
                    ) : null}
                  </dd>
                  <dd className="flex w-[5.75rem] shrink-0 justify-end">
                    {row.empty || typeof conf !== "number" ? null : <ConfidenceCells value={conf} />}
                  </dd>
                  <dd className="ml-auto w-[4.5rem] shrink-0 text-right">
                    {snippet ? (
                      // 28px tall (a comfortable target on a phone); the equal negative margin keeps the row height
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpen((prev) => ({ ...prev, [row.key]: !prev[row.key] }))}
                        className="-my-1 -mr-1 inline-flex min-h-7 items-center gap-0.5 rounded-[5px] px-1.5 py-1.5 text-xs font-medium leading-4 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                      >
                        Source
                        <ChevronDown className={cn("h-3 w-3 transition-transform duration-150", isOpen && "rotate-180")} aria-hidden="true" />
                      </button>
                    ) : null}
                  </dd>
                </div>
                {snippet && isOpen ? (
                  <pre
                    id={panelId}
                    className="mb-0.5 mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-[var(--r-ctl)] border border-line bg-well px-3 py-2 font-mono text-xs leading-relaxed text-ink-2"
                  >
                    {snippet}
                  </pre>
                ) : null}
              </div>
            );
          })}
        </dl>
      </div>

      {!extraction.vendor_known ? (
        <p role="note" className={note}>
          <span aria-hidden="true" className={noteMark} />
          <span>
            <span className="font-medium text-ink">New vendor - not in the vendor file.</span> There is no payment history or verified bank account for
            this vendor yet, so an accountant reviews it before anything is booked.
          </span>
        </p>
      ) : null}

      {/* its own size container: the four columns need about 28rem, so from 32rem they are a table; narrower (a phone,
          a narrow evidence column) each line is a two-line row with the amount beside it, so no amount sits past the edge */}
      <div className="@container">
        <p className="ui-label pb-1">Line items</p>
        {lines.length === 0 ? (
          <p className="border-t border-line py-3 text-[0.8125rem] leading-5 text-ink-3">No line items were read from this document.</p>
        ) : (
          <>
            <div className="@lg:hidden">
              <ul className="border-t border-line">
                {lines.map((line, i) => (
                  <li key={`${line.description}-${i}`} className="flex items-start justify-between gap-4 border-b border-line py-2 last:border-b-0">
                    <div className="min-w-0">
                      <p className="break-words text-[0.84375rem] leading-5 text-ink">{readableText(line.description)}</p>
                      {/* "1 × $7,950.00", as the client's document view writes a line */}
                      {line.quantity !== null && line.quantity !== undefined ? (
                        <p className="mt-0.5 font-mono text-xs leading-4 tabular-nums tracking-[-0.02em] text-ink-3">
                          {line.quantity.toLocaleString("en-US")}
                          {line.unit_price !== null && line.unit_price !== undefined ? ` × ${money(line.unit_price)}` : ""}
                        </p>
                      ) : null}
                    </div>
                    <p className="ui-num shrink-0 leading-5 text-ink">
                      <span className="sr-only">Amount </span>
                      {money(line.amount)}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5 text-[0.84375rem] font-medium leading-5 text-ink">
                Total
                <span className="ui-num">{money(extraction.total)}</span>
              </p>
            </div>
            <div className="ui-table-wrap relative hidden @lg:block">
              <table className="w-full border-separate border-spacing-0 text-left text-[0.84375rem] leading-5 text-ink-2">
                <thead>
                  <tr>
                    <th scope="col" className={headCell}>
                      Description
                    </th>
                    <th scope="col" className={cn(headCell, "text-right")}>
                      Qty
                    </th>
                    <th scope="col" className={cn(headCell, "text-right")}>
                      Unit price
                    </th>
                    <th scope="col" className={cn(headCell, "text-right")}>
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>td]:border-b-0">
                  {lines.map((line, i) => (
                    <tr key={`${line.description}-${i}`}>
                      <td className={cn(bodyCell, "min-w-[12rem] text-ink")}>{readableText(line.description)}</td>
                      <td className={cn(bodyCell, "ui-num")}>
                        {line.quantity === null || line.quantity === undefined ? "—" : line.quantity.toLocaleString("en-US")}
                      </td>
                      <td className={cn(bodyCell, "ui-num")}>{money(line.unit_price)}</td>
                      <td className={cn(bodyCell, "ui-num text-ink")}>{money(line.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className={totalCell} colSpan={3}>
                      Total
                    </td>
                    <td className={cn(totalCell, "ui-num")}>{money(extraction.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
