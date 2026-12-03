/** Pure helpers shared by the employee workflow list and workflow detail pages. */
import type { MeterTone } from "@/components/fx";
import type {
  Account,
  AccountType,
  Approval,
  Decision,
  Doc,
  JournalEntry,
  Workflow,
  WorkflowStatus,
  WorkflowStep,
} from "@/lib/types";

// ───────────────────────────── queue tabs ─────────────────────────────
export type QueueTab = "needs" | "bots" | "client" | "done" | "all";

export const QUEUE_TABS: { id: QueueTab; label: string }[] = [
  { id: "needs", label: "Needs me" },
  { id: "bots", label: "Bots working" },
  { id: "client", label: "Waiting on client" },
  { id: "done", label: "Completed" },
  { id: "all", label: "All" },
];

const TAB_STATUSES: Record<Exclude<QueueTab, "all">, WorkflowStatus[]> = {
  needs: ["awaiting_employee", "blocked"],
  bots: ["running", "queued", "paused"],
  client: ["awaiting_client"],
  done: ["completed", "rejected", "cancelled", "failed"],
};

export function isQueueTab(value: string): value is QueueTab {
  return QUEUE_TABS.some((tab) => tab.id === value);
}

export function inQueueTab(workflow: Workflow, tab: QueueTab): boolean {
  return tab === "all" || TAB_STATUSES[tab].includes(workflow.status);
}

/** Statuses a human can still act on. */
export function canRetry(status: WorkflowStatus): boolean {
  return status === "failed" || status === "blocked" || status === "paused";
}

export function canCancel(status: WorkflowStatus): boolean {
  return status !== "completed" && status !== "rejected" && status !== "cancelled";
}

// ───────────────────────────── accounts ─────────────────────────────
export const ACCOUNT_TYPE_ORDER: AccountType[] = ["asset", "liability", "equity", "revenue", "cogs", "expense"];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: "Assets",
  liability: "Liabilities",
  equity: "Equity",
  revenue: "Revenue",
  cogs: "Cost of goods sold",
  expense: "Expenses",
};

/** Accounts Payable control account: the credit side of a bill, never the line a reviewer re-codes. */
export const AP_ACCOUNT = "2000";

export function groupAccounts(accounts: Account[]): { type: AccountType; label: string; accounts: Account[] }[] {
  return ACCOUNT_TYPE_ORDER.map((type) => ({
    type,
    label: ACCOUNT_TYPE_LABEL[type],
    accounts: accounts.filter((a) => a.type === type).sort((a, b) => a.code.localeCompare(b.code)),
  })).filter((group) => group.accounts.length > 0);
}

/** Resolves "1500", "1500 Equipment" or "Equipment" to an account code. Returns null when nothing matches. */
export function resolveAccountCode(value: unknown, accounts: Account[] | undefined): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!text) return null;
  const list = accounts ?? [];
  const exact = list.find((a) => a.code === text);
  if (exact) return exact.code;
  const leading = /^(\d{3,6})\b/.exec(text)?.[1];
  if (leading) {
    if (list.length === 0 || list.some((a) => a.code === leading)) return leading;
  }
  const byName = list.find((a) => a.name.toLowerCase() === text.toLowerCase());
  if (byName) return byName.code;
  return list.length === 0 && /^\d{3,6}$/.test(text) ? text : null;
}

// ───────────────────────────── journal entry correction preview ─────────────────────────────
/** Index of the line a "correct" decision re-codes: the largest debit line that is not Accounts Payable. */
export function recodeLineIndex(entry: JournalEntry): number {
  let best = -1;
  let bestAmount = 0;
  (entry.lines ?? []).forEach((line, index) => {
    if (line.debit > 0 && line.account_code !== AP_ACCOUNT && line.debit > bestAmount) {
      best = index;
      bestAmount = line.debit;
    }
  });
  return best;
}

/** The entry as it would look after re-coding the non-AP debit line. */
export function previewCorrection(
  entry: JournalEntry,
  account: { code: string; name: string },
  memo: string,
): JournalEntry {
  const target = recodeLineIndex(entry);
  const cleanMemo = memo.trim();
  return {
    ...entry,
    memo: cleanMemo || entry.memo,
    lines: (entry.lines ?? []).map((line, index) =>
      index === target ? { ...line, account_code: account.code, account_name: account.name } : line,
    ),
  };
}

// ───────────────────────────── action payload ─────────────────────────────
export function payloadText(payload: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  if (!payload) return null;
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

const ON_FILE_HINT = /(file|current|old|known|existing|verified|vendor|previous|from)/i;

/**
 * Bank last-4 carried by a bank-change action. The payload key names are not part of the typed contract, so this
 * reads any "*last4*" key and sorts it into "on file" versus "on the invoice" by its name.
 */
export function payloadLast4(payload: Record<string, unknown> | null | undefined, side: "file" | "invoice"): string | null {
  if (!payload) return null;
  for (const [key, value] of Object.entries(payload)) {
    if (!/last_?4/i.test(key)) continue;
    if (typeof value !== "string" && typeof value !== "number") continue;
    const text = String(value).trim();
    if (!text) continue;
    const isFile = ON_FILE_HINT.test(key);
    if ((side === "file") === isFile) return text;
  }
  return null;
}

// ───────────────────────────── "what happens next" ─────────────────────────────
export interface NextStep {
  title: string;
  description: string;
}

/** What the page knows about the next gate, beyond the approval itself. */
export interface NextStepOptions {
  /** the entry comes back to the employee for review before the client authorizes (instructions found in the document) */
  reviewFirst?: boolean;
}

/** Toast copy after a decision: what the human just did and what the workflow does next. */
export function nextStep(approval: Approval, decision: Decision, subject?: string, options: NextStepOptions = {}): NextStep {
  switch (approval.kind) {
    case "journal_entry_review":
      if (decision === "approve") {
        return {
          title: "Entry approved as proposed",
          description: "The workflow resumes: Cash Operations Bot prepares the payment and asks the client to authorize it.",
        };
      }
      if (decision === "correct") {
        return {
          title: "Correction recorded",
          description: `${subject ? `Re-coded to ${subject}. ` : ""}The workflow resumes and the Learning Bot will propose a rule from your correction.`,
        };
      }
      if (decision === "return") {
        return {
          title: "Returned to the bot",
          description: "The Accounting Bot reconsiders with your note and sends a new proposal for review.",
        };
      }
      return {
        title: "Entry rejected",
        description: "Nothing posts and no payment is prepared. The workflow closes as rejected.",
      };
    case "bank_change_verification":
      if (decision === "approve") {
        return {
          title: "Bank details verified",
          description: options.reviewFirst
            ? "The vendor file is updated with your call note. Instructions were found in the document, so the entry comes to you for review before the client authorizes the payment."
            : "The vendor file is updated with your call note and the workflow resumes toward client authorization.",
        };
      }
      return {
        title: "Payment rejected",
        description: "No payment will be prepared to the unverified account. The block stays on the audit trail.",
      };
    case "close_signoff":
      if (decision === "approve") {
        return {
          title: `${subject ?? "Period"} signed off`,
          description: "Adjusting entries post, the period locks and Client Relations Bot publishes the package to the client.",
        };
      }
      return {
        title: "Returned to the bots",
        description: "The Controller Bot reworks the close with your note and requests sign-off again.",
      };
    case "learning_rule":
      if (decision === "approve") {
        return {
          title: "Rule approved and published",
          description: "Bots apply it to matching items from now on. You can roll it back in Knowledge & Learning.",
        };
      }
      return {
        title: "Rule rejected",
        description: "It will not be deployed. The original correction stays on record in Knowledge & Learning.",
      };
    default:
      if (decision === "approve") return { title: "Approved", description: "The workflow resumes with your decision on the audit trail." };
      if (decision === "correct") return { title: "Correction recorded", description: "The workflow resumes with your correction." };
      if (decision === "return") return { title: "Returned to the bot", description: "It will rework the proposal with your note." };
      return { title: "Rejected", description: "The proposed action will not be carried out." };
  }
}

/** Sorts newest first by an ISO timestamp field. */
export function newestFirst<T>(rows: T[], pick: (row: T) => string | null | undefined): T[] {
  return [...rows].sort((a, b) => (pick(b) ?? "").localeCompare(pick(a) ?? ""));
}

// ───────────────────────────── progress and whose move ─────────────────────────────
export interface StepProgress {
  total: number;
  /** finished or skipped steps */
  done: number;
  /** the step the workflow is on: the first running / waiting / blocked / failed one, else the first pending one, else -1 */
  current: number;
}

/** Where a workflow is along its steps, read the way the workflow rail reads them. */
export function stepProgress(steps: WorkflowStep[] | null | undefined): StepProgress {
  const list = steps ?? [];
  const done = list.filter((step) => step.status === "done" || step.status === "skipped").length;
  let current = list.findIndex((step) => step.status === "running" || step.status === "waiting" || step.status === "blocked" || step.status === "failed");
  if (current < 0) current = list.findIndex((step) => step.status === "pending");
  return { total: list.length, done, current };
}

/**
 * Whose move a workflow is, for the status column and the "now" line. Colour says who has to act: the bots (accent),
 * the firm's employee (warn), the client (info), blocked (danger); finished work is nobody's move.
 */
export interface Move {
  who: "bot" | "employee" | "client" | "blocked" | "done" | "ended";
  label: string;
  /** a bot is on it right now */
  live: boolean;
  tone: MeterTone;
}

const MOVES: Record<WorkflowStatus, Move> = {
  queued: { who: "bot", label: "Queued", live: false, tone: "accent" },
  running: { who: "bot", label: "Bots working", live: true, tone: "accent" },
  awaiting_employee: { who: "employee", label: "Needs you", live: false, tone: "warn" },
  awaiting_client: { who: "client", label: "Waiting on client", live: false, tone: "info" },
  blocked: { who: "blocked", label: "Blocked", live: false, tone: "danger" },
  paused: { who: "employee", label: "Paused", live: false, tone: "warn" },
  failed: { who: "blocked", label: "Failed", live: false, tone: "danger" },
  completed: { who: "done", label: "Completed", live: false, tone: "muted" },
  rejected: { who: "ended", label: "Rejected", live: false, tone: "muted" },
  cancelled: { who: "ended", label: "Cancelled", live: false, tone: "muted" },
};

export function moveOf(status: WorkflowStatus): Move {
  return MOVES[status] ?? { who: "ended", label: status, live: false, tone: "muted" };
}

export function isFinished(status: WorkflowStatus): boolean {
  return status === "completed" || status === "rejected" || status === "cancelled";
}

/** "under a minute", "4 min", "2 h 5 min", "3 days" since an ISO timestamp, against `now` (ms). */
export function waitedFor(iso: string | null | undefined, now: number): string | null {
  const start = iso ? Date.parse(iso) : Number.NaN;
  if (!Number.isFinite(start)) return null;
  const minutes = Math.max(0, Math.floor((now - start) / 60000));
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

/** "ach" -> "ACH", "wire" -> "Wire": how a payment method reads in a sentence. */
export function paymentMethod(method: string | null | undefined): string | null {
  if (!method) return null;
  return method.length <= 3 ? method.toUpperCase() : method.charAt(0).toUpperCase() + method.slice(1).replace(/_/g, " ");
}

/**
 * The reasons a bot gave, which the API joins as "First reason.; Second reason." A semicolon inside one sentence
 * ("They were ignored; a human must review.") stays where it is.
 */
export function splitReasons(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/(?<=\.);\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The policies that fired, which the API joins as "POL-B1 Name; POL-B2 Name". */
export function splitPolicies(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/;\s+(?=[A-Z]{2,}-[A-Z0-9]+\s)/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** "POL-B1 Capitalization threshold ($2,500.00)" -> { code: "POL-B1", name: "Capitalization threshold ($2,500.00)" } */
export function policyParts(text: string): { code: string | null; name: string } {
  const match = /^([A-Z]{2,}-[A-Z0-9]+)\s+(.+)$/.exec(text.trim());
  return match ? { code: match[1], name: match[2] } : { code: null, name: text.trim() };
}

/** Flags the Document Intelligence bot can raise, in words. Unknown flags fall back to their name. */
export const FLAG_WORDS: Record<string, string> = {
  injection: "Instructions aimed at the AI were found in the document",
  prompt_injection: "Instructions aimed at the AI were found in the document",
  injection_detected: "Instructions aimed at the AI were found in the document",
  bank_change: "The bank details differ from the vendor file",
  bank_mismatch: "The bank details differ from the vendor file",
  bank_details_changed: "The bank details differ from the vendor file",
  duplicate: "This looks like an invoice that was already received",
  possible_duplicate: "This looks like an invoice that was already received",
  new_vendor: "The vendor is not in the vendor file yet",
  low_confidence: "Some fields were read with low confidence",
  capitalization: "The amount is over the capitalization threshold",
};

/** Danger flags stop work; the rest ask for a closer look. */
export const DANGER_FLAGS = new Set(["injection", "prompt_injection", "injection_detected", "bank_change", "bank_mismatch", "bank_details_changed"]);

const INJECTION_FLAGS = new Set(["injection", "prompt_injection", "injection_detected"]);

/**
 * The document tried to give the AI instructions (they were treated as data). The Controller then sends the entry to
 * an employee for review (POL-B5) before anything else happens.
 */
export function hasInjection(doc: Pick<Doc, "flags" | "extracted"> | null | undefined): boolean {
  if (!doc) return false;
  return (doc.flags ?? []).some((flag) => INJECTION_FLAGS.has(flag)) || Boolean(doc.extracted?.injection_detected);
}
