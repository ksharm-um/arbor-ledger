/**
 * Static product copy for the landing page (not business data). Facts follow docs/ARCHITECTURE.md: the two
 * workflows, the webhook loop, each bot's scoped tools, and what the firm does and does not do.
 */
import type { BotId, Portal } from "@/lib/types";

/** Shown in the hero label until the firm meta has loaded (the seeded tagline, so nothing changes on load). */
export const FALLBACK_TAGLINE = "The AI-native back office for small businesses";

// ───────────────────────────── portals ─────────────────────────────
export interface PortalCopy {
  portal: Portal;
  title: string;
  audience: string;
  summary: string;
  /** shown in place of the persona only while the API cannot be reached (personas come from /api/meta) */
  placeholderName: string;
  verbs: { label: string; detail: string }[];
}

export const PORTAL_COPY: Record<Portal, PortalCopy> = {
  client: {
    portal: "client",
    title: "Client portal",
    audience: "For the business owner",
    summary: "The owner's view of the business: the numbers, the to-dos, and every payment waiting for an OK.",
    placeholderName: "Demo business owner",
    verbs: [
      { label: "See", detail: "Cash, margin and bills in plain English" },
      { label: "Ask", detail: "Grok Bot answers from your live books" },
      { label: "Provide", detail: "Upload invoices, explain transactions" },
      { label: "Approve", detail: "Authorize payments before money moves" },
    ],
  },
  employee: {
    portal: "employee",
    title: "Employee portal",
    audience: "For the firm's controller",
    summary: "The controller's console: every client, every workflow and the seven bots, in one queue.",
    placeholderName: "Demo controller",
    verbs: [
      { label: "Supervise", detail: "Seven bots, every client, one queue" },
      { label: "Resolve", detail: "Exceptions and blocked workflows" },
      { label: "Approve", detail: "Entries, close sign-off, rule changes" },
      { label: "Teach", detail: "Corrections become tested rules" },
    ],
  },
};

// ───────────────────────────── how it works ─────────────────────────────
export type FlowKey = "ap_invoice" | "month_end_close";

/**
 * One line of the run log: method, resource, detail, in three mono columns. A `typed` line is typed out (it must be
 * one plain string); the others fade in. Colour only where somebody has to act, plus the accent on "act".
 */
export type LogTone = "dim" | "quiet" | "act" | "warn" | "info";
export interface LogLine {
  typed?: string;
  parts?: { text: string; tone?: LogTone }[];
}

export interface FlowCopy {
  key: FlowKey;
  /** sentence case, as everywhere on the page (the Services list says "Month-end close" too) */
  title: string;
  /** who starts a run and how it reaches the bot; the human actors are named as in the diagram (Client, Accountant) */
  trigger: string;
  steps: [string, string, string];
  /** the human gate the diagram stops at, and who it waits on */
  gate: { step: string; waitsOn: "employee" | "client" };
  routine: string;
  log: LogLine[];
}

const webhook = (event: string): LogLine => ({ typed: `POST webhook  ${event}` });
const brief = (state: "act" | "wait", detail: string, tone: "act" | "warn" | "info" = "act"): LogLine => ({
  parts: [
    { text: "GET  ", tone: "dim" },
    { text: "brief    " },
    { text: state, tone },
    { text: ` · ${detail}`, tone: tone === "act" ? undefined : tone },
  ],
});
const tool = (name: string): LogLine => ({
  parts: [{ text: "POST ", tone: "dim" }, { text: "tools    " }, { text: name.padEnd(22) }, { text: "200", tone: "quiet" }],
});
const parked = (who: string, tone: "warn" | "info"): LogLine => ({ parts: [{ text: `     run ends, waiting on ${who}`, tone }] });

export const FLOWS: Record<FlowKey, FlowCopy> = {
  ap_invoice: {
    key: "ap_invoice",
    title: "Bill to pay",
    steps: ["Upload the invoice.", "Review the proposed entry.", "Authorize the payment."],
    trigger: "Client uploads an invoice → webhook → Grok Bot",
    gate: { step: "review", waitsOn: "employee" },
    routine: "ap_invoice routine",
    log: [
      webhook("document.uploaded"),
      brief("act", "extract"),
      tool("read_document"),
      tool("submit_extraction"),
      brief("act", "classify"),
      tool("propose_journal_entry"),
      brief("wait", "review · class B", "warn"),
      parked("the accountant", "warn"),
      webhook("approval.decided"),
      brief("act", "authorize"),
    ],
  },
  month_end_close: {
    key: "month_end_close",
    title: "Month-end close",
    steps: ["Reconcile the accounts.", "Resolve open questions.", "Sign off and publish."],
    trigger: "Accountant starts the close → webhook → Grok Bot",
    gate: { step: "explain", waitsOn: "client" },
    routine: "month_end_close routine",
    log: [
      webhook("close.requested"),
      brief("act", "kickoff"),
      tool("plan_workflow"),
      brief("act", "reconcile"),
      tool("reconcile_bank"),
      tool("request_explanation"),
      brief("wait", "client input · class C", "info"),
      parked("the client", "info"),
      webhook("approval.decided"),
      brief("act", "adjust"),
    ],
  },
};

// ───────────────────────────── guardrails ─────────────────────────────
/** Who acts under each class, in the words of the status grammar (WhoseMove). */
export const GUARDRAIL_MOVE = {
  A: { who: "bot", label: "The bots carry on" },
  B: { who: "employee", label: "Waits for the accountant" },
  C: { who: "client", label: "Waits for the client" },
  D: { who: "blocked", label: "Stops until a person verifies" },
} as const;

export const GUARDRAIL_EXAMPLES = {
  A: "A rule-matched bill within the auto limit; a rule-matched bank transaction.",
  B: "Capitalization, a new vendor, low confidence, close sign-off, a new rule.",
  C: "Every payment; identifying a transaction nobody recognises.",
  D: "New or changed bank details, a duplicate invoice, cross-client access.",
} as const;

// ───────────────────────────── the seven bots ─────────────────────────────
export const BOT_COPY: Record<BotId, { does: string; tools: string[] }> = {
  chief_of_staff: {
    does: "Plans and delegates, watches the queues, resumes work and escalates failures.",
    tools: ["get_client_context", "plan_workflow", "handoff", "escalate", "submit_result", "complete_workflow"],
  },
  client_relations: {
    does: "Answers the client, asks for explanations, drafts updates and books meetings.",
    tools: ["get_client_context", "request_explanation", "send_client_update", "draft_message", "book_meeting", "handoff", "submit_result"],
  },
  document_intelligence: {
    does: "Reads invoices and receipts, extracts each field with its source, checks for duplicates.",
    tools: ["read_document", "lookup_source", "submit_extraction", "handoff"],
  },
  accounting: {
    does: "Categorizes, reconciles the bank feed and proposes balanced entries under approved rules.",
    tools: [
      "get_client_context",
      "lookup_source",
      "propose_journal_entry",
      "reconcile_bank",
      "categorize_transaction",
      "request_explanation",
      "propose_adjusting_entry",
      "handoff",
    ],
  },
  cash_operations: {
    does: "Prepares payments and asks the client to authorize them; collections and payroll support.",
    tools: ["get_client_context", "prepare_payment", "request_client_authorization", "execute_payment", "handoff"],
  },
  controller: {
    does: "Verifies proposals, flags anomalies, runs the close checks and requests sign-off.",
    tools: [
      "get_client_context",
      "lookup_source",
      "review_proposal",
      "run_close_checks",
      "compute_report",
      "request_close_signoff",
      "publish_close_package",
      "escalate",
      "handoff",
    ],
  },
  learning: {
    does: "Turns a human decision into a scoped rule, tests it against history and publishes it.",
    tools: ["get_client_context", "propose_rule", "evaluate_rule", "request_learning_approval", "publish_rule", "submit_result"],
  },
};

export const WORK_HANDLED = [
  "Invoice extraction",
  "Vendor matching",
  "Duplicate checks",
  "Journal entries",
  "Bank reconciliation",
  "Payment preparation",
  "Client authorizations",
  "Collection reminders",
  "Payroll accruals",
  "Adjusting entries",
  "Close checklists",
  "Variance analysis",
  "Statement packages",
  "Learned rules",
];

// ───────────────────────────── what the firm does ─────────────────────────────
export const SERVICES = [
  { name: "Bookkeeping", detail: "The bank feed categorized and reconciled, every entry linked to its source document." },
  { name: "Bill pay", detail: "Invoices read, coded and paid once the client authorizes the payment." },
  { name: "Receivables", detail: "Open invoices tracked, with reminders drafted for customers who pay late." },
  { name: "Payroll support", detail: "Payroll runs booked from the provider, and accrued payroll scheduled at month end." },
  { name: "Month-end close", detail: "Reconciled, reviewed and signed off, then statements and a plain-English summary for the client." },
];
