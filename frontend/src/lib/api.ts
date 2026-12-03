/**
 * Typed client for the Arbor Ledger control plane (FastAPI).
 * This file + types.ts ARE the API contract. Pages must call these functions - never fetch() directly.
 *
 * Each portal keeps its own session (localStorage), so the client portal and the employee portal
 * can be open side by side in the same browser.
 */
import { BOTS, botMentions } from "./bots";
import type {
  Account,
  ActivityEvent,
  AiMode,
  ApView,
  Approval,
  ApprovalDetail,
  ArView,
  BalanceSheet,
  Bot,
  BotDetail,
  Briefing,
  BusinessChange,
  CashFlow,
  ChatReply,
  ChatTurn,
  Client360,
  ClientHome,
  ClientWorkflowDetail,
  ClosePeriod,
  CommandCenter,
  ConnectView,
  Connection,
  DecisionInput,
  Doc,
  DocumentDetail,
  Feedback,
  FinancialOverview,
  FirmInvoice,
  IntegrationStatus,
  IntegrationUpdate,
  JournalEntry,
  Knowledge,
  LedgerRow,
  LiveEvent,
  Meeting,
  MeetingSlot,
  MemoryNote,
  Message,
  MessageThread,
  Meta,
  PeriodInfo,
  PnL,
  Policy,
  Portal,
  PortfolioRow,
  Rule,
  SampleDoc,
  SearchResult,
  Session,
  SetupStep,
  SyncResult,
  Task,
  TestResult,
  TodoItem,
  TodoList,
  ToolSpec,
  TrialBalance,
  UploadResult,
  User,
  WebhookDelivery,
  Workflow,
  WorkflowDetail,
  WorkflowType,
  WorkforceView,
} from "./types";

function resolveApiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
  // Development only: a browser can be pointed at another local control plane (isolated test data) by setting
  // localStorage "arbor.apiBase", without restarting the dev server. Ignored in production builds.
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    try {
      const override = window.localStorage.getItem("arbor.apiBase");
      if (override && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(override)) return override;
    } catch {
      /* storage unavailable: use the configured address */
    }
  }
  return configured;
}

export const API_BASE = resolveApiBase();

const SESSION_KEY: Record<Portal, string> = {
  client: "arbor.session.client",
  employee: "arbor.session.employee",
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

// ───────────────────────────── session ─────────────────────────────
export function getSession(portal: Portal): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY[portal]);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function setSession(portal: Portal, session: Session): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY[portal], JSON.stringify(session));
}

export function clearSession(portal: Portal): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY[portal]);
}

/** One-click demo sign-in. Omit userId to get the default persona for that portal. */
export async function demoLogin(portal: Portal, userId?: string): Promise<Session> {
  const session = await raw<Session>(null, "POST", "/api/auth/demo-login", { role: portal, user_id: userId ?? null });
  setSession(portal, session);
  return session;
}

/** Returns the stored session, signing in as the default demo persona if there is none. */
export async function ensureSession(portal: Portal): Promise<Session> {
  return getSession(portal) ?? (await demoLogin(portal));
}

function token(portal: Portal): string {
  return getSession(portal)?.token ?? "";
}

// ───────────────────────────── transport ─────────────────────────────
type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function raw<T>(portal: Portal | null, method: Method, path: string, body?: unknown, form?: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  if (portal) headers["Authorization"] = `Bearer ${token(portal)}`;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, `Cannot reach the Arbor Ledger API at ${API_BASE}. Is the backend running?`);
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = typeof data?.detail === "string" ? data.detail : JSON.stringify(data?.detail ?? data);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Authenticated request. On 401 (expired / reset demo data) it signs in again once and retries. */
async function call<T>(portal: Portal, method: Method, path: string, body?: unknown, form?: FormData): Promise<T> {
  if (!getSession(portal)) await demoLogin(portal);
  try {
    return await raw<T>(portal, method, path, body, form);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearSession(portal);
      await demoLogin(portal);
      return raw<T>(portal, method, path, body, form);
    }
    throw err;
  }
}

function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

function fileForm(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

// ───────────────────────────── URLs for <iframe>/<img>/<a> ─────────────────────────────
/** Browsable URL of a source document (PDF / image) in the vault. */
export function fileUrl(portal: Portal, docId: string): string {
  return `${API_BASE}/api/files/${encodeURIComponent(docId)}?token=${encodeURIComponent(token(portal))}`;
}
/** Download URL of a meeting invite (.ics). */
export function icsUrl(portal: Portal, meetingId: string): string {
  return `${API_BASE}/api/meetings/${encodeURIComponent(meetingId)}/ics?token=${encodeURIComponent(token(portal))}`;
}
/** Download URL of the live Excel workbook (employee only). */
export function workbookUrl(): string {
  return `${API_BASE}/api/employee/admin/workbook?token=${encodeURIComponent(token("employee"))}`;
}

// ───────────────────────────── live updates (SSE) ─────────────────────────────
/** Subscribe to server-sent events for this portal. Returns an unsubscribe function. */
export function subscribe(portal: Portal, onEvent: (event: LiveEvent) => void): () => void {
  if (typeof window === "undefined" || !getSession(portal)) return () => {};
  const source = new EventSource(`${API_BASE}/api/events/stream?token=${encodeURIComponent(token(portal))}`);
  source.onmessage = (msg) => {
    try {
      onEvent(JSON.parse(msg.data) as LiveEvent);
    } catch {
      /* ignore keep-alives */
    }
  };
  return () => source.close();
}

// ───────────────────────────── public ─────────────────────────────
export const publicApi = {
  meta: () => raw<Meta>(null, "GET", "/api/meta"),
  setDemoMode: (portal: Portal, mode: "sim" | "native") => call<AiMode>(portal, "POST", "/api/demo/mode", { mode }),
  me: (portal: Portal) => call<Session>(portal, "GET", "/api/auth/me"),
};

// ───────────────────────────── client portal ─────────────────────────────
const c = <T>(method: Method, path: string, body?: unknown, form?: FormData) =>
  call<T>("client", method, `/api/client${path}`, body, form);

export const clientApi = {
  home: () => c<ClientHome>("GET", "/home"),
  activity: () => c<ActivityEvent[]>("GET", "/activity"),

  // To-do
  todos: () => c<TodoList>("GET", "/todos"),
  decideTodo: (id: string, input: DecisionInput) => c<TodoItem>("POST", `/todos/${id}/decide`, input),
  uploadForTodo: (id: string, file: File) => c<TodoItem>("POST", `/todos/${id}/upload`, undefined, fileForm(file)),

  // Finances
  overview: () => c<FinancialOverview>("GET", "/finances/overview"),
  periods: () => c<PeriodInfo[]>("GET", "/finances/periods"),
  pnl: (period?: string) => c<PnL>("GET", `/finances/pnl${qs({ period })}`),
  balanceSheet: (asOf?: string) => c<BalanceSheet>("GET", `/finances/balance-sheet${qs({ as_of: asOf })}`),
  cashFlow: (period?: string) => c<CashFlow>("GET", `/finances/cash-flow${qs({ period })}`),
  ar: () => c<ArView>("GET", "/finances/ar"),
  ap: () => c<ApView>("GET", "/finances/ap"),
  accountLedger: (code: string, period?: string) =>
    c<LedgerRow[]>("GET", `/finances/accounts/${code}/ledger${qs({ period })}`),
  /** The published month-end package (null until the firm closes that month). */
  closePackage: (period?: string) => c<ClosePeriod | null>("GET", `/finances/close${qs({ period })}`),

  // Documents
  documents: () => c<Doc[]>("GET", "/documents"),
  samples: () => c<SampleDoc[]>("GET", "/documents/samples"),
  uploadDocument: (file: File) => c<UploadResult>("POST", "/documents/upload", undefined, fileForm(file)),
  uploadSample: (sampleId: string) => c<UploadResult>("POST", "/documents/sample", { sample_id: sampleId }),
  document: (id: string) => c<DocumentDetail>("GET", `/documents/${id}`),
  workflows: () => c<Workflow[]>("GET", "/workflows"),
  workflow: (id: string) => c<ClientWorkflowDetail>("GET", `/workflows/${id}`),

  // Connect
  connect: () => c<ConnectView>("GET", "/connect"),
  messages: () => c<Message[]>("GET", "/messages"),
  /** Sends a message; `reply` is the Client Relations bot's immediate answer (may be null). */
  sendMessage: (body: string) => c<{ message: Message; reply: Message | null }>("POST", "/messages", { body }),
  meetingSlots: () => c<MeetingSlot[]>("GET", "/meetings/slots"),
  bookMeeting: (start: string, topic: string) => c<Meeting>("POST", "/meetings", { start, topic }),
  cancelMeeting: (id: string) => c<Meeting>("POST", `/meetings/${id}/cancel`),
  submitBusinessChange: (input: { type: string; details: string; effective_date?: string }) =>
    c<BusinessChange>("POST", "/business-changes", input),
  payFirmInvoice: (id: string) => c<FirmInvoice>("POST", `/billing/${id}/pay`),
  connectAccount: (id: string) => c<Connection>("POST", `/connections/${id}/connect`),
  disconnectAccount: (id: string) => c<Connection>("POST", `/connections/${id}/disconnect`),
  /** Pulls the mock bank/card feed; new transactions land in the books. */
  syncAccount: (id: string) => c<SyncResult>("POST", `/connections/${id}/sync`),
  completeSetupStep: (key: string) => c<SetupStep[]>("POST", `/setup/${key}/complete`),
  /** "Direct human contact": ask the controller to call back. */
  requestCallback: (reason: string) => c<Message>("POST", "/callback-request", { reason }),

  // Grok
  chat: (messages: ChatTurn[], page?: string) => c<ChatReply>("POST", "/assistant/chat", { messages, page: page ?? null }),
};

// ───────────────────────────── employee portal ─────────────────────────────
const e = <T>(method: Method, path: string, body?: unknown) => call<T>("employee", method, `/api/employee${path}`, body);

function displayBot(bot: Bot): Bot {
  return {
    ...bot,
    name: BOTS[bot.id]?.name ?? bot.name,
    tagline: botMentions(bot.tagline),
    description: botMentions(bot.description),
  };
}

export const employeeApi = {
  // Command center
  commandCenter: () => e<CommandCenter>("GET", "/command-center"),
  refreshBriefing: () => e<Briefing>("POST", "/command-center/briefing"),

  // Clients
  clients: () => e<PortfolioRow[]>("GET", "/clients"),
  client: (id: string) => e<Client360>("GET", `/clients/${id}`),
  ledger: (id: string, opts: { period?: string; account?: string } = {}) =>
    e<JournalEntry[]>("GET", `/clients/${id}/ledger${qs(opts)}`),
  pnl: (id: string, period?: string) => e<PnL>("GET", `/clients/${id}/reports/pnl${qs({ period })}`),
  balanceSheet: (id: string, asOf?: string) =>
    e<BalanceSheet>("GET", `/clients/${id}/reports/balance-sheet${qs({ as_of: asOf })}`),
  cashFlow: (id: string, period?: string) => e<CashFlow>("GET", `/clients/${id}/reports/cash-flow${qs({ period })}`),
  trialBalance: (id: string, asOf?: string) =>
    e<TrialBalance>("GET", `/clients/${id}/reports/trial-balance${qs({ as_of: asOf })}`),
  /** Exactly what the client sees on their Home page (client-view preview). */
  clientView: (id: string) => e<ClientHome>("GET", `/clients/${id}/client-view`),
  addMemory: (id: string, note: string, kind: MemoryNote["kind"] = "preference") =>
    e<MemoryNote>("POST", `/clients/${id}/memory`, { note, kind }),
  deleteMemory: (id: string, memoryId: string) => e<{ ok: boolean }>("DELETE", `/clients/${id}/memory/${memoryId}`),
  accounts: () => e<Account[]>("GET", "/accounts"),

  // Workflows & decisions
  workflows: (opts: { status?: string; client_id?: string; type?: WorkflowType } = {}) =>
    e<Workflow[]>("GET", `/workflows${qs(opts)}`),
  workflow: (id: string) => e<WorkflowDetail>("GET", `/workflows/${id}`),
  retryWorkflow: (id: string) => e<Workflow>("POST", `/workflows/${id}/retry`),
  cancelWorkflow: (id: string) => e<Workflow>("POST", `/workflows/${id}/cancel`),
  /** status: "pending" (default) | "decided" | "all" */
  approvals: (status: "pending" | "decided" | "all" = "pending") => e<Approval[]>("GET", `/approvals${qs({ status })}`),
  approval: (id: string) => e<ApprovalDetail>("GET", `/approvals/${id}`),
  decide: (id: string, input: DecisionInput) => e<Approval>("POST", `/approvals/${id}/decide`, input),
  /** Fires the month-end-close webhook to Grok Bot. */
  startClose: (clientId: string, period: string) =>
    e<Workflow>("POST", "/close/start", { client_id: clientId, period }),
  closePeriods: (clientId?: string) => e<ClosePeriod[]>("GET", `/close${qs({ client_id: clientId })}`),

  // AI workforce
  workforce: async () => {
    const view = await e<WorkforceView>("GET", "/bots");
    return { ...view, bots: view.bots.map(displayBot) };
  },
  bot: async (id: string) => {
    const detail = await e<BotDetail>("GET", `/bots/${id}`);
    return { ...detail, bot: displayBot(detail.bot) };
  },
  pauseBot: (id: string) => e<Bot>("POST", `/bots/${id}/pause`).then(displayBot),
  resumeBot: (id: string) => e<Bot>("POST", `/bots/${id}/resume`).then(displayBot),
  /** Emergency pause: no bot may start new work until resumed. */
  pauseAll: () => e<{ system_paused: boolean }>("POST", "/system/pause"),
  resumeAll: () => e<{ system_paused: boolean }>("POST", "/system/resume"),
  tasks: (status?: string) => e<Task[]>("GET", `/tasks${qs({ status })}`),
  /** Re-run a task, optionally with a human instruction and/or re-assigned to another bot. */
  redirectTask: (id: string, input: { instruction?: string; bot?: string }) =>
    e<Task>("POST", `/tasks/${id}/redirect`, input),
  handoffs: (limit = 60) => e<ActivityEvent[]>("GET", `/handoffs${qs({ limit })}`),
  webhooks: () => e<WebhookDelivery[]>("GET", "/webhooks"),
  tools: () => e<ToolSpec[]>("GET", "/tools"),

  // Knowledge & learning
  knowledge: () => e<Knowledge>("GET", "/knowledge"),
  testRule: (id: string) => e<Rule>("POST", `/knowledge/rules/${id}/test`),
  approveRule: (id: string, note?: string) => e<Rule>("POST", `/knowledge/rules/${id}/approve`, { note: note ?? null }),
  rejectRule: (id: string, note?: string) => e<Rule>("POST", `/knowledge/rules/${id}/reject`, { note: note ?? null }),
  rollbackRule: (id: string, note?: string) => e<Rule>("POST", `/knowledge/rules/${id}/rollback`, { note: note ?? null }),
  /** Ask the Learning bot to turn a captured correction into a scoped rule proposal. */
  proposeFromFeedback: (id: string) => e<Rule>("POST", `/knowledge/feedback/${id}/propose`),
  dismissFeedback: (id: string) => e<Feedback>("POST", `/knowledge/feedback/${id}/dismiss`),
  updatePolicy: (id: string, input: { enabled?: boolean; threshold?: number }) =>
    e<Policy>("PATCH", `/knowledge/policies/${id}`, input),

  // Messaging & search
  threads: () => e<MessageThread[]>("GET", "/messages"),
  /** The employee opened this client's thread: its messages now count as seen by the firm. */
  markThreadRead: (clientId: string) =>
    e<{ client_id: string; unread: number }>("POST", `/messages/${encodeURIComponent(clientId)}/read`),
  sendMessage: (clientId: string, body: string) => e<Message>("POST", "/messages", { client_id: clientId, body }),
  search: (q: string) => e<SearchResult[]>("GET", `/search${qs({ q })}`),

  // Firm admin
  integrations: () => e<IntegrationStatus>("GET", "/admin/integrations"),
  updateIntegrations: (input: IntegrationUpdate) => e<IntegrationStatus>("POST", "/admin/integrations", input),
  testGrok: () => e<TestResult>("POST", "/admin/test-grok"),
  testWebhook: (routine: WorkflowType) => e<TestResult>("POST", "/admin/test-webhook", { routine }),
  /** Restore the fictional demo dataset (new workbook). */
  resetDemo: () => e<{ ok: boolean }>("POST", "/admin/reset-demo"),
  audit: (opts: { limit?: number; kind?: string; client_id?: string } = {}) =>
    e<ActivityEvent[]>("GET", `/admin/audit${qs(opts)}`),
  users: () => e<User[]>("GET", "/admin/users"),

  // Grok
  chat: (messages: ChatTurn[], page?: string, clientId?: string) =>
    e<ChatReply>("POST", "/assistant/chat", { messages, page: page ?? null, client_id: clientId ?? null }),
};
