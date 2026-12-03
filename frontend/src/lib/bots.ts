/** Display identity of the seven Grok bots and the guardrail classes (branding, not business data). */
import type { BotId, GuardrailClass } from "./types";

export interface BotMeta {
  id: BotId;
  number: string;
  name: string;
  short: string;
  role: string;
  /**
   * A CSS colour for the rare accent that marks "a bot did this". Every bot shares the theme's signal colour:
   * bots are told apart by their number and name, never by hue. It is a `var(--token)` string, so use it as a
   * CSS value as it is (do not append an alpha suffix or parse it as hex).
   */
  color: string;
}

/** The one colour all bots share (the theme's signal colour). */
const BOT_COLOR = "var(--accent)";

export const BOTS: Record<BotId, BotMeta> = {
  chief_of_staff: { id: "chief_of_staff", number: "01", name: "Chief of Staff", short: "CoS", role: "Orchestrator", color: BOT_COLOR },
  client_relations: { id: "client_relations", number: "02", name: "Client Relations", short: "CR", role: "Client assistant", color: BOT_COLOR },
  document_intelligence: { id: "document_intelligence", number: "03", name: "Document Intelligence", short: "Doc", role: "Extraction & evidence", color: BOT_COLOR },
  accounting: { id: "accounting", number: "04", name: "Accounting", short: "Acct", role: "Categorize & reconcile", color: BOT_COLOR },
  cash_operations: { id: "cash_operations", number: "05", name: "Cash Operations", short: "Cash", role: "AP / AR & payments", color: BOT_COLOR },
  controller: { id: "controller", number: "06", name: "Controller", short: "Ctrl", role: "Verify & close", color: BOT_COLOR },
  learning: { id: "learning", number: "07", name: "Learning & Optimization", short: "Learn", role: "Rules & evaluation", color: BOT_COLOR },
};

export const BOT_ORDER: BotId[] = [
  "chief_of_staff",
  "client_relations",
  "document_intelligence",
  "accounting",
  "cash_operations",
  "controller",
  "learning",
];

export function isBotId(value: string | null | undefined): value is BotId {
  return !!value && value in BOTS;
}

/** Human label for any actor string: a bot id, "employee", "client", "system", or a person's name. */
export function actorLabel(actor: string | null | undefined): string {
  if (!actor) return "System";
  if (isBotId(actor)) return `${BOTS[actor].name} bot`;
  if (actor === "system") return "Arbor Ledger";
  if (actor === "employee") return "Accountant";
  if (actor === "client") return "Client";
  return actor;
}

export const GUARDRAILS: Record<GuardrailClass, { klass: GuardrailClass; label: string; short: string; description: string }> = {
  A: { klass: "A", label: "Automate", short: "Auto", description: "Validated routine work under approved rules." },
  B: { klass: "B", label: "Employee review", short: "Review", description: "Unusual entries, policy choices, close sign-off and learning deployment." },
  C: { klass: "C", label: "Client decision", short: "Client", description: "The client answers questions about their books and authorizes payments and commitments." },
  D: { klass: "D", label: "Block / escalate", short: "Blocked", description: "Unverified bank changes, fraud signals, missing authority or cross-client access." },
};
