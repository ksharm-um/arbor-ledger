import { File, FileImage, FileSpreadsheet, FileText, type LucideIcon } from "lucide-react";
import type { BadgeTone } from "@/components/ui";
import { readableText } from "@/lib/format";
import type { Doc, Workflow, WorkflowStatus } from "@/lib/types";

// ───────────────────────────── flags ─────────────────────────────
/**
 * Flags are short machine tags set by the bots (for example a changed bank account or an ignored instruction).
 * The label is always the tag itself in plain words; only the color is inferred.
 */
export function flagTone(flag: string): BadgeTone {
  const f = flag.toLowerCase();
  if (/(inject|fraud|block|bank|mismatch|untrusted)/.test(f)) return "rose";
  if (/(duplic|review|vendor|capital|confidence|unusual|threshold|missing)/.test(f)) return "amber";
  if (/(rule|auto|learned|verified)/.test(f)) return "emerald";
  return "slate";
}

/**
 * A flag in plain words: "new_vendor" -> "New vendor". Hyphens stay, so a reference in a flag is never broken up
 * ("TXN-00266" is not "TXN 00266"), and any ISO date reads the interface's way.
 */
export function flagLabel(flag: string): string {
  const raw = flag.trim();
  // an older backend tagged a requested receipt with the raw id of its bank line ("receipt for TXN-00266")
  if (/^receipt for [a-z]+-\d+$/i.test(raw)) return "Requested receipt";
  const words = readableText(raw.replace(/_+/g, " ").replace(/\s+/g, " ").trim());
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : flag;
}

/**
 * The flags worth showing beside a document's status: none that only repeat it ("Possible duplicate" on a document
 * whose status already says which file it duplicates) or that do not apply to it ("New vendor" on a file that is not
 * a bill).
 */
export function shownFlags(doc: Doc, view: Pick<DocView, "status" | "notABill">): string[] {
  return (doc.flags ?? []).filter((flag) => {
    const f = flag.toLowerCase();
    if (view.status === "duplicate" && /duplic/.test(f)) return false;
    if (view.notABill && /vendor/.test(f)) return false;
    return true;
  });
}

/**
 * Flags are written as words. Only a flag that stops or holds the work takes a colour (danger, warn); the words
 * carry the meaning either way.
 */
export function flagTextClass(flag: string): string {
  const tone = flagTone(flag);
  if (tone === "rose") return "text-danger-fg";
  if (tone === "amber") return "text-warn-fg";
  return "text-ink-2";
}

// ───────────────────────────── files ─────────────────────────────
export function fileIcon(doc: Pick<Doc, "mime" | "filename">): LucideIcon {
  const mime = (doc.mime || "").toLowerCase();
  const name = (doc.filename || "").toLowerCase();
  if (mime.includes("pdf") || name.endsWith(".pdf")) return FileText;
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/.test(name)) return FileImage;
  if (mime.includes("csv") || name.endsWith(".csv")) return FileSpreadsheet;
  if (mime.startsWith("text/") || name.endsWith(".txt")) return FileText;
  return File;
}

export const KIND_LABEL: Record<Doc["kind"], string> = {
  invoice: "Invoice",
  receipt: "Receipt",
  statement: "Statement",
  other: "Other",
  unknown: "Not identified",
};

/** The kind in words: "Not identified yet" only while the file is still being read. */
export function kindLabel(doc: Pick<Doc, "kind" | "status">): string {
  if (doc.kind === "unknown" && isBeingRead(doc)) return "Not identified yet";
  return KIND_LABEL[doc.kind] ?? doc.kind;
}

// ───────────────────────────── where a document stands ─────────────────────────────
/**
 * An upload that is not a readable bill (a photo, a bank statement, a CSV): the bots found nothing to book or pay in
 * it, so it goes to the accountant. Any invoice fields an older backend filled in for it are placeholders.
 */
export function isNotABill(doc: Pick<Doc, "kind" | "status" | "extracted" | "workflow_id">): boolean {
  if (!doc.workflow_id || doc.kind === "invoice") return false;
  if (doc.status !== "needs_review" && doc.status !== "processed") return false;
  return !doc.extracted || !doc.extracted.total;
}

/**
 * The status a document shows: the one the backend sets ("Waiting on you" while the payment waits on the client,
 * "Declined", "With your accountant" ...). A document an older backend left at "extracted" takes the state its
 * workflow is in, and an upload that is not a bill is with the accountant, never "Processed".
 */
export function shownStatus(doc: Doc, workflowStatus?: WorkflowStatus | null): string {
  if (isNotABill(doc)) return "needs_review";
  if (doc.status === "extracted" && workflowStatus) {
    if (workflowStatus === "awaiting_client") return "awaiting_authorization";
    if (workflowStatus === "awaiting_employee") return "needs_review";
    if (workflowStatus === "blocked") return "blocked";
    if (workflowStatus === "rejected" || workflowStatus === "cancelled") return "rejected";
  }
  return doc.status;
}

// ───────────────────────────── status groups (table filter) ─────────────────────────────
export type DocGroup = "all" | "working" | "attention" | "processed";

/** The client's move: the payment waits on their authorization. */
const ATTENTION = ["awaiting_authorization"];
/** Nothing left to happen: booked, paid, declined, or stopped as a duplicate. */
const DONE = ["processed", "paid", "rejected", "duplicate"];

/**
 * Where a document is, by whose move it is: waiting on the client ("attention"), finished ("processed"), or with the
 * firm, its bots or its accountant ("working"; also any status this interface does not know yet).
 */
export function docGroup(status: string): Exclude<DocGroup, "all"> {
  if (ATTENTION.includes(status)) return "attention";
  if (DONE.includes(status)) return "processed";
  return "working";
}

/** True while the bots are still reading the file and its fields are not out yet. */
export function isInFlight(doc: Pick<Doc, "status">): boolean {
  return isBeingRead(doc);
}

/**
 * True while Document Intelligence has the file itself: it has landed and is waiting to be read, or it is being
 * read now. Once the fields are extracted the reading is over, even though the workflow carries on.
 */
export function isBeingRead(doc: Pick<Doc, "status">): boolean {
  return doc.status === "received" || doc.status === "extracting";
}

/** Newest first. */
export function byUploadedDesc(a: Doc, b: Doc): number {
  return (b.uploaded_at || "").localeCompare(a.uploaded_at || "");
}

// ───────────────────────────── duplicates ─────────────────────────────
const vendorKey = (name: string | null | undefined) =>
  (name ?? "")
    .toLowerCase()
    .replace(/\b(inc|llc|co|corp|company|ltd)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** What the backend adds to a duplicate's extraction: the original document, by id and by file name. */
type DuplicateLink = { duplicate_of_document?: string | null; duplicate_of_filename?: string | null };

/**
 * The document a duplicate repeats. The backend names it (by document id and file name); without that (older
 * records) it is found the way the bots found it: the earlier document with the same vendor and invoice number.
 * The client knows it by its file name, never by the firm's bill id.
 */
export function originalOf(doc: Doc, docs: Doc[]): Doc | null {
  const x = doc.extracted as (Doc["extracted"] & DuplicateLink) | null;
  if (doc.status !== "duplicate" || !x) return null;
  const named = x.duplicate_of_document ? docs.find((other) => other.id === x.duplicate_of_document) : undefined;
  if (named) return named;
  if (x.duplicate_of_filename) {
    // the original is not in the list (yet): its name is all the page needs
    return { ...doc, id: x.duplicate_of_document ?? "", filename: x.duplicate_of_filename, status: "processed", uploaded_at: "" };
  }
  if (!x.invoice_number) return null;
  const number = x.invoice_number.trim().toLowerCase();
  const vendor = vendorKey(x.vendor_name);
  const earlier = docs.filter(
    (other) =>
      other.id !== doc.id &&
      other.status !== "duplicate" &&
      other.extracted?.invoice_number?.trim().toLowerCase() === number &&
      vendorKey(other.extracted?.vendor_name) === vendor &&
      (other.uploaded_at || "") <= (doc.uploaded_at || ""),
  );
  return earlier.sort((a, b) => (a.uploaded_at || "").localeCompare(b.uploaded_at || ""))[0] ?? null;
}

// ───────────────────────────── one document, as the client sees it ─────────────────────────────
export interface DocView {
  /** the status to show (see `shownStatus`) */
  status: string;
  group: Exclude<DocGroup, "all">;
  /** a bot is on it right now: reading the file, or its workflow is running */
  workingNow: boolean;
  notABill: boolean;
  /** for a duplicate: the document it repeats */
  original: Doc | null;
}

/**
 * How every document reads on the page: its status, its group, whether a bot is on it now, and for a duplicate the
 * original. `workflows` are the client's workflows (absent while they load).
 */
export function docViews(docs: Doc[], workflows: Workflow[] | undefined): Map<string, DocView> {
  const byId = new Map((workflows ?? []).map((wf) => [wf.id, wf]));
  const views = new Map<string, DocView>();
  for (const doc of docs) {
    const wf = doc.workflow_id ? byId.get(doc.workflow_id) : undefined;
    const status = shownStatus(doc, wf?.status);
    views.set(doc.id, {
      status,
      group: docGroup(status),
      workingNow: isBeingRead(doc) || wf?.status === "running" || wf?.status === "queued",
      notABill: isNotABill(doc),
      original: originalOf(doc, docs),
    });
  }
  return views;
}

/** The same, for one document the page has no workflow list for. */
export function docView(doc: Doc, workflowStatus?: WorkflowStatus | null, docs: Doc[] = []): DocView {
  const status = shownStatus(doc, workflowStatus);
  return {
    status,
    group: docGroup(status),
    workingNow: isBeingRead(doc) || workflowStatus === "running" || workflowStatus === "queued",
    notABill: isNotABill(doc),
    original: originalOf(doc, docs),
  };
}
