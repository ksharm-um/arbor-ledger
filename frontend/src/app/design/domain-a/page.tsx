"use client";

/**
 * Domain kit, part A: status, actors, money, the workflow rail and the activity timeline, in both themes.
 * Reference page, not linked from the product navigation. Usage notes: docs/FRONTEND_KIT_DOMAIN.md
 */
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ActivityFeed } from "@/components/domain/activity-feed";
import { ActorChip, BotAvatar, BotChip, actorColor, type AvatarSize, type BotState } from "@/components/domain/actors";
import {
  AiModeBadge,
  DriverBadge,
  GuardrailBadge,
  HealthChip,
  Marker,
  PulseDot,
  StatusChip,
  StatusText,
  statusInfo,
  type StatusKind,
} from "@/components/domain/chips";
import { Delta, Money } from "@/components/domain/money";
import { WorkflowStepper } from "@/components/domain/workflow-stepper";
import { Button, Card, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { BOT_ORDER, BOTS } from "@/lib/bots";
import { cn } from "@/lib/format";
import { ThemeScope } from "@/lib/theme";
import type {
  ActivityEvent,
  Actor,
  AiMode,
  ApprovalStatus,
  BillStatus,
  CloseStatus,
  DocStatus,
  Driver,
  EntryStatus,
  GuardrailClass,
  Health,
  RuleStatus,
  StepStatus,
  TaskStatus,
  WorkflowStatus,
  WorkflowStep,
} from "@/lib/types";

// ───────────────────────────── page scaffolding ─────────────────────────────

/** One section of the reference, rendered twice: in the light theme and in the dark one. */
function Bench({
  title,
  note,
  wide = false,
  children,
}: {
  title: string;
  note?: string;
  /** stack the two themes instead of putting them side by side (for things that need the full width) */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex flex-col", !wide && "xl:flex-row")}>
      {(["paper", "console"] as const).map((theme) => (
        <ThemeScope key={theme} theme={theme} className="min-w-0 flex-1 bg-canvas px-4 py-7 sm:px-8">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line pb-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
            {note ? <p className="max-w-[34rem] text-xs leading-5 text-ink-3">{note}</p> : null}
          </div>
          {children}
        </ThemeScope>
      ))}
    </section>
  );
}

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("ui-label mb-2.5", className)}>{children}</p>;
}

const noopSubscribe = () => () => undefined;
/** False on the server and while hydrating, true afterwards: keeps clock-dependent demos out of the server HTML. */
function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

// ───────────────────────────── status vocabulary ─────────────────────────────

const STATUS_GRID: { kind: StatusKind; statuses: string[] }[] = [
  {
    kind: "workflow",
    statuses: ["queued", "running", "awaiting_employee", "awaiting_client", "blocked", "paused", "completed", "failed", "rejected", "cancelled"] satisfies WorkflowStatus[],
  },
  { kind: "step", statuses: ["pending", "running", "waiting", "done", "skipped", "failed", "blocked"] satisfies StepStatus[] },
  {
    kind: "task",
    statuses: ["queued", "running", "awaiting_employee", "awaiting_client", "validated", "executed", "completed", "failed", "blocked"] satisfies TaskStatus[],
  },
  {
    kind: "doc",
    statuses: ["received", "extracting", "extracted", "needs_review", "processed", "blocked", "duplicate", "rejected"] satisfies DocStatus[],
  },
  {
    kind: "bill",
    statuses: ["processing", "in_review", "awaiting_authorization", "approved", "paid", "blocked", "rejected"] satisfies BillStatus[],
  },
  { kind: "invoice", statuses: ["open", "overdue", "paid"] },
  { kind: "approval", statuses: ["pending", "approved", "corrected", "rejected", "returned", "superseded"] satisfies ApprovalStatus[] },
  { kind: "close", statuses: ["open", "in_progress", "awaiting_signoff", "closed"] satisfies CloseStatus[] },
  { kind: "rule", statuses: ["proposed", "approved", "published", "rejected", "rolled_back"] satisfies RuleStatus[] },
  { kind: "connection", statuses: ["connected", "disconnected", "needs_attention"] },
  { kind: "entry", statuses: ["proposed", "posted", "rejected", "superseded"] satisfies EntryStatus[] },
  { kind: "txn", statuses: ["matched", "unmatched", "needs_explanation", "categorized"] },
  { kind: "feedback", statuses: ["captured", "proposed", "published", "dismissed"] },
  { kind: "bot", statuses: ["idle", "working", "paused"] },
  { kind: "exception", statuses: ["open", "resolved"] },
  { kind: "check", statuses: ["pass", "warn", "fail", "pending"] },
  { kind: "meeting", statuses: ["booked", "cancelled"] },
  { kind: "firm_invoice", statuses: ["due", "paid"] },
  { kind: "change", statuses: ["received", "in_progress", "done"] },
  { kind: "client", statuses: ["active", "onboarding"] },
  { kind: "risk", statuses: ["low", "medium", "high"] },
];

const MEANINGS: { tone: Parameters<typeof Marker>[0]["tone"]; pulse?: boolean; label: string }[] = [
  { tone: "teal", pulse: true, label: "A bot is working on it" },
  { tone: "emerald", label: "The machine has it" },
  { tone: "amber", label: "The firm's move" },
  { tone: "blue", label: "The client's move" },
  { tone: "rose", label: "Blocked or failed" },
  { tone: "slate", label: "Finished or inactive" },
];

const OPEN_WORK: {
  id: string;
  title: string;
  status: WorkflowStatus;
  driver: Driver;
  driverLabel: string;
  amount: number | null;
  prior: number | null;
}[] = [
  { id: "WF-2031", title: "Great Lakes Restaurant Supply", status: "awaiting_employee", driver: "native", driverLabel: "Grok Bot (native routine)", amount: 8450, prior: 7920 },
  { id: "WF-2030", title: "Cordillera Green Coffee", status: "awaiting_client", driver: "api", driverLabel: "Grok API orchestration", amount: 4024, prior: 4024 },
  { id: "WF-2032", title: "Packline Packaging", status: "blocked", driver: "sim", driverLabel: "Simulated (no API key)", amount: 1136.5, prior: 1310.25 },
  { id: "WF-2033", title: "Sunrise Bakehouse Wholesale", status: "running", driver: "native", driverLabel: "Grok Bot (native routine)", amount: 1846.59, prior: null },
  { id: "WF-2029", title: "November 2026 close", status: "completed", driver: "native", driverLabel: "Grok Bot (native routine)", amount: null, prior: null },
];

const AI_MODES: AiMode[] = [
  { driver: "native", label: "Grok Bot (native routine)", grok_api: true, native_bot: true, model: "grok-4.7" },
  { driver: "api", label: "Grok API orchestration", grok_api: true, native_bot: false, model: "grok-4.7" },
  { driver: "sim", label: "Simulated (no API key)", grok_api: false, native_bot: false, model: "grok-4.7" },
];

const CLASSES: GuardrailClass[] = ["A", "B", "C", "D"];
const HEALTHS: Health[] = ["good", "watch", "at_risk"];
const DRIVERS: { driver: Driver; label: string }[] = [
  { driver: "native", label: "Grok Bot (native routine)" },
  { driver: "api", label: "Grok API orchestration" },
  { driver: "sim", label: "Simulated (no API key)" },
];

// ───────────────────────────── actors ─────────────────────────────

const STATES: { state: BotState; label: string; meaning: string }[] = [
  { state: "idle", label: "Idle", meaning: "nothing on the tile" },
  { state: "working", label: "Working", meaning: "accent number, a light on the border" },
  { state: "waiting", label: "Waiting", meaning: "warn corner marker" },
  { state: "paused", label: "Paused", meaning: "dimmed, pause glyph" },
  { state: "blocked", label: "Blocked", meaning: "danger corner marker" },
];
const SIZES: AvatarSize[] = ["xs", "sm", "md", "lg"];
const PEOPLE: { name: string; type: "employee" | "client" | "system"; note: string }[] = [
  { name: "Jordan Reyes", type: "employee", note: "Controller" },
  { name: "Priya Shah", type: "employee", note: "Client lead" },
  { name: "Maya Okafor", type: "client", note: "Owner, Kerrytown Coffee Roasters" },
  { name: "Dr. Elena Park", type: "client", note: "Owner, Northside Dental Studio" },
  { name: "employee", type: "employee", note: "an unnamed accountant" },
  { name: "client", type: "client", note: "an unnamed client" },
  { name: "system", type: "system", note: "deterministic backend code" },
];

// ───────────────────────────── workflow rails ─────────────────────────────

/** key, label, actor, summary once done, summary while it is the current step */
type StepDef = [key: string, label: string, actor: Actor, done: string, active: string];

const BILL_TO_PAY: StepDef[] = [
  ["upload", "Upload", "client", "Invoice GL-88412 uploaded by Maya Okafor", "Waiting for the invoice"],
  ["extract", "Extract", "document_intelligence", "Great Lakes Restaurant Supply · GL-88412 · $8,450.00", "Reading 2 pages and linking each field to its source"],
  ["classify", "Classify", "accounting", "Proposed 5030 Cafe Supplies & Food (no approved rule)", "Matching the vendor file and choosing an account"],
  ["review", "Review", "controller", "Corrected to 1500 Equipment by Jordan Reyes", "Above the $2,500 capitalization threshold: a person decides"],
  ["authorize", "Authorize", "cash_operations", "Authorized by Maya Okafor", "Payment prepared: $8,450.00, due Dec 12"],
  ["execute", "Execute", "system", "Paid $8,450.00 · ACH-20261201-0074", "Sending the ACH payment"],
  ["sync", "Sync", "client_relations", "Client notified; both dashboards and the audit trail are in sync", "Writing the client update"],
  ["learn", "Learn", "learning", "Rule proposed: Great Lakes over $2,500 books to 1500 Equipment", "Testing a rule against 14 past bills"],
];

const MONTH_END_CLOSE: StepDef[] = [
  ["kickoff", "Kick-off", "chief_of_staff", "Planned the November close and delegated 6 tasks", "Planning the close"],
  ["reconcile", "Reconcile", "accounting", "212 bank lines matched, 3 left to explain", "Matching the bank feed to the ledger"],
  ["explain", "Client input", "client_relations", "Maya Okafor explained 3 transactions", "3 transactions need an explanation"],
  ["adjust", "Adjust", "accounting", "4 adjusting entries proposed", "Categorizing the explained items"],
  ["review", "Review", "controller", "9 of 9 close checks pass; variance package ready", "Running close checks and variance analysis"],
  ["signoff", "Sign-off", "employee", "Signed off by Jordan Reyes", "The close package is ready to sign"],
  ["publish", "Publish", "client_relations", "Statements and the plain-English summary are published", "Publishing the statement package"],
  ["learn", "Learn", "learning", "No rule proposed", "Reviewing what the client explained"],
];

const stamp = (index: number, seconds = 0) => `2026-12-01T09:${String(12 + index * 3).padStart(2, "0")}:${String(seconds).padStart(2, "0")}-05:00`;

/** A workflow that has reached step `at` in the given state ("done" = every step finished). */
function rail(
  def: StepDef[],
  at: number,
  status: Exclude<StepStatus, "pending" | "skipped">,
  waitingOn: "employee" | "client" | null = null,
  overrides: Record<string, Partial<WorkflowStep>> = {},
): WorkflowStep[] {
  return def.map(([key, label, actor, doneSummary, activeSummary], i) => {
    const finished = status === "done" || i < at;
    const current = status !== "done" && i === at;
    return {
      key,
      label,
      actor,
      status: finished ? "done" : current ? status : "pending",
      started_at: finished || current ? stamp(i) : null,
      finished_at: finished ? stamp(i, 20) : null,
      summary: finished ? doneSummary : current ? activeSummary : null,
      waiting_on: current && (status === "waiting" || status === "blocked") ? waitingOn : null,
      ...overrides[key],
    };
  });
}

const RAILS = {
  billRunning: rail(BILL_TO_PAY, 2, "running"),
  billReview: rail(BILL_TO_PAY, 3, "waiting", "employee"),
  billAuthorize: rail(BILL_TO_PAY, 4, "waiting", "client"),
  billBlocked: rail(BILL_TO_PAY, 3, "blocked", "employee", {
    review: { summary: "Remit-to account ends 4471, the vendor file says 9026. Verify by phone." },
  }),
  billFailed: rail(BILL_TO_PAY, 5, "failed", null, { execute: { summary: "The bank declined the payment: daily ACH limit reached" } }),
  billDone: rail(BILL_TO_PAY, 0, "done"),
  billQueued: BILL_TO_PAY.map(
    ([key, label, actor]): WorkflowStep => ({ key, label, actor, status: "pending", started_at: null, finished_at: null, summary: null, waiting_on: null }),
  ),
  closeRunning: rail(MONTH_END_CLOSE, 1, "running"),
  closeClient: rail(MONTH_END_CLOSE, 2, "waiting", "client"),
  closeSignoff: rail(MONTH_END_CLOSE, 5, "waiting", "employee"),
  closeSkipped: rail(MONTH_END_CLOSE, 4, "running", null, {
    explain: { status: "skipped", summary: "No client input needed", finished_at: null },
  }),
  closeDone: rail(MONTH_END_CLOSE, 0, "done"),
} satisfies Record<string, WorkflowStep[]>;

const COMPACT_ROWS: { label: string; steps: WorkflowStep[]; viewer?: "client" | "employee" }[] = [
  { label: "Bill to Pay · queued", steps: RAILS.billQueued },
  { label: "Bill to Pay · a bot is working", steps: RAILS.billRunning },
  { label: "Bill to Pay · waiting on the employee", steps: RAILS.billReview, viewer: "employee" },
  { label: "Bill to Pay · waiting on the client", steps: RAILS.billAuthorize, viewer: "employee" },
  { label: "Bill to Pay · the client's own view", steps: RAILS.billAuthorize, viewer: "client" },
  { label: "Bill to Pay · blocked", steps: RAILS.billBlocked },
  { label: "Bill to Pay · failed", steps: RAILS.billFailed },
  { label: "Bill to Pay · done", steps: RAILS.billDone },
  { label: "Month-end Close · a bot is working", steps: RAILS.closeRunning },
  { label: "Month-end Close · waiting on the client", steps: RAILS.closeClient },
  { label: "Month-end Close · a step was skipped", steps: RAILS.closeSkipped },
  { label: "Month-end Close · waiting on sign-off", steps: RAILS.closeSignoff, viewer: "employee" },
  { label: "Month-end Close · done", steps: RAILS.closeDone },
];

// ───────────────────────────── activity ─────────────────────────────

/** When this page's script loaded in the browser. The feed below renders only after mount, so the server never uses it. */
const LOADED_AT = Date.now();
const ago = (seconds: number) => new Date(LOADED_AT - seconds * 1000).toISOString();
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

const KERRYTOWN = { client_id: "CL-001", client_name: "Kerrytown Coffee Roasters" };

const EVENTS: ActivityEvent[] = [
  {
    id: "EVT-000212",
    ts: ago(20),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "cash_operations",
    actor_label: "Cash Operations bot",
    kind: "payment",
    title: "Paid Great Lakes Restaurant Supply $8,450.00 (ACH-20261201-0074)",
    detail: "Authorized by Maya Okafor. Settles in one business day.",
    to_bot: null,
    tool: "execute_payment",
    verdict: null,
    evidence_refs: ["BILL-0081", "JE-00436"],
    client_visible: true,
  },
  {
    id: "EVT-000211",
    ts: ago(3 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "client",
    actor: "Maya Okafor",
    actor_label: "Maya Okafor",
    kind: "decision",
    title: "Maya Okafor authorized $8,450.00 to Great Lakes Restaurant Supply",
    detail: "",
    to_bot: null,
    tool: null,
    verdict: "C",
    evidence_refs: ["APR-0034"],
    client_visible: true,
  },
  {
    id: "EVT-000210",
    ts: ago(9 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "cash_operations",
    actor_label: "Cash Operations bot",
    kind: "approval",
    title: "Asked Maya Okafor to authorize $8,450.00",
    detail: "Due Dec 12. Cash after payment: $66,333.03.",
    to_bot: null,
    tool: "request_client_authorization",
    verdict: "C",
    evidence_refs: ["APR-0034", "BILL-0081"],
    client_visible: true,
  },
  {
    id: "EVT-000209",
    ts: ago(14 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "employee",
    actor: "Jordan Reyes",
    actor_label: "Jordan Reyes",
    kind: "decision",
    title: "Jordan Reyes corrected the entry to 1500 Equipment",
    detail: "The $8,450.00 is an espresso machine, capitalized under POL-B1.",
    to_bot: null,
    tool: null,
    verdict: "B",
    evidence_refs: ["APR-0033", "JE-00436"],
    client_visible: false,
  },
  {
    id: "EVT-000208",
    ts: ago(31 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "controller",
    actor_label: "Controller bot",
    kind: "guardrail",
    title: "Flagged for employee review",
    detail: "The bill is above the $2,500 capitalization threshold and no approved rule covers this vendor.",
    to_bot: null,
    tool: "review_proposal",
    verdict: "B",
    evidence_refs: ["BILL-0081", "JE-00435"],
    client_visible: false,
  },
  {
    id: "EVT-000207",
    ts: ago(33 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "accounting",
    actor_label: "Accounting bot",
    kind: "handoff",
    title: "Accounting handed off to Controller",
    detail: "Proposed 5030 Cafe Supplies & Food for $8,450.00.",
    to_bot: "controller",
    tool: null,
    verdict: null,
    evidence_refs: ["JE-00435"],
    client_visible: false,
  },
  {
    id: "EVT-000206",
    ts: ago(34 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "accounting",
    actor_label: "Accounting bot",
    kind: "tool_call",
    title: "Proposed a balanced entry: $8,450.00 to 5030 Cafe Supplies & Food",
    detail: "Debit 5030, credit 2000 Accounts Payable.",
    to_bot: null,
    tool: "propose_journal_entry",
    verdict: null,
    evidence_refs: ["JE-00435", "BILL-0081"],
    client_visible: false,
  },
  {
    id: "EVT-000205",
    ts: ago(36 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "document_intelligence",
    actor_label: "Document Intelligence bot",
    kind: "handoff",
    title: "Document Intelligence handed off to Accounting",
    detail: "Great Lakes Restaurant Supply - GL-88412 - $8,450.00",
    to_bot: "accounting",
    tool: null,
    verdict: null,
    evidence_refs: ["DOC-1014", "BILL-0081"],
    client_visible: false,
  },
  {
    id: "EVT-000204",
    ts: ago(37 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "document_intelligence",
    actor_label: "Document Intelligence bot",
    kind: "tool_call",
    title: "Extracted Great Lakes Restaurant Supply invoice GL-88412: $8,450.00",
    detail: "Confidence 96%.",
    to_bot: null,
    tool: "submit_extraction",
    verdict: null,
    evidence_refs: ["DOC-1014"],
    client_visible: true,
  },
  {
    id: "EVT-000203",
    ts: ago(38 * MINUTE),
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "client",
    actor: "Maya Okafor",
    actor_label: "Maya Okafor",
    kind: "upload",
    title: "Document uploaded: Great Lakes Restaurant Supply invoice GL-88412",
    detail: "Sent to Document Intelligence.",
    to_bot: null,
    tool: null,
    verdict: null,
    evidence_refs: ["DOC-1014"],
    client_visible: true,
  },
  {
    id: "EVT-000198",
    ts: ago(2 * HOUR + 10 * MINUTE),
    workflow_id: "WF-2032",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "controller",
    actor_label: "Controller bot",
    kind: "guardrail",
    title: "Blocked: bank details must be verified by a person",
    detail: "Packline Packaging invoice PK-2291 asks for payment to an account ending 4471. The vendor file says 9026.",
    to_bot: null,
    tool: "review_proposal",
    verdict: "D",
    evidence_refs: ["DOC-1013", "BILL-0080", "JE-00431", "TXN-00291", "APR-0032"],
    client_visible: false,
  },
  {
    id: "EVT-000154",
    ts: ago(16 * DAY),
    workflow_id: "WF-2029",
    client_id: "CL-002",
    client_name: "Huron Valley HVAC",
    actor_type: "system",
    actor: "system",
    actor_label: "Arbor Ledger",
    kind: "system",
    title: "Month-end close scheduled for November 2026",
    detail: "Starts by itself on Dec 1 at 6:00 AM.",
    to_bot: null,
    tool: null,
    verdict: null,
    evidence_refs: [],
    client_visible: false,
  },
];

/** Events that "arrive" when the button is pressed, to show the entrance of a live row. */
const ARRIVALS: Omit<ActivityEvent, "ts">[] = [
  {
    id: "EVT-000213",
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "client_relations",
    actor_label: "Client Relations bot",
    kind: "message",
    title: "Told Maya Okafor the Great Lakes bill is paid",
    detail: "Posted to the client thread.",
    to_bot: null,
    tool: "send_client_update",
    verdict: null,
    evidence_refs: ["BILL-0081"],
    client_visible: true,
  },
  {
    id: "EVT-000214",
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "client_relations",
    actor_label: "Client Relations bot",
    kind: "handoff",
    title: "Client Relations handed off to Learning & Optimization",
    detail: "One human correction to learn from.",
    to_bot: "learning",
    tool: null,
    verdict: null,
    evidence_refs: ["APR-0033"],
    client_visible: false,
  },
  {
    id: "EVT-000215",
    workflow_id: "WF-2031",
    ...KERRYTOWN,
    actor_type: "bot",
    actor: "learning",
    actor_label: "Learning & Optimization bot",
    kind: "learning",
    title: "Proposed a rule: Great Lakes bills of $2,500 or more book to 1500 Equipment",
    detail: "14 of 14 past bills pass. Waiting for an accountant to approve it.",
    to_bot: null,
    tool: "request_learning_approval",
    verdict: "B",
    evidence_refs: ["APR-0035"],
    client_visible: false,
  },
];

function LiveFeed() {
  const [extra, setExtra] = useState<ActivityEvent[]>([]);
  const [opened, setOpened] = useState<string | null>(null);
  // a fresh feed after "Reset", so the same events count as arrivals again
  const [run, setRun] = useState(0);
  const next = ARRIVALS[extra.length];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="secondary"
          disabled={!next}
          onClick={() => {
            if (next) setExtra((list) => [...list, { ...next, ts: new Date().toISOString() }]);
          }}
        >
          Add a live event
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={extra.length === 0}
          onClick={() => {
            setExtra([]);
            setRun((n) => n + 1);
          }}
        >
          Reset
        </Button>
        <p className="text-xs text-ink-3" role="status">
          {opened ? `onWorkflowClick("${opened}")` : "The ids here are buttons (onWorkflowClick)."}
        </p>
      </div>
      <ActivityFeed key={run} events={[...EVENTS.slice(0, 4), ...extra]} showClient onWorkflowClick={setOpened} />
    </div>
  );
}

// ───────────────────────────── the page ─────────────────────────────

export default function DomainAPage() {
  const mounted = useMounted();
  return (
    <div className="min-h-dvh">
      <ThemeScope theme="console" root className="border-b border-line bg-canvas px-4 py-5 sm:px-8">
        <p className="ui-label mb-1.5">
          <Link href="/design" className="underline-offset-4 hover:text-ink hover:underline">
            Arbor Ledger design system
          </Link>{" "}
          · domain components, part A
        </p>
        <h1 className="ui-title text-xl">Status, actors, money, the workflow rail and the activity timeline</h1>
        <p className="mt-2 max-w-3xl text-[0.8125rem] leading-5 text-ink-3">
          Everything here comes from <span className="ui-mono text-xs">@/components/domain</span>. Colour says one thing only: whose move it is.
        </p>
      </ThemeScope>

      {/* ── status ── */}
      <Bench title="StatusChip" note="A square marker plus words. No pill, no border, no fill. One status per row.">
        <div className="mb-6 flex flex-wrap gap-x-5 gap-y-2">
          {MEANINGS.map((m) => (
            <StatusText key={m.label} tone={m.tone} pulse={m.pulse}>
              {m.label}
            </StatusText>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 2xl:grid-cols-4">
          {STATUS_GRID.map((group) => (
            <div key={group.kind} className="min-w-0">
              <Label className="ui-mono">{group.kind}</Label>
              <ul className="space-y-1">
                {group.statuses.map((status) => (
                  <li key={status}>
                    <StatusChip kind={group.kind} status={status} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Bench>

      <Bench title="StatusChip in use" note="Reworded for the reader, boxed when it must stand out, and in a table next to mono ids and amounts.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <Label>viewer</Label>
            <dl className="space-y-1.5 text-xs text-ink-3">
              {(
                [
                  ["workflow", "awaiting_client"],
                  ["workflow", "awaiting_employee"],
                  ["workflow", "running"],
                  ["bill", "awaiting_authorization"],
                ] as [StatusKind, string][]
              ).map(([kind, status]) => (
                <div key={`${kind}-${status}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3">
                  <dt>
                    <StatusChip kind={kind} status={status} viewer="employee" />
                  </dt>
                  <dd>
                    <StatusChip kind={kind} status={status} viewer="client" />
                  </dd>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <dt>viewer=&quot;employee&quot;</dt>
                <dd>viewer=&quot;client&quot;</dd>
              </div>
            </dl>
          </div>
          <div>
            <Label>variant=&quot;tag&quot;</Label>
            <div className="flex flex-wrap gap-2">
              <StatusChip variant="tag" kind="workflow" status="running" />
              <StatusChip variant="tag" kind="workflow" status="awaiting_employee" />
              <StatusChip variant="tag" kind="workflow" status="awaiting_client" />
              <StatusChip variant="tag" kind="workflow" status="blocked" />
              <StatusChip variant="tag" kind="workflow" status="completed" />
            </div>
            <Label className="mt-5">Unknown status, free words, the marker alone</Label>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <StatusChip kind="workflow" status="on_hold_by_vendor" />
              <StatusText tone="amber">3 need review</StatusText>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
                <Marker tone="blue" /> <Marker tone="rose" /> <Marker tone="teal" pulse /> Marker
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-accent-fg">
                <PulseDot /> PulseDot
              </span>
            </div>
          </div>
        </div>

        <Card padded={false} className="mt-6">
          <Table>
            <THead>
              <Tr>
                <Th>Id</Th>
                <Th>Workflow</Th>
                <Th>Status</Th>
                <Th>Driver</Th>
                <Th numeric>Amount</Th>
                <Th numeric>vs. last bill</Th>
              </Tr>
            </THead>
            <TBody>
              {OPEN_WORK.map((wf) => (
                <Tr key={wf.id}>
                  <Td className="ui-mono whitespace-nowrap text-xs text-ink-3">{wf.id}</Td>
                  <Td className="whitespace-nowrap font-medium text-ink">{wf.title}</Td>
                  <Td>
                    <StatusChip kind="workflow" status={wf.status} viewer="employee" />
                  </Td>
                  <Td>
                    <DriverBadge driver={wf.driver} label={wf.driverLabel} />
                  </Td>
                  <Td numeric>
                    <Money value={wf.amount} />
                  </Td>
                  <Td numeric>{wf.amount !== null ? <Delta current={wf.amount} prior={wf.prior} invert /> : <Delta current={0} prior={null} />}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      </Bench>

      {/* ── guardrails, health, driver, AI mode ── */}
      <Bench title="Guardrail class, health, driver, AI mode" note="The same grammar: a small mark, then plain words.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <Label>GuardrailBadge</Label>
            <ul className="space-y-1.5">
              {CLASSES.map((klass) => (
                <li key={klass}>
                  <GuardrailBadge klass={klass} />
                </li>
              ))}
            </ul>
            <Label className="mt-5">compact</Label>
            <div className="flex items-center gap-2">
              {CLASSES.map((klass) => (
                <GuardrailBadge key={klass} klass={klass} compact />
              ))}
              <span className="ml-2 text-xs text-ink-3">the label is the tooltip</span>
            </div>
          </div>
          <div>
            <Label>HealthChip</Label>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {HEALTHS.map((health) => (
                <HealthChip key={health} health={health} />
              ))}
            </div>
            <Label className="mt-5">DriverBadge</Label>
            <div className="flex flex-wrap items-center gap-2">
              {DRIVERS.map((d) => (
                <DriverBadge key={d.driver} driver={d.driver} label={d.label} />
              ))}
            </div>
            <Label className="mt-5">AiModeBadge</Label>
            <ul className="space-y-1.5">
              {AI_MODES.map((ai) => (
                <li key={ai.driver}>
                  <AiModeBadge ai={ai} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Bench>

      {/* ── actors ── */}
      <Bench
        wide
        title="BotAvatar"
        note="A bot is a numbered tile. What it is doing shows on the tile, never as a hue of its own. Sizes xs 16, sm 20, md 28, lg 40."
      >
        <div className="overflow-x-auto">
          <div className="grid min-w-[58rem] grid-cols-[13rem_repeat(5,minmax(0,1fr))] items-center gap-x-4 gap-y-3.5">
            <span />
            {STATES.map((s) => (
              <div key={s.state} className="pb-1">
                <p className="text-[0.8125rem] font-medium text-ink">{s.label}</p>
                <p className="text-xs text-ink-3">{s.meaning}</p>
              </div>
            ))}
            {BOT_ORDER.map((id) => (
              <div key={id} className="contents">
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-medium text-ink">{BOTS[id].name}</p>
                  <p className="truncate text-xs text-ink-3">{BOTS[id].role}</p>
                </div>
                {STATES.map((s) => (
                  <div key={s.state} className="flex items-center gap-3">
                    {SIZES.map((size) => (
                      <BotAvatar key={size} bot={id} size={size} state={s.state} />
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Bench>

      <Bench title="People, the system, BotChip, ActorChip" note="A person is initials in a circle, so a person never looks like a bot. The system is a cog on a tile.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <Label>People and the system</Label>
            <ul className="space-y-2.5">
              {PEOPLE.map((p) => (
                <li key={p.name} className="flex items-center gap-3">
                  <span className="flex w-36 shrink-0 items-center gap-2.5">
                    {SIZES.map((size) => (
                      <BotAvatar key={size} bot={p.name} size={size} actorType={p.type} />
                    ))}
                  </span>
                  <span className="min-w-0 truncate text-xs text-ink-3">
                    <span className="text-ink-2">{p.name}</span> · {p.note}
                  </span>
                </li>
              ))}
            </ul>
            <Label className="mt-5">A person who is waited on, a paused seat</Label>
            <div className="flex items-center gap-4">
              <BotAvatar bot="Jordan Reyes" actorType="employee" size="md" state="waiting" />
              <BotAvatar bot="Maya Okafor" actorType="client" size="md" state="blocked" />
              <BotAvatar bot="Priya Shah" actorType="employee" size="md" state="paused" />
              <BotAvatar bot="system" size="md" state="paused" />
            </div>
          </div>
          <div>
            <Label>BotChip</Label>
            <ul className="space-y-1.5">
              {BOT_ORDER.map((id, i) => (
                <li key={id}>
                  <BotChip bot={id} showRole state={i === 2 ? "working" : i === 3 ? "waiting" : i === 5 ? "blocked" : i === 6 ? "paused" : undefined} />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              <BotChip bot="accounting" size="sm" />
              <BotChip bot="accounting" size="md" state="working" />
              <BotChip bot="accounting" size="lg" />
            </div>
            <Label className="mt-5">ActorChip</Label>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <ActorChip actor="controller" />
              <ActorChip actor="Jordan Reyes" actorType="employee" />
              <ActorChip actor="Maya Okafor" actorType="client" />
              <ActorChip actor="employee" />
              <ActorChip actor="client" />
              <ActorChip actor="system" />
              <ActorChip actor="cash_operations" label="Requested by Cash Operations" />
              <ActorChip actor="Jordan Reyes" actorType="employee" size="md" />
            </div>
            <Label className="mt-5">actorColor()</Label>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-ink-3">
              {(
                [
                  ["accounting", undefined],
                  ["Jordan Reyes", "employee"],
                  ["Maya Okafor", "client"],
                  ["system", undefined],
                  ["Sam Whitaker", undefined],
                ] as const
              ).map(([actor, type]) => (
                <li key={actor} className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-3 w-0.5 rounded-full" style={{ backgroundColor: actorColor(actor, type) }} />
                  <span className="truncate">{actor}</span>
                  <span className="ui-mono truncate text-[0.6875rem]">{actorColor(actor, type)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Bench>

      {/* ── money ── */}
      <Bench title="Money and Delta" note="Money keeps the surrounding typeface with tabular digits; a table cell makes it mono. Delta is coloured only by whether it is good news.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <Label>Money</Label>
            <dl className="space-y-1.5 text-sm text-ink-2">
              {(
                [
                  ["Plain", <Money key="a" value={8450} />],
                  ["Negative", <Money key="b" value={-1136.5} />],
                  ["compact", <Money key="c" value={74783.03} compact />],
                  ["colored, in", <Money key="d" value={13213.51} colored />],
                  ["colored, out", <Money key="e" value={-4024} colored />],
                  ["colored, zero", <Money key="f" value={0} colored />],
                  ["Missing", <Money key="g" value={null} />],
                ] as [string, ReactNode][]
              ).map(([label, node]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line pb-1.5">
                  <dt className="text-xs text-ink-3">{label}</dt>
                  <dd>{node}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm leading-6 text-ink-2">
              You have <Money value={74783.03} className="font-medium text-ink" /> in the bank, and bills worth{" "}
              <Money value={25400} className="font-medium text-ink" /> are due this week.
            </p>
          </div>
          <div>
            <Label>Delta</Label>
            <dl className="space-y-1.5">
              {(
                [
                  ["Revenue, up is good", <Delta key="a" current={81600} prior={79400} label="vs Oct" />],
                  ["Costs, up is bad (invert)", <Delta key="b" current={19950} prior={15240} invert label="vs Oct" />],
                  ["kind money", <Delta key="c" current={74783.03} prior={67186.9} kind="money" />],
                  ["kind points", <Delta key="d" current={0.57} prior={0.62} kind="points" />],
                  ["No change", <Delta key="e" current={4024} prior={4024} />],
                  ["Prior is zero", <Delta key="f" current={1200} prior={0} />],
                  ["No prior", <Delta key="g" current={1200} prior={null} />],
                ] as [string, ReactNode][]
              ).map(([label, node]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line pb-1.5">
                  <dt className="text-xs text-ink-3">{label}</dt>
                  <dd>{node}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Bench>

      {/* ── workflow rail ── */}
      <Bench
        wide
        title="WorkflowStepper, full"
        note="Horizontal when its container is at least 48rem wide. The hairline is solid where the work has been, and carries a light into the step a bot is working on."
      >
        {mounted ? (
          <div className="space-y-9">
            <div>
              <Label>Bill to Pay · a bot is working</Label>
              <WorkflowStepper steps={RAILS.billRunning} viewer="employee" />
            </div>
            <div>
              <Label>Month-end Close · waiting on the employee who is reading (viewer=&quot;employee&quot;)</Label>
              <WorkflowStepper steps={RAILS.closeSignoff} viewer="employee" />
            </div>
            <div>
              <Label>Bill to Pay · waiting on the client, as the client sees it (viewer=&quot;client&quot;)</Label>
              <WorkflowStepper steps={RAILS.billAuthorize} viewer="client" />
            </div>
            <div>
              <Label>Bill to Pay · blocked</Label>
              <WorkflowStepper steps={RAILS.billBlocked} />
            </div>
            <div>
              <Label>Month-end Close · done</Label>
              <WorkflowStepper steps={RAILS.closeDone} />
            </div>
          </div>
        ) : null}
      </Bench>

      <Bench title="WorkflowStepper, vertical and compact" note="The same rail in a narrow container (a drawer, a card), and the one-line form for lists and tables.">
        {mounted ? (
          <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
            <div>
              <Label>Month-end Close · waiting on the client</Label>
              <WorkflowStepper steps={RAILS.closeClient} viewer="employee" />
            </div>
            <div>
              <Label>Bill to Pay · a bot is working</Label>
              <WorkflowStepper steps={RAILS.billRunning} />
            </div>
            <div>
              <Label>Month-end Close · a skipped step</Label>
              <WorkflowStepper steps={RAILS.closeSkipped} />
            </div>
            <div>
              <Label>Bill to Pay · failed</Label>
              <WorkflowStepper steps={RAILS.billFailed} />
            </div>
            <div className="sm:col-span-2">
              <Label>compact</Label>
              <ul className="divide-y divide-line border-y border-line">
                {COMPACT_ROWS.map((row) => (
                  <li key={row.label} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2">
                    <span className="text-xs text-ink-3">{row.label}</span>
                    <WorkflowStepper steps={row.steps} compact viewer={row.viewer} />
                  </li>
                ))}
                <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2">
                  <span className="text-xs text-ink-3">No steps</span>
                  <WorkflowStepper steps={[]} compact />
                </li>
              </ul>
            </div>
          </div>
        ) : null}
      </Bench>

      {/* ── activity ── */}
      <Bench title="ActivityFeed" note="A timeline: when, a thin rail with a node, who, one sentence, one quiet line. A node takes a colour only where a person had to decide or work was blocked.">
        {mounted ? <ActivityFeed events={EVENTS} showClient linkWorkflows="employee" /> : null}
      </Bench>

      <Bench title="ActivityFeed, compact and live" note="compact for side columns and cards; a row that arrives while the feed is on screen grows in, the first list never animates.">
        {mounted ? (
          <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
            <div>
              <Label>compact · limit 8 · linkWorkflows=&quot;client&quot;</Label>
              <ActivityFeed events={EVENTS} compact limit={8} showClient linkWorkflows="client" />
            </div>
            <div>
              <Label>Live · onWorkflowClick</Label>
              <LiveFeed />
              <Label className="mt-7">Empty</Label>
              <ActivityFeed events={[]} emptyText="Nothing has been logged for this document yet." />
            </div>
          </div>
        ) : null}
      </Bench>

      {/* ── nesting ── */}
      <section>
        <ThemeScope theme="console" className="bg-canvas px-4 py-7 sm:px-8">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line pb-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-ink">A light scope inside the dark one</h2>
            <p className="max-w-[34rem] text-xs leading-5 text-ink-3">&quot;Preview client view&quot; renders the client&apos;s page in the light theme inside the employee portal.</p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <div className="space-y-3">
              <StatusChip kind="workflow" status="awaiting_client" viewer="employee" />
              <div>
                <BotChip bot="cash_operations" showRole state="waiting" />
              </div>
              <WorkflowStepper steps={RAILS.billAuthorize} compact viewer="employee" />
              <p className="text-xs leading-5 text-ink-3">{statusInfo("workflow", "awaiting_client", "employee").label} is what the accountant reads. The client reads the panel on the right.</p>
            </div>
            <ThemeScope theme="paper" className="rounded-[var(--r-card)] border border-line bg-canvas p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BotAvatar bot="Maya Okafor" actorType="client" size="md" />
                  <div>
                    <p className="text-sm font-medium text-ink">Great Lakes Restaurant Supply</p>
                    <p className="text-xs text-ink-3">
                      Invoice GL-88412 · <Money value={8450} />
                    </p>
                  </div>
                </div>
                <StatusChip kind="workflow" status="awaiting_client" viewer="client" />
              </div>
              {mounted ? (
                <>
                  <WorkflowStepper steps={RAILS.billAuthorize} viewer="client" />
                  <div className="mt-5 border-t border-line pt-4">
                    <ActivityFeed events={EVENTS.slice(2, 5)} compact />
                  </div>
                </>
              ) : null}
            </ThemeScope>
          </div>
        </ThemeScope>
      </section>
    </div>
  );
}
