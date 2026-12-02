import { File, FileImage, FileSpreadsheet, FileText, type LucideIcon } from "lucide-react";
import type { BadgeTone } from "@/components/ui";
import { titleCase } from "@/lib/format";
import type { Doc, DocStatus } from "@/lib/types";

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

export function flagLabel(flag: string): string {
  return titleCase(flag) || flag;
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
  unknown: "Not identified yet",
};

// ───────────────────────────── status groups (table filter) ─────────────────────────────
export type DocGroup = "all" | "working" | "attention" | "processed";

const WORKING: DocStatus[] = ["received", "extracting", "extracted"];
const ATTENTION: DocStatus[] = ["needs_review", "blocked", "duplicate", "rejected"];

export function docGroup(status: DocStatus): Exclude<DocGroup, "all"> {
  if (WORKING.includes(status)) return "working";
  if (ATTENTION.includes(status)) return "attention";
  return "processed";
}

/** True while the bots are still expected to change this document without anyone doing anything. */
export function isInFlight(doc: Doc): boolean {
  return WORKING.includes(doc.status);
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
