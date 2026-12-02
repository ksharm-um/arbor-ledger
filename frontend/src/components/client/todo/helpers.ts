import { money, titleCase, toDate } from "@/lib/format";
import type { Approval, ApprovalKind, ApprovalOption, BankTxn, Evidence, TodoItem } from "@/lib/types";

// ───────────────────────────── kinds ─────────────────────────────
const KIND_LABEL: Partial<Record<ApprovalKind, string>> = {
  payment_authorization: "Payment to authorize",
  transaction_explanation: "Transaction to explain",
  missing_document: "Document needed",
};

/** What the client is being asked to do, e.g. "Payment to authorize". Decided items use `outcomeOf().title`. */
export function kindLabel(kind: string): string {
  return KIND_LABEL[kind as ApprovalKind] ?? (titleCase(kind) || "Decision");
}

// ───────────────────────────── text from the API ─────────────────────────────
// The date helpers live in @/lib/format so every page shows API text the same way.
export { ISO_DATE_IN_TEXT, readableDate, readableText } from "@/lib/format";

/** A bank-line evidence detail is "date - amount - account"; it reads "Nov 24 · -$148.00 · First Arbor Bank ••4821". */
export function evidenceDetail(evidence: Evidence): string | null {
  const detail = evidence.detail?.trim();
  if (!detail) return null;
  if (evidence.type !== "bank_txn") return detail;
  return detail
    .split(" - ")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" · ");
}

/** Equal for a reader: case, spacing and a closing full stop do not count. */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  const norm = (value: string) => value.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
  return Boolean(a && b) && norm(a as string) === norm(b as string);
}

/** The headline of a to-do. Open items ask (the API title); decided ones name the thing without asking again. */
export function headline(item: TodoItem): string {
  const { approval, txn } = item;
  const decided = approval.status !== "pending";
  if (approval.kind === "payment_authorization") {
    const facts = paymentFacts(item);
    const amount = facts.amount !== null ? ` of ${money(facts.amount)}` : "";
    const payee = facts.payee ? ` to ${facts.payee}` : "";
    return decided ? `Payment${amount}${payee}` : `Authorize payment${amount}${payee}`;
  }
  if (!decided) return approval.title;
  if (approval.kind === "transaction_explanation") {
    // "What was this $1,840.00 payment on 2026-11-24?" -> "$1,840.00 payment on 2026-11-24"
    const asked = /^What was this (.+?)\?$/i.exec(approval.title.trim());
    if (asked) return asked[1];
    if (txn) return `${money(Math.abs(txn.amount))} ${txn.amount < 0 ? "payment" : "deposit"} on ${txn.date}`;
  }
  if (approval.kind === "missing_document") {
    // "Receipt needed: $148.00 on 2026-11-24" -> "Receipt for $148.00 on 2026-11-24"
    const needed = /^(.+?) needed:\s*(.+)$/i.exec(approval.title.trim());
    if (needed) return `${needed[1]} for ${needed[2]}`;
  }
  return approval.title;
}

// ───────────────────────────── evidence ─────────────────────────────
/**
 * Evidence rows that only restate what the decision already shows: the bank line, the bill, the document and the
 * "How we booked it" line all have their own place on the page. Pass what the page shows.
 */
export function restatedOnPage(
  item: TodoItem,
  shown: { txn?: boolean; bill?: boolean; document?: boolean; bookedAs?: boolean },
): (evidence: Evidence) => boolean {
  return (evidence) => {
    switch (evidence.type) {
      case "bank_txn":
        return Boolean(shown.txn && item.txn && (!evidence.id || evidence.id === item.txn.id));
      case "bill":
        return Boolean(shown.bill && item.bill && (!evidence.id || evidence.id === item.bill.id));
      case "document":
        return Boolean(shown.document && item.document && (!evidence.id || evidence.id === item.document.id));
      case "journal_entry":
        return Boolean(shown.bookedAs) && /^how we booked/i.test(evidence.label.trim());
      default:
        return false;
    }
  };
}

// ───────────────────────────── policies ─────────────────────────────
/** The policies a client can meet, in plain words. The API sends "POL-C1 Payment & payroll authorization". */
const POLICY_SENTENCE: Record<string, string> = {
  "POL-A1": "Routine items are booked automatically only when one of your approved rules matches exactly.",
  "POL-A2": "The bots act on a document only when they have read it with high confidence.",
  "POL-B1": "Equipment purchases above a set amount are checked by your controller, who decides whether they are an asset.",
  "POL-B2": "A new vendor, or anything no approved rule covers, is checked by a person before it is booked.",
  "POL-B3": "Adjusting entries and the month-end close need your controller's sign-off.",
  "POL-B4": "A rule the bots learn is used only after it passes its tests and your controller approves it.",
  "POL-B5": "Instructions found inside a document are never followed. A person checks them.",
  "POL-C1": "Every payment needs your OK, and it covers exactly this payee, amount and bank account. If any of them changes, we ask you again.",
  "POL-C2": "Your financial statements leave the firm only after you say who may receive them.",
  "POL-D1": "A payment is held when a vendor's bank details change, until your accountant confirms the change by phone.",
  "POL-D2": "Nobody can see or act on another client's records.",
  "POL-D3": "The bots never sign tax, payroll or regulatory forms. A person does.",
};

/** A policy reference as a plain sentence, without its internal id. Null when there is nothing to say. */
export function policySentence(policy: string | null | undefined): string | null {
  const text = policy?.trim();
  if (!text) return null;
  const coded = /^(POL-[A-Z]\d+)\b[\s:·-]*(.*)$/.exec(text);
  if (!coded) return text;
  const known = POLICY_SENTENCE[coded[1]];
  if (known) return known;
  const name = coded[2].trim();
  return name ? `This follows the firm's policy on ${name.charAt(0).toLowerCase()}${name.slice(1)}.` : null;
}

// ───────────────────────────── answers ─────────────────────────────
/** The note the client's "I do not recognize this" answer is sent with. */
export const NOT_RECOGNIZED_NOTE = "Client does not recognize this transaction";

/**
 * The decision note when it is the decider's own words. The notes the system writes are left out where the page
 * already says the same: "I do not recognize this" (the outcome says it) and "Uploaded <file>" (the file is shown).
 */
export function decisionNote(approval: Approval): string | null {
  const note = approval.decision_note?.trim();
  if (!note || note === NOT_RECOGNIZED_NOTE) return null;
  if (approval.kind === "missing_document" && approval.status === "approved" && /^Uploaded \S/.test(note)) return null;
  return note;
}

/**
 * The client's answer to a transaction question, split into the quick answer they picked and the words they added.
 * The API stores it as "Equipment lease or financing payment: Monthly lease on the roaster afterburner".
 */
export function answerParts(
  approval: Approval,
  txn: BankTxn | null,
): { option: ApprovalOption | null; details: string | null } | null {
  const note = (approval.decision_note || txn?.explanation || "").trim();
  if (!note) return null;
  const options = approval.options ?? [];
  const only = options.find((o) => sameText(note, o.label));
  if (only) return { option: only, details: null };
  const option = options.find((o) => note.startsWith(`${o.label}:`)) ?? null;
  const details = option ? note.slice(option.label.length + 1).trim() : note;
  return { option, details: details || null };
}

// ───────────────────────────── proposed-action payload ─────────────────────────────
type Payload = Record<string, unknown>;

function payloadText(payload: Payload, keys: string[]): string | null {
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function payloadNumber(payload: Payload, keys: string[]): number | null {
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

export interface PaymentFacts {
  payee: string | null;
  amount: number | null;
  /** last four digits of the account the money is sent to */
  toLast4: string | null;
  /** the client's own account the money leaves from, when the action names it */
  from: string | null;
  method: string | null;
  payDate: string | null;
}

/** Everything the payment authorization restates, read from the hash-bound action first and the bill second. */
export function paymentFacts(item: TodoItem): PaymentFacts {
  const payload: Payload = item.approval.action?.payload ?? {};
  const method = payloadText(payload, ["method", "payment_method"]) ?? item.bill?.payment_method ?? null;
  return {
    payee: payloadText(payload, ["payee", "payee_name", "vendor_name", "vendor"]) ?? item.bill?.vendor_name ?? null,
    amount: item.approval.amount ?? payloadNumber(payload, ["amount"]) ?? item.bill?.amount ?? null,
    toLast4: payloadText(payload, ["bank_last4", "payee_bank_last4", "to_bank_last4", "remit_to_bank_last4", "remit_bank_last4"]),
    from: payloadText(payload, ["from_account", "pay_from", "source_account", "funding_account", "from"]),
    method: method ? formatMethod(method) : null,
    payDate: payloadText(payload, ["pay_date", "payment_date", "scheduled_date"]),
  };
}

/** "ach" -> "ACH", "bank_transfer" -> "Bank transfer" */
export function formatMethod(method: string): string {
  const trimmed = method.trim();
  return trimmed.length <= 4 ? trimmed.toUpperCase() : titleCase(trimmed);
}

// ───────────────────────────── dates ─────────────────────────────
/** Whole days from `todayIso` to `dateIso` (negative = in the past). */
export function daysUntil(dateIso: string | null | undefined, todayIso: string | null | undefined): number | null {
  const date = toDate(dateIso ? dateIso.slice(0, 10) : null);
  const today = toDate(todayIso ? todayIso.slice(0, 10) : null);
  if (!date || !today) return null;
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export interface DueInfo {
  text: string;
  tone: "rose" | "amber" | "slate";
}

export function dueInfo(days: number | null): DueInfo | null {
  if (days === null) return null;
  if (days < 0) return { text: `${-days} ${days === -1 ? "day" : "days"} overdue`, tone: "rose" };
  if (days === 0) return { text: "Due today", tone: "amber" };
  if (days === 1) return { text: "Due tomorrow", tone: "amber" };
  if (days <= 7) return { text: `Due in ${days} days`, tone: "amber" };
  return { text: `Due in ${days} days`, tone: "slate" };
}

/** Text colour for a due date: overdue reads danger, the coming week warn, anything later stays quiet. */
export const DUE_TEXT: Record<DueInfo["tone"], string> = {
  rose: "font-medium text-danger-fg",
  amber: "font-medium text-warn-fg",
  slate: "font-normal text-ink-3",
};

// ───────────────────────────── decided items ─────────────────────────────
export interface Outcome {
  /** past tense, used as the kind label of a decided item: "Payment authorized" */
  title: string;
  /** what the decider did, for "<verb> by <name>": "Authorized" */
  verb: string | null;
  tone: "success" | "warning" | "info";
}

/** Plain-English outcome of a decided to-do, worded for the person who made the decision. */
export function outcomeOf(approval: Approval): Outcome {
  const kind = approval.kind;
  switch (approval.status) {
    case "approved":
      if (kind === "payment_authorization") return { title: "Payment authorized", verb: "Authorized", tone: "success" };
      if (kind === "transaction_explanation") return { title: "Explanation sent", verb: "Answered", tone: "success" };
      if (kind === "missing_document") return { title: "Document received", verb: "Sent", tone: "success" };
      return { title: "Approved", verb: "Approved", tone: "success" };
    case "corrected":
      return { title: "Approved with a correction", verb: "Corrected", tone: "success" };
    case "rejected":
      if (kind === "payment_authorization") return { title: "Payment declined", verb: "Declined", tone: "warning" };
      if (kind === "transaction_explanation") return { title: "Marked as not recognized", verb: "Flagged", tone: "warning" };
      if (kind === "missing_document") return { title: "Marked as not available", verb: "Answered", tone: "warning" };
      return { title: "Declined", verb: "Declined", tone: "warning" };
    case "returned":
      return { title: "Sent back with a note", verb: "Sent back", tone: "info" };
    case "superseded":
      return { title: "Replaced by a newer request", verb: null, tone: "info" };
    default:
      return { title: titleCase(approval.status) || "Closed", verb: null, tone: "info" };
  }
}

/**
 * The outcome as one status word, for the Done list and the detail header: Authorized, Declined, Explained,
 * Provided. A decided item is nobody's move any more, so it carries no colour of its own.
 */
export function outcomeWord(approval: Approval): string {
  const kind = approval.kind;
  switch (approval.status) {
    case "approved":
      if (kind === "payment_authorization") return "Authorized";
      if (kind === "transaction_explanation") return "Explained";
      if (kind === "missing_document") return "Provided";
      return "Approved";
    case "corrected":
      return "Corrected";
    case "rejected":
      if (kind === "transaction_explanation") return "Not recognized";
      if (kind === "missing_document") return "Not available";
      return "Declined";
    case "returned":
      return "Sent back";
    case "superseded":
      return "Replaced";
    default:
      return titleCase(approval.status) || "Closed";
  }
}
