/**
 * API CONTRACT - the single source of truth shared by the FastAPI control plane and both portals.
 * Every shape here is exactly what the backend returns. Do not invent fields.
 * Money is a plain number in USD. Dates are ISO strings ("2026-11-30" or full timestamps).
 */

// ───────────────────────────── identity ─────────────────────────────
export type Role = "client" | "employee";
export type Portal = "client" | "employee";
export type BotId =
  | "chief_of_staff"
  | "client_relations"
  | "document_intelligence"
  | "accounting"
  | "cash_operations"
  | "controller"
  | "learning";
/** A automate · B employee review · C client authorize · D block / escalate */
export type GuardrailClass = "A" | "B" | "C" | "D";
/** native = Grok Bot routine webhook · api = in-app Grok API orchestration · sim = deterministic offline */
export type Driver = "native" | "api" | "sim";
export type Health = "good" | "watch" | "at_risk";
export type CloseStatus = "open" | "in_progress" | "awaiting_signoff" | "closed";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  client_id: string | null;
  initials: string;
  phone: string | null;
}

export interface AiMode {
  driver: Driver;
  label: string;
  grok_api: boolean;
  native_bot: boolean;
  routines_ready?: boolean;
  model: string;
}

export interface Meta {
  hosted_demo?: boolean;
  firm_name: string;
  tagline: string;
  today: string;
  period: string;
  period_label: string;
  ai: AiMode;
  demo_users: User[];
  system_paused: boolean;
  /**
   * The demo clock's date ("2026-11-30"). When it is set, "now" everywhere is this date plus the real local time of
   * day (lib/format.ts `demoNow`). Absent on an older backend: the real clock is used.
   */
  demo_today?: string | null;
  /** the backend's current demo-clock timestamp (ISO) */
  now?: string | null;
}

export interface Session {
  token: string;
  user: User;
  client: Client | null;
}

export interface SetupStep {
  key: string;
  label: string;
  done: boolean;
  link: string;
}

export interface Client {
  id: string;
  name: string;
  industry: string;
  city: string;
  owner_name: string;
  owner_email: string;
  phone: string;
  engagement: string[];
  controller_id: string;
  controller_name: string;
  controller_email: string;
  controller_phone: string;
  controller_title: string;
  monthly_fee: number;
  onboarded_at: string;
  status: "active" | "onboarding";
  health: Health;
  fiscal_year_end: string;
  setup: SetupStep[];
}

export interface Connection {
  id: string;
  client_id: string;
  kind: "bank" | "card" | "payroll" | "pos" | "billing";
  provider: string;
  label: string;
  status: "connected" | "disconnected" | "needs_attention";
  last_sync: string | null;
}

// ───────────────────────────── ledger & finance ─────────────────────────────
export type AccountType = "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";

export interface Account {
  code: string;
  name: string;
  type: AccountType;
  normal: "debit" | "credit";
  description: string | null;
}

export interface JournalLine {
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  memo: string | null;
}

export type EntryStatus = "proposed" | "posted" | "rejected" | "superseded";

export interface JournalEntry {
  id: string;
  client_id: string;
  date: string;
  period: string;
  memo: string;
  lines: JournalLine[];
  status: EntryStatus;
  /** document | bank_txn | adjustment | payment | payroll | invoice | seed */
  source_type: string;
  source_id: string | null;
  workflow_id: string | null;
  /** bot id or person name */
  created_by: string;
  approved_by: string | null;
  policy_version: string | null;
  rule_id: string | null;
  created_at: string;
  posted_at: string | null;
  /** sum of debits */
  total: number;
}

export interface BankTxn {
  id: string;
  client_id: string;
  date: string;
  period: string;
  description: string;
  /** negative = money out */
  amount: number;
  account: string;
  status: "matched" | "unmatched" | "needs_explanation" | "categorized";
  matched_entry_id: string | null;
  suggested_account: string | null;
  explanation: string | null;
  source: string;
}

export type BillStatus =
  | "processing"
  | "in_review"
  | "awaiting_authorization"
  | "approved"
  | "paid"
  | "blocked"
  | "rejected";

export interface Bill {
  id: string;
  client_id: string;
  vendor_id: string | null;
  vendor_name: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  amount: number;
  currency: string;
  description: string;
  category_code: string | null;
  category_name: string | null;
  status: BillStatus;
  document_id: string | null;
  workflow_id: string | null;
  entry_id: string | null;
  payment_entry_id: string | null;
  paid_at: string | null;
  payment_ref: string | null;
  payment_method: string | null;
  days_until_due: number;
}

export interface Invoice {
  id: string;
  client_id: string;
  customer_id: string;
  customer_name: string;
  number: string;
  issue_date: string;
  due_date: string;
  amount: number;
  balance: number;
  status: "open" | "overdue" | "paid";
  last_reminder_at: string | null;
  days_overdue: number;
}

export interface Vendor {
  id: string;
  client_id: string;
  name: string;
  category_hint: string | null;
  default_account: string | null;
  bank_last4: string | null;
  bank_verified: boolean;
  w9_on_file: boolean;
  payment_terms: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface ReportLine {
  code: string;
  name: string;
  amount: number;
  prior: number | null;
}

export interface PnLTotals {
  total_revenue: number;
  total_cogs: number;
  gross_profit: number;
  gross_margin: number;
  total_expenses: number;
  net_income: number;
}

export interface PnL extends PnLTotals {
  client_id: string;
  period: string;
  label: string;
  revenue: ReportLine[];
  cogs: ReportLine[];
  expenses: ReportLine[];
  prior_period: string | null;
  prior: PnLTotals | null;
}

export interface BalanceSheet {
  client_id: string;
  as_of: string;
  assets: ReportLine[];
  liabilities: ReportLine[];
  equity: ReportLine[];
  total_assets: number;
  total_liabilities: number;
  total_equity: number;
  balanced: boolean;
}

export interface CashFlow {
  client_id: string;
  period: string;
  label: string;
  opening_cash: number;
  closing_cash: number;
  net_change: number;
  inflows: ReportLine[];
  outflows: ReportLine[];
}

export interface TrialBalance {
  client_id: string;
  as_of: string;
  rows: { code: string; name: string; type: AccountType; debit: number; credit: number }[];
  total_debit: number;
  total_credit: number;
  balanced: boolean;
}

export interface AgingBucket {
  label: string;
  amount: number;
  count: number;
}

export interface MonthPoint {
  period: string;
  label: string;
  revenue: number;
  cogs: number;
  expenses: number;
  net_income: number;
  cash_end: number;
  gross_margin: number;
}

export interface FinancialOverview {
  client_id: string;
  as_of: string;
  period: string;
  period_label: string;
  cash: number;
  cash_change_30d: number;
  revenue_mtd: number;
  revenue_prior: number;
  net_income_mtd: number;
  net_income_prior: number;
  gross_margin: number;
  gross_margin_prior: number;
  ar_open: number;
  ar_overdue: number;
  ap_open: number;
  ap_due_7d: number;
  runway_months: number | null;
  monthly: MonthPoint[];
  /** plain-English bullets written for a business owner */
  plain_english: string[];
  close_status: CloseStatus;
  last_closed_period: string | null;
}

export interface PeriodInfo {
  period: string;
  label: string;
  status: CloseStatus;
}

export interface LedgerRow {
  entry_id: string;
  date: string;
  memo: string;
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  /** signed so that positive increases the account's normal balance */
  amount: number;
  status: EntryStatus;
  source_type: string;
  source_id: string | null;
  document_id: string | null;
  created_by: string;
  approved_by: string | null;
}

export interface ArView {
  aging: AgingBucket[];
  total: number;
  overdue: number;
  invoices: Invoice[];
}

export interface ApView {
  aging: AgingBucket[];
  total: number;
  due_7d: number;
  bills: Bill[];
}

// ───────────────────────────── documents ─────────────────────────────
export type DocStatus =
  | "received"
  | "extracting"
  | "extracted"
  /** an accountant looks at it: an unusual bill, or an upload that is not a readable bill */
  | "needs_review"
  | "processed"
  /** the bill waits on the client's payment authorization */
  | "awaiting_authorization"
  | "paid"
  | "blocked"
  | "duplicate"
  /** the client declined the payment, or the firm rejected the entry or the workflow */
  | "rejected";

export interface ExtractionLine {
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number;
}

export interface Extraction {
  vendor_name: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  subtotal: number | null;
  tax: number | null;
  total: number;
  currency: string;
  line_items: ExtractionLine[];
  payment_terms: string | null;
  remit_to_bank_last4: string | null;
  summary: string;
  /** 0..1 */
  confidence: number;
  field_confidence: Record<string, number>;
  /** field -> the exact snippet of source text it came from */
  source_snippets: Record<string, string>;
  /** the document text tried to give instructions to the AI; it was treated as data */
  injection_detected: boolean;
  duplicate_of: string | null;
  vendor_id: string | null;
  vendor_known: boolean;
}

export interface Doc {
  id: string;
  client_id: string;
  filename: string;
  mime: string;
  size: number;
  uploaded_by: string;
  uploaded_at: string;
  kind: "invoice" | "receipt" | "statement" | "other" | "unknown";
  status: DocStatus;
  extracted: Extraction | null;
  workflow_id: string | null;
  flags: string[];
  /** path relative to the API base; build a browsable URL with fileUrl(portal, doc.id) */
  url: string;
  sample_id: string | null;
}

export interface SampleDoc {
  id: string;
  title: string;
  description: string;
  filename: string;
  vendor: string;
  amount: number;
  /** what this sample demonstrates, e.g. "Controller flags it, you correct it, a rule is learned" */
  scenario: string;
}

// ───────────────────────────── workflows ─────────────────────────────
export type WorkflowType = "ap_invoice" | "month_end_close";
export type WorkflowStatus =
  | "queued"
  | "running"
  | "awaiting_employee"
  | "awaiting_client"
  | "blocked"
  | "paused"
  | "completed"
  | "failed"
  | "rejected"
  | "cancelled";
/** `rejected` / `cancelled`: the step where a person stopped the workflow (failed is kept for real failures) */
export type StepStatus = "pending" | "running" | "waiting" | "done" | "skipped" | "failed" | "blocked" | "rejected" | "cancelled";
export type Actor = BotId | "employee" | "client" | "system";

export interface WorkflowStep {
  key: string;
  label: string;
  actor: Actor;
  status: StepStatus;
  started_at: string | null;
  finished_at: string | null;
  summary: string | null;
  waiting_on: "employee" | "client" | null;
}

export interface Workflow {
  id: string;
  type: WorkflowType;
  type_label: string;
  client_id: string;
  client_name: string;
  title: string;
  status: WorkflowStatus;
  status_label: string;
  stage: string;
  stage_label: string;
  steps: WorkflowStep[];
  created_at: string;
  updated_at: string;
  created_by: string;
  subject_type: "document" | "close";
  subject_id: string | null;
  amount: number | null;
  risk: "low" | "medium" | "high";
  driver: Driver;
  driver_label: string;
  waiting_on: "employee" | "client" | null;
  pending_approval_id: string | null;
  error: string | null;
  /** 0..1 */
  progress: number;
}

export type TaskStatus =
  | "queued"
  | "running"
  | "awaiting_employee"
  | "awaiting_client"
  | "validated"
  | "executed"
  | "completed"
  | "failed"
  | "blocked";

export interface Task {
  id: string;
  workflow_id: string;
  client_id: string;
  client_name: string;
  bot: BotId;
  stage: string;
  title: string;
  status: TaskStatus;
  parent_task_id: string | null;
  attempts: number;
  lease_expires_at: string | null;
  created_at: string;
  updated_at: string;
  result_summary: string | null;
  instruction: string | null;
}

export type EventKind =
  | "handoff"
  | "tool_call"
  | "guardrail"
  | "approval"
  | "decision"
  | "webhook"
  | "message"
  | "learning"
  | "system"
  | "upload"
  | "payment"
  | "status";

/** One row of the audit trail / bot handoff feed. */
export interface ActivityEvent {
  id: string;
  ts: string;
  workflow_id: string | null;
  client_id: string | null;
  client_name: string | null;
  actor_type: "bot" | "employee" | "client" | "system";
  /** BotId for bots, a person's name otherwise */
  actor: string;
  actor_label: string;
  kind: EventKind;
  title: string;
  detail: string;
  to_bot: BotId | null;
  tool: string | null;
  verdict: GuardrailClass | null;
  evidence_refs: string[];
  client_visible: boolean;
  /** the client's wording of a client-visible event (second person); `title` is always the firm's voice */
  client_title?: string | null;
  /** whose move it is after this event */
  waiting_on?: WaitingOn | null;
}

/** Whose move it is after an event: the bots, the firm's employee, the client, or nobody because it is blocked. */
export type WaitingOn = "bots" | "employee" | "client" | "blocked";

// ───────────────────────────── approvals (decision packages) ─────────────────────────────
export type ApprovalKind =
  | "journal_entry_review"
  | "payment_authorization"
  | "bank_change_verification"
  | "transaction_explanation"
  | "close_signoff"
  | "learning_rule"
  | "missing_document";
export type ApprovalStatus = "pending" | "approved" | "corrected" | "rejected" | "returned" | "superseded";
export type Decision = "approve" | "correct" | "reject" | "return";

export interface Evidence {
  type: "document" | "journal_entry" | "bank_txn" | "rule" | "report" | "note" | "vendor" | "bill";
  id: string | null;
  label: string;
  detail: string | null;
}

export interface ProposedAction {
  type: string;
  description: string;
  payload: Record<string, unknown>;
  /** approvals are bound to this hash; if the action changes it must be re-approved */
  hash: string;
}

export interface ApprovalOption {
  id: string;
  label: string;
  account_code: string | null;
}

export interface Approval {
  id: string;
  workflow_id: string | null;
  client_id: string;
  client_name: string;
  kind: ApprovalKind;
  audience: "employee" | "client";
  title: string;
  summary: string;
  recommendation: string;
  impact: string;
  /** policy reference shown to the human, e.g. "POL-B1 Capitalization threshold ($2,500)" */
  policy: string;
  guardrail_class: GuardrailClass;
  status: ApprovalStatus;
  requested_by: string;
  requested_by_label: string;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  evidence: Evidence[];
  action: ProposedAction;
  action_version: number;
  options: ApprovalOption[];
  amount: number | null;
  due_date: string | null;
  stage: string | null;
  document_id: string | null;
  entry_id: string | null;
  bill_id: string | null;
  txn_id: string | null;
  rule_id: string | null;
  allowed_decisions: Decision[];
}

export interface DecisionInput {
  decision: Decision;
  note?: string;
  /** decision = "correct": re-code the proposed entry to a different account */
  correction?: { account_code?: string; memo?: string };
  /** transaction_explanation: which quick option the client picked */
  option_id?: string;
  /** transaction_explanation: free-text explanation */
  explanation?: string;
}

/** Client To-do row: the approval plus what it refers to. */
export interface TodoItem {
  approval: Approval;
  bill: Bill | null;
  document: Doc | null;
  txn: BankTxn | null;
  /** plain-English "how we booked it", e.g. "Equipment (asset) - depreciated over 5 years" */
  booked_as: string | null;
}

// ───────────────────────────── month-end close ─────────────────────────────
export interface CloseCheck {
  key: string;
  label: string;
  status: "pass" | "warn" | "fail" | "pending";
  detail: string;
}

export interface CloseException {
  id: string;
  kind: "unmatched_txn" | "duplicate" | "variance" | "missing_doc" | "explanation";
  title: string;
  detail: string;
  amount: number | null;
  status: "open" | "resolved";
  resolution: string | null;
  ref_id: string | null;
}

export interface VarianceRow {
  code: string;
  name: string;
  current: number;
  prior: number;
  change: number;
  change_pct: number | null;
  flagged: boolean;
  comment: string | null;
}

export interface Reconciliation {
  bank_balance: number;
  book_balance: number;
  difference: number;
  matched: number;
  unmatched: number;
  auto_categorized: number;
}

export interface ClosePackage {
  pnl: PnL;
  balance_sheet: BalanceSheet;
  cash_flow: CashFlow;
}

export interface ClosePeriod {
  id: string;
  client_id: string;
  client_name: string;
  period: string;
  label: string;
  status: CloseStatus;
  workflow_id: string | null;
  checklist: CloseCheck[];
  exceptions: CloseException[];
  variances: VarianceRow[];
  adjusting_entry_ids: string[];
  reconciliation: Reconciliation | null;
  signed_off_by: string | null;
  signed_off_at: string | null;
  /** plain-English bullets for the business owner */
  commentary: string[] | null;
  package: ClosePackage | null;
  published_at: string | null;
}

// ───────────────────────────── AI workforce ─────────────────────────────
export interface Bot {
  id: BotId;
  /** "01".."07" */
  number: string;
  name: string;
  role: string;
  /** e.g. "Hands evidence to Accounting" */
  tagline: string;
  description: string;
  status: "idle" | "working" | "paused";
  paused: boolean;
  queue_depth: number;
  current_task: Task | null;
  completed_today: number;
  completed_total: number;
  avg_seconds: number | null;
  last_activity_at: string | null;
  tools: string[];
  /** hex color used for this bot everywhere */
  color: string;
}

export interface ToolSpec {
  name: string;
  /** Context & intake | Accounting & reports | Cash & billing | Communications | Workflow & learning */
  group: string;
  description: string;
  /** e.g. "A", "A or B by policy", "C", "D" */
  guardrail: string;
  bots: BotId[];
  parameters: Record<string, unknown>;
}

export interface BotDetail {
  bot: Bot;
  /** the bot template (markdown) - identical to the Grok Bot instructions */
  template: string;
  tools: ToolSpec[];
  queue: Task[];
  recent: Task[];
  events: ActivityEvent[];
}

export interface WebhookDelivery {
  id: string;
  ts: string;
  direction: "outbound" | "inbound";
  event: string;
  target: string;
  status_code: number | null;
  ok: boolean;
  latency_ms: number | null;
  workflow_id: string | null;
  detail: string;
  driver: string | null;
}

// ───────────────────────────── knowledge & learning ─────────────────────────────
export interface RuleCondition {
  source: "bill" | "bank_txn";
  vendor_name: string | null;
  description_contains: string | null;
  min_amount: number | null;
  max_amount: number | null;
}

export interface RuleAction {
  account_code: string;
  account_name: string;
  treatment: "expense" | "capitalize" | "cogs" | "revenue" | "other";
  /** true = bots may apply this without employee review (class A) */
  auto_validate: boolean;
}

export interface TestCase {
  id: string;
  description: string;
  kind: "regression" | "held_out";
  expected: string;
  actual: string;
  passed: boolean;
}

export interface TestRun {
  ran_at: string;
  total: number;
  passed: number;
  failed: number;
  cases: TestCase[];
}

export interface RuleHistory {
  version: number;
  status: string;
  at: string;
  by: string;
  note: string;
}

export type RuleStatus = "proposed" | "approved" | "published" | "rejected" | "rolled_back";

export interface Rule {
  id: string;
  scope: "client" | "firm";
  client_id: string | null;
  client_name: string | null;
  title: string;
  description: string;
  condition: RuleCondition;
  action: RuleAction;
  status: RuleStatus;
  version: number;
  feedback_id: string | null;
  proposed_by: string;
  approved_by: string | null;
  created_at: string;
  published_at: string | null;
  times_applied: number;
  test_results: TestRun | null;
  history: RuleHistory[];
  workflow_id: string | null;
  pending_approval_id: string | null;
}

export interface Feedback {
  id: string;
  workflow_id: string | null;
  client_id: string;
  client_name: string;
  kind: "correction" | "confirmation" | "rejection" | "client_preference" | "explanation";
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  by: string;
  at: string;
  status: "captured" | "proposed" | "published" | "dismissed";
  rule_id: string | null;
}

export interface Policy {
  id: string;
  code: string;
  title: string;
  klass: GuardrailClass;
  description: string;
  threshold: number | null;
  /** "usd" | "confidence" | null */
  unit: string | null;
  enabled: boolean;
}

export interface Skill {
  id: string;
  bot: BotId;
  name: string;
  description: string;
  version: string;
  tools: string[];
}

export interface KnowledgeMetrics {
  /** share of bot proposals humans approved unchanged, 0..1 */
  acceptance_rate: number;
  /** share of work completed with no human touch, 0..1 */
  auto_rate: number;
  corrections_30d: number;
  rules_published: number;
  rules_proposed: number;
  avg_review_seconds: number;
  missed_exceptions: number;
  hours_saved_30d: number;
  weekly: { label: string; acceptance: number; auto: number }[];
}

export interface Knowledge {
  rules: Rule[];
  feedback: Feedback[];
  policies: Policy[];
  skills: Skill[];
  metrics: KnowledgeMetrics;
}

export interface MemoryNote {
  id: string;
  client_id: string;
  kind: "preference" | "policy" | "context";
  note: string;
  created_by: string;
  created_at: string;
}

// ───────────────────────────── communications ─────────────────────────────
export interface Message {
  id: string;
  client_id: string;
  client_name: string;
  from_type: "client" | "employee" | "bot";
  from_name: string;
  body: string;
  at: string;
  workflow_id: string | null;
  kind: "message" | "status" | "request" | "summary";
}

export interface MessageThread {
  client: Client;
  messages: Message[];
  unread: number;
}

export interface MeetingSlot {
  start: string;
  end: string;
  label: string;
}

export interface Meeting {
  id: string;
  client_id: string;
  client_name: string;
  title: string;
  start: string;
  end: string;
  with_name: string;
  status: "booked" | "cancelled";
  topic: string | null;
  /** path relative to the API base; build with icsUrl(portal, meeting.id) */
  ics_url: string;
}

export interface FirmInvoice {
  id: string;
  client_id: string;
  period: string;
  description: string;
  amount: number;
  status: "due" | "paid";
  due_date: string;
  paid_at: string | null;
}

export interface BusinessChange {
  id: string;
  client_id: string;
  type: string;
  details: string;
  effective_date: string | null;
  status: "received" | "in_progress" | "done";
  created_at: string;
  created_by: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatReply {
  reply: string;
  tool_calls: { name: string; summary: string }[];
  mode: "grok_api" | "simulated";
  suggestions: string[];
}

export interface Alert {
  id: string;
  severity: "info" | "warning" | "critical" | "success";
  title: string;
  detail: string;
  link: string | null;
}

// ───────────────────────────── client portal payloads ─────────────────────────────
export interface ClientHome {
  client: Client;
  overview: FinancialOverview;
  alerts: Alert[];
  /** pending to-dos, most urgent first (max 5) */
  todos: TodoItem[];
  todo_count: number;
  /** client-safe feed of what the firm's bots and people did */
  work_completed: ActivityEvent[];
  active_workflows: Workflow[];
  stats: {
    documents_processed_30d: number;
    transactions_categorized_30d: number;
    hours_saved_30d: number;
    auto_rate: number;
  };
  unread_messages: number;
  next_meeting: Meeting | null;
}

export interface TodoList {
  pending: TodoItem[];
  completed: TodoItem[];
}

export interface ClientWorkflowDetail {
  workflow: Workflow;
  /** client-safe events only */
  events: ActivityEvent[];
  document: Doc | null;
  bill: Bill | null;
  todos: TodoItem[];
}

export interface UploadResult {
  document: Doc;
  workflow: Workflow;
}

export interface DocumentDetail {
  document: Doc;
  workflow: ClientWorkflowDetail | null;
}

export interface ConnectView {
  client: Client;
  controller: User;
  connections: Connection[];
  firm_invoices: FirmInvoice[];
  meetings: Meeting[];
  business_changes: BusinessChange[];
}

export interface SyncResult {
  connection: Connection;
  new_transactions: number;
}

// ───────────────────────────── employee portal payloads ─────────────────────────────
export interface PortfolioRow {
  client: Client;
  cash: number;
  revenue_mtd: number;
  net_income_mtd: number;
  gross_margin: number;
  open_workflows: number;
  pending_decisions: number;
  waiting_on_client: number;
  close_status: CloseStatus;
  close_period: string;
  last_activity_at: string | null;
  ar_overdue: number;
  ap_due_7d: number;
}

export interface Briefing {
  generated_at: string;
  headline: string;
  bullets: string[];
  mode: "grok_api" | "simulated";
}

export interface CommandCenter {
  briefing: Briefing;
  stats: {
    pending_decisions: number;
    active_workflows: number;
    blocked: number;
    waiting_on_clients: number;
    auto_completed_today: number;
    clients: number;
    hours_saved_30d: number;
    auto_rate: number;
  };
  /** pending employee decisions, highest priority first */
  decisions: Approval[];
  blocked: Workflow[];
  active: Workflow[];
  portfolio: PortfolioRow[];
  recent_activity: ActivityEvent[];
}

export interface Client360 {
  client: Client;
  overview: FinancialOverview;
  connections: Connection[];
  vendors: Vendor[];
  bills: Bill[];
  invoices: Invoice[];
  documents: Doc[];
  workflows: Workflow[];
  approvals: Approval[];
  rules: Rule[];
  memory: MemoryNote[];
  messages: Message[];
  activity: ActivityEvent[];
  bank_txns: BankTxn[];
  close_periods: ClosePeriod[];
  business_changes: BusinessChange[];
  meetings: Meeting[];
}

export interface WorkflowDetail {
  workflow: Workflow;
  tasks: Task[];
  events: ActivityEvent[];
  approvals: Approval[];
  document: Doc | null;
  bill: Bill | null;
  vendor: Vendor | null;
  journal_entries: JournalEntry[];
  close: ClosePeriod | null;
  rule: Rule | null;
  webhooks: WebhookDelivery[];
}

export interface ApprovalDetail {
  approval: Approval;
  workflow: Workflow | null;
  document: Doc | null;
  bill: Bill | null;
  entry: JournalEntry | null;
  txn: BankTxn | null;
  rule: Rule | null;
  vendor: Vendor | null;
  close: ClosePeriod | null;
  /** adjusting / proposed entries covered by a close sign-off */
  entries: JournalEntry[];
}

export interface WorkforceView {
  bots: Bot[];
  system_paused: boolean;
  ai: AiMode;
}

export interface SearchResult {
  type: "client" | "workflow" | "document" | "bill" | "vendor" | "rule";
  id: string;
  title: string;
  subtitle: string;
  /** in-app route, e.g. "/employee/workflows/WF-2001" */
  link: string;
}

export interface RoutineConfig {
  key: WorkflowType;
  label: string;
  webhook_url_set: boolean;
  webhook_host: string | null;
  key_set: boolean;
  last_status: number | null;
  last_at: string | null;
}

export interface IntegrationStatus {
  hosted_demo?: boolean;
  driver: "auto" | Driver;
  effective_driver: Driver;
  effective_label: string;
  xai: {
    configured: boolean;
    model: string;
    base_url: string;
    last_ok_at: string | null;
    last_error: string | null;
  };
  grokbot: {
    routines: RoutineConfig[];
    native_timeout_seconds: number;
  };
  public_base_url: string | null;
  /** masked, e.g. "arb_Xy…9f" */
  bot_token_preview: string;
  bot_token: string;
  mcp_url: string;
  tools_url: string;
  local_runner_url: string;
  system_paused: boolean;
  workbook_path: string;
}

export interface IntegrationUpdate {
  driver?: "auto" | Driver;
  xai_api_key?: string;
  xai_model?: string;
  public_base_url?: string;
  native_timeout_seconds?: number;
  routines?: { key: WorkflowType; webhook_url?: string; webhook_key?: string }[];
}

export interface TestResult {
  ok: boolean;
  detail: string;
  status_code: number | null;
  latency_ms: number | null;
}

/** Server-sent event pushed on /api/events/stream. Use `topics` to decide what to refetch. */
export interface LiveEvent {
  type: string;
  /** any of: workflows approvals documents finance bots messages knowledge activity admin meetings billing connections */
  topics: string[];
  client_id: string | null;
  workflow_id: string | null;
  at: string;
  /** in the reader's voice: the client stream sends the client's wording, the employee stream the firm's */
  title: string | null;
  /** whose move it is after the event; null (or absent) = nobody in particular, the toast keeps a neutral marker */
  waiting_on?: WaitingOn | null;
}
