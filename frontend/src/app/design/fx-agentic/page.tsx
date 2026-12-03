"use client";

/**
 * Design-system reference: bots working, humans deciding, money moving (components/fx: flow, agent, payment).
 * Three composed scenes first (a client authorizing a payment on paper, a workflow waiting on the accountant and the
 * fleet on the console), then every component in every state in both themes. Not linked from the product
 * navigation. Docs: docs/FRONTEND_FX_AGENTIC.md
 */
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Check, CornerDownLeft, PencilLine, RotateCcw } from "lucide-react";
import { Button, ConfirmDialog } from "@/components/ui";
import { Thinking, ToolCall, WhoseMove, WorkingRow, type ToolCallProps } from "@/components/fx/agent";
import { BotFlow, FleetFlow, WORKFLOW_BLUEPRINTS, flowFromWorkflow, type FleetBot, type FlowNode } from "@/components/fx/flow";
import { PaymentCard, type PaymentRow, type PaymentStatus } from "@/components/fx/payment";
import { BOTS } from "@/lib/bots";
import { dateLong, money } from "@/lib/format";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import type { ActivityEvent, Approval, Bill, BotId, Workflow, WorkflowStep } from "@/lib/types";

// ───────────────────────────── content (fictional, shaped like the API) ─────────────────────────────
const BILL: Bill = {
  id: "BILL-0081",
  client_id: "CL-001",
  vendor_id: "VEN-014",
  vendor_name: "Great Lakes Restaurant Supply",
  invoice_number: "GL-20418",
  invoice_date: "2026-11-27",
  due_date: "2026-12-12",
  amount: 8450,
  currency: "USD",
  description: "Two-group espresso machine, installed",
  category_code: "1500",
  category_name: "Equipment",
  status: "awaiting_authorization",
  document_id: "DOC-1012",
  workflow_id: "WF-2031",
  entry_id: "JE-00418",
  payment_entry_id: null,
  paid_at: null,
  payment_ref: null,
  payment_method: "ACH",
  days_until_due: 11,
};

const step = (
  key: string,
  label: string,
  actor: WorkflowStep["actor"],
  status: WorkflowStep["status"],
  summary: string | null = null,
  waiting_on: WorkflowStep["waiting_on"] = null,
): WorkflowStep => ({
  key,
  label,
  actor,
  status,
  summary,
  waiting_on,
  started_at: status === "pending" ? null : "2026-12-01T14:02:11Z",
  finished_at: status === "done" ? "2026-12-01T14:02:19Z" : null,
});

/** Bill to Pay, parked at Review: the Controller flagged it and the accountant has to decide. */
const AT_REVIEW: WorkflowStep[] = [
  step("upload", "Upload", "client", "done", "GL-20418.pdf from Maya Okafor"),
  step("extract", "Extract", "document_intelligence", "done", "9 fields, 97% confidence"),
  step("classify", "Classify", "accounting", "done", "Dr 1500 Equipment 8,450.00"),
  step("review", "Review", "controller", "waiting", "Over the capitalization threshold", "employee"),
  step("authorize", "Authorize", "cash_operations", "pending"),
  step("execute", "Execute", "system", "pending"),
  step("sync", "Sync", "client_relations", "pending"),
  step("learn", "Learn", "learning", "pending"),
];

/** The same run once the accountant has approved: the payment waits on the client. */
const AT_AUTHORIZE: WorkflowStep[] = [
  ...AT_REVIEW.slice(0, 3),
  step("review", "Review", "controller", "done", "Approved by Jordan Reyes"),
  step("authorize", "Authorize", "cash_operations", "waiting", "ACH prepared for Dec 12", "client"),
  ...AT_REVIEW.slice(5),
];

const WORKFLOW: Workflow = {
  id: "WF-2031",
  type: "ap_invoice",
  type_label: "Bill to Pay",
  client_id: "CL-001",
  client_name: "Kerrytown Coffee Roasters",
  title: "Great Lakes Restaurant Supply · GL-20418",
  status: "awaiting_employee",
  status_label: "Needs accountant",
  stage: "review",
  stage_label: "Review",
  steps: AT_REVIEW,
  created_at: "2026-12-01T14:02:03Z",
  updated_at: "2026-12-01T14:02:40Z",
  created_by: "Maya Okafor",
  subject_type: "document",
  subject_id: "DOC-1012",
  amount: 8450,
  risk: "medium",
  driver: "api",
  driver_label: "Grok API",
  waiting_on: "employee",
  pending_approval_id: "APR-0031",
  error: null,
  progress: 0.375,
};

const APPROVAL: Pick<Approval, "id" | "title" | "summary" | "recommendation" | "policy" | "guardrail_class"> = {
  id: "APR-0031",
  title: "Capitalize or expense?",
  summary: "Two-group espresso machine from Great Lakes Restaurant Supply, $8,450.00.",
  recommendation: "Capitalize to 1500 Equipment and depreciate over 5 years.",
  policy: "POL-B1 Capitalization threshold ($2,500)",
  guardrail_class: "B",
};

/** Month-end close with a bot at work on the second step. */
const CLOSE_RUNNING: WorkflowStep[] = [
  step("kickoff", "Kick-off", "chief_of_staff", "done", "Plan sent to four bots"),
  step("reconcile", "Reconcile", "accounting", "running"),
  step("explain", "Client input", "client_relations", "pending"),
  step("adjust", "Adjust", "accounting", "pending"),
  step("review", "Review", "controller", "pending"),
  step("signoff", "Sign-off", "employee", "pending"),
  step("publish", "Publish", "client_relations", "pending"),
  step("learn", "Learn", "learning", "pending"),
];

/** A bill stopped by a class D guardrail: the remit-to account differs from the vendor file. */
const BLOCKED: WorkflowStep[] = [
  step("upload", "Upload", "client", "done"),
  step("extract", "Extract", "document_intelligence", "done"),
  step("classify", "Classify", "accounting", "done"),
  step("review", "Review", "controller", "blocked", null, "employee"),
  step("authorize", "Authorize", "cash_operations", "pending"),
];

const FINISHED: WorkflowStep[] = AT_REVIEW.map((s) => ({ ...s, status: "done", waiting_on: null, summary: null }));

type Call = { event: Pick<ActivityEvent, "id" | "ts" | "actor" | "tool">; state: NonNullable<ToolCallProps["state"]>; ms: number | null };

const CALLS: Call[] = [
  { event: { id: "EV-9101", ts: "14:02:11", actor: "document_intelligence", tool: "read_document" }, state: "ok", ms: 1912 },
  { event: { id: "EV-9102", ts: "14:02:13", actor: "document_intelligence", tool: "lookup_source" }, state: "failed", ms: 30000 },
  { event: { id: "EV-9103", ts: "14:02:14", actor: "document_intelligence", tool: "lookup_source" }, state: "ok", ms: 412 },
  { event: { id: "EV-9104", ts: "14:02:19", actor: "document_intelligence", tool: "submit_extraction" }, state: "ok", ms: 842 },
  { event: { id: "EV-9105", ts: "14:02:27", actor: "accounting", tool: "propose_journal_entry" }, state: "ok", ms: 1204 },
  { event: { id: "EV-9106", ts: "14:02:40", actor: "controller", tool: "review_proposal" }, state: "ok", ms: 6160 },
];

/** Every tool the bots have, for the density check. */
const TOOL_NAMES = [
  "get_client_context",
  "plan_workflow",
  "handoff",
  "read_document",
  "lookup_source",
  "submit_extraction",
  "propose_journal_entry",
  "reconcile_bank",
  "categorize_transaction",
  "request_explanation",
  "propose_adjusting_entry",
  "review_proposal",
  "run_close_checks",
  "compute_report",
  "request_close_signoff",
  "prepare_payment",
  "request_client_authorization",
  "execute_payment",
  "send_client_update",
  "draft_message",
  "propose_rule",
  "evaluate_rule",
  "publish_rule",
  "complete_workflow",
];

const FLEET: FleetBot[] = [
  { id: "chief_of_staff", state: "idle" },
  { id: "client_relations", state: "idle" },
  { id: "document_intelligence", state: "idle", detail: "Handed GL-20418 to Accounting" },
  { id: "accounting", state: "working", detail: "Coding GL-20418 for Kerrytown Coffee Roasters" },
  { id: "controller", state: "waiting", detail: "Close package is with Jordan Reyes" },
  { id: "cash_operations", state: "waiting", waitsOn: "client", detail: "Payment run needs Maya Okafor" },
  { id: "learning", state: "paused" },
];

const HANDOFFS: { label: string; pair: { from: BotId; to: BotId } | null }[] = [
  { label: "03 to 04", pair: { from: "document_intelligence", to: "accounting" } },
  { label: "01 to 06", pair: { from: "chief_of_staff", to: "controller" } },
  { label: "05 to 01", pair: { from: "cash_operations", to: "chief_of_staff" } },
  { label: "04 to 05", pair: { from: "accounting", to: "cash_operations" } },
  { label: "None", pair: null },
];

// Fixed for the life of the page, so the stopwatches start from a believable figure.
const LOADED = Date.now();
const ago = (seconds: number) => new Date(LOADED - seconds * 1000).toISOString();
const SINCE = { short: ago(42), long: ago(754), hour: ago(3723) };

// ───────────────────────────── page furniture ─────────────────────────────
function Sec({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line pb-2.5">
        <h3 className="text-sm font-semibold leading-5 tracking-tight text-ink">{title}</h3>
        {note ? <p className="max-w-[30rem] text-xs leading-5 text-ink-3">{note}</p> : null}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  );
}

function Case({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="ui-label mb-2.5">{label}</p>
      {children}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => (
        <Button key={option.id} size="sm" variant={option.id === value ? "secondary" : "ghost"} aria-pressed={option.id === value} onClick={() => onChange(option.id)}>
          {option.label}
        </Button>
      ))}
    </div>
  );
}

const paymentRows = (bill: Bill, reference: string | null): PaymentRow[] => [
  { label: "Invoice", value: bill.invoice_number, mono: true },
  { label: "Due", value: dateLong(bill.due_date) },
  { label: "Paid from", value: "Operating ····4471" },
  { label: "Booked as", value: `${bill.category_code} ${bill.category_name}` },
  { label: "Reference", value: reference, mono: true },
];

// ───────────────────────────── scene 1: a client authorizes a payment (paper) ─────────────────────────────
function AuthorizeScene() {
  const [status, setStatus] = useState<PaymentStatus>("awaiting");
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const timers = useRef<number[]>([]);

  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  };
  const authorize = () => {
    setBusy(true);
    later(900, () => {
      setBusy(false);
      setStatus("authorized");
    });
    later(2600, () => setStatus("paid"));
  };
  const reset = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setBusy(false);
    setStatus("awaiting");
  };

  const paid = status === "paid";
  const nodes: FlowNode[] = [
    {
      id: "authorize",
      label: "You authorize",
      actor: { kind: "client" },
      status: status === "awaiting" ? "waiting" : status === "declined" ? "blocked" : "done",
      note: status === "awaiting" ? "Waiting on you" : status === "declined" ? "You declined" : "Authorized by you",
    },
    {
      id: "execute",
      label: "Payment goes out",
      actor: { kind: "system" },
      status: status === "authorized" ? "active" : paid ? "done" : "pending",
      note: paid ? "ACH-20261212-0071" : "ACH on Dec 12, bound to this payee and amount",
    },
    {
      id: "sync",
      label: "Your books update",
      actor: { kind: "bot", bot: "client_relations" },
      status: paid ? "done" : "pending",
      note: "You get a note in plain English",
    },
  ];

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
      <div className="min-w-0">
        <p className="ui-label mb-2.5">To-do · 1 of 3</p>
        <h2 className="ui-title text-[calc(1.75rem*var(--title-scale))]">Authorize a payment</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-ink-3">
          Your accountant approved this bill and booked it as equipment. Nothing leaves your account until you say so, and the approval only
          holds for this payee, this amount and this date.
        </p>

        <Sec title="What happens next" className="mt-10 max-w-xl">
          <BotFlow nodes={nodes} orientation="vertical" label="What happens next" />
        </Sec>
      </div>

      <div className="min-w-0">
        <PaymentCard
          payee={BILL.vendor_name}
          amount={BILL.amount}
          memo={BILL.description}
          status={status}
          statusLabel={status === "awaiting" ? "Needs your OK" : undefined}
          rows={paymentRows(BILL, paid ? "ACH-20261212-0071" : null)}
          footer={
            status === "awaiting" ? (
              <>
                <Button variant="secondary" disabled={busy} onClick={() => setDeclining(true)}>
                  Decline
                </Button>
                <Button loading={busy} onClick={authorize}>
                  Authorize {money(BILL.amount)}
                </Button>
              </>
            ) : (
              <>
                <p className="mr-auto text-[0.8125rem] leading-5 text-ink-3">
                  {status === "declined" ? "Declined. Your accountant has been told." : paid ? "Paid. A receipt is in Documents." : "Authorized. The payment is on its way."}
                </p>
                <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={reset}>
                  Start over
                </Button>
              </>
            )
          }
        />
        <p className="mt-3 text-xs leading-5 text-ink-3">Fictional data. No real money moves.</p>
      </div>

      <ConfirmDialog
        open={declining}
        onClose={() => setDeclining(false)}
        tone="danger"
        title="Decline this payment?"
        description={`${BILL.vendor_name} will not be paid ${money(BILL.amount)}. Your accountant will follow up.`}
        confirmLabel="Decline payment"
        noteLabel="Reason (optional)"
        onConfirm={() => setStatus("declined")}
      />
    </div>
  );
}

// ───────────────────────────── scene 2: a workflow waiting on the accountant (console) ─────────────────────────────
function WorkflowScene() {
  const [approved, setApproved] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const workflow: Workflow = approved ? { ...WORKFLOW, steps: AT_AUTHORIZE, status: "awaiting_client", waiting_on: "client", progress: 0.5 } : WORKFLOW;
  const flow = flowFromWorkflow(workflow, { viewer: "employee" });
  const pickedNode = flow.nodes.find((node) => node.id === picked);

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-ink-3">
            <span className="font-mono">{workflow.id}</span>
            <span>{workflow.type_label}</span>
            <span>{workflow.client_name}</span>
            <span>{workflow.driver_label}</span>
          </p>
          <h2 className="ui-title text-[calc(1.75rem*var(--title-scale))]">{workflow.title}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            {approved ? <WhoseMove who="client" label="Waiting on Maya Okafor" /> : <WhoseMove who="employee" label="Needs you" />}
            <span className="text-[0.8125rem] leading-5 text-ink-3">
              Step {approved ? 5 : 4} of 8 · <span className="font-mono text-xs">{money(workflow.amount)}</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {approved ? (
            <Button variant="secondary" icon={<RotateCcw />} onClick={() => setApproved(false)}>
              Back to review
            </Button>
          ) : (
            <>
              <Button variant="ghost" icon={<CornerDownLeft />}>
                Return to bots
              </Button>
              <Button variant="secondary" icon={<PencilLine />}>
                Correct
              </Button>
              <Button icon={<Check />} onClick={() => setApproved(true)}>
                Approve entry
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="mt-8 border-y border-line py-6">
        <BotFlow nodes={flow.nodes} activeId={flow.activeId} onNodeClick={setPicked} label={`${workflow.type_label} steps`} />
      </div>
      <p className="mt-2 text-xs leading-5 text-ink-3" aria-live="polite">
        {pickedNode ? `Selected: ${pickedNode.label}.` : "Each step is a button: select one to see its timeline."}
      </p>

      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Sec title={approved ? "Waiting on the client" : APPROVAL.title} note={approved ? undefined : APPROVAL.policy}>
          {approved ? (
            <p className="max-w-xl text-sm leading-6 text-ink-2">
              You approved the entry. Cash Operations prepared an ACH for Dec 12 and asked Maya Okafor to authorize it in her portal.
            </p>
          ) : (
            <>
              <p className="max-w-xl text-sm leading-6 text-ink-2">{APPROVAL.summary}</p>
              <p className="mt-1 max-w-xl text-sm leading-6 text-ink-3">{APPROVAL.recommendation}</p>
            </>
          )}
          <div className="mt-5 divide-y divide-line border-y border-line">
            <WorkingRow
              className="py-3"
              bot="client_relations"
              label="Drafting a status note for Maya Okafor"
              detail={`${workflow.id} · draft_message`}
              since={SINCE.short}
            />
            <WorkingRow className="py-3" bot="learning" label="Testing a rule against 41 past bills" detail="RULE-014 · evaluate_rule" since={SINCE.long} />
          </div>
        </Sec>

        <Sec title="Tool calls" note="One chip per call. Settled chips are plain markup.">
          <ol className="divide-y divide-line">
            {CALLS.map((call) => (
              <li key={call.event.id} className="flex items-center gap-4 py-2">
                <span className="w-16 shrink-0 font-mono text-xs leading-5 text-ink-3">{call.event.ts}</span>
                <span className="w-44 shrink-0 truncate text-[0.8125rem] leading-5 text-ink-2 max-sm:hidden">{BOTS[call.event.actor as BotId].name}</span>
                <ToolCall name={call.event.tool ?? "tool"} state={call.state} durationMs={call.ms} />
              </li>
            ))}
            <li className="flex items-center gap-4 py-2">
              <span className="w-16 shrink-0 font-mono text-xs leading-5 text-ink-3">14:02:44</span>
              <span className="w-44 shrink-0 truncate text-[0.8125rem] leading-5 text-ink-2 max-sm:hidden">{BOTS.client_relations.name}</span>
              <ToolCall name="draft_message" state="running" />
            </li>
          </ol>
        </Sec>
      </div>
    </div>
  );
}

// ───────────────────────────── scene 3: the fleet (console) ─────────────────────────────
function FleetScene() {
  const [handoff, setHandoff] = useState("03 to 04");
  const [picked, setPicked] = useState<BotId | null>(null);
  const pair = HANDOFFS.find((item) => item.label === handoff)?.pair ?? null;

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="ui-label mb-2.5">AI Workforce</p>
          <h2 className="ui-title text-[calc(1.75rem*var(--title-scale))]">Seven bots, one working, one handoff in flight</h2>
          <p className="mt-2 text-sm leading-6 text-ink-3" aria-live="polite">
            {picked ? `Selected: ${BOTS[picked].name}, ${BOTS[picked].role.toLowerCase()}.` : "Each tile is a button that opens the bot's inspector."}
          </p>
        </div>
        <Choice label="Handoff" value={handoff} onChange={setHandoff} options={HANDOFFS.map((item) => ({ id: item.label, label: item.label }))} />
      </header>
      <FleetFlow bots={FLEET} handoff={pair} onBotClick={setPicked} />
    </div>
  );
}

// ───────────────────────────── specimens: every component, every state ─────────────────────────────
function ToolCallSpecimen() {
  const [state, setState] = useState<NonNullable<ToolCallProps["state"]>>("ok");
  const [ms, setMs] = useState<number | null>(920);
  const timer = useRef<number | null>(null);
  const started = useRef(0);

  const run = (outcome: "ok" | "failed") => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    started.current = performance.now();
    setMs(null);
    setState("running");
    timer.current = window.setTimeout(() => {
      setMs(Math.round(performance.now() - started.current));
      setState(outcome);
    }, 1800);
  };

  return (
    <Sec title="ToolCall" note="One bot tool call. Running shows the wipe and a live timer; ok and failed are still.">
      <div className="grid gap-6 sm:grid-cols-2">
        <Case label="States">
          <div className="flex flex-wrap items-center gap-2">
            <ToolCall name="draft_message" state="running" />
            <ToolCall name="submit_extraction" durationMs={842} />
            <ToolCall name="review_proposal" durationMs={12400} />
            <ToolCall name="handoff" />
            <ToolCall name="execute_payment" state="failed" durationMs={30000} />
            <ToolCall name="lookup_source" state="failed" />
          </div>
        </Case>
        <Case label="Running, then settling">
          <div className="flex flex-wrap items-center gap-2">
            <ToolCall name="execute_payment" state={state} durationMs={ms} />
            <Button size="sm" variant="secondary" onClick={() => run("ok")}>
              Run
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run("failed")}>
              Run and fail
            </Button>
          </div>
        </Case>
      </div>
      <Case label="Twenty-four in a feed" className="mt-6">
        <div className="flex flex-wrap gap-1.5">
          {TOOL_NAMES.map((name, i) => (
            <ToolCall key={name} name={name} state={i === 9 ? "failed" : "ok"} durationMs={i % 5 === 4 ? null : 180 + ((i * 937) % 4200)} />
          ))}
        </div>
      </Case>
    </Sec>
  );
}

const TRACE = ["Read GL-20418 from Great Lakes Restaurant Supply", "Matched the vendor file and PO-1182", "Checked POL-B1 capitalization threshold"];

function ThinkingSpecimen() {
  const [working, setWorking] = useState(false);
  const [shown, setShown] = useState(TRACE.length);
  const timers = useRef<number[]>([]);

  const replay = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    setShown(1);
    setWorking(true);
    timers.current = [
      window.setTimeout(() => setShown(2), 1300),
      window.setTimeout(() => setShown(3), 2600),
      window.setTimeout(() => setWorking(false), 4100),
    ];
  };

  return (
    <Sec title="Thinking" note="A soft shimmer and a clock while working; folds to one line when done.">
      <div className="grid gap-6 sm:grid-cols-2">
        <Case label="Working">
          <Thinking label="Asking Grok about November margin" working />
        </Case>
        <Case label="Done, stored trace">
          <Thinking label="Checking the bill" working={false} doneLabel="Checked 3 rules in" elapsed={4.1} steps={TRACE} />
        </Case>
        <Case label="Done, nothing measured">
          <Thinking label="Answering" working={false} doneLabel="Answered from 3 ledgers" />
        </Case>
        <Case label="With a trace">
          <div className="flex min-h-24 flex-wrap items-start justify-between gap-3">
            <Thinking label="Checking the bill" working={working} doneLabel="Checked 3 rules in" steps={TRACE.slice(0, shown)} />
            <Button size="sm" variant="secondary" onClick={replay}>
              Replay
            </Button>
          </div>
        </Case>
      </div>
    </Sec>
  );
}

function WorkingRowSpecimen() {
  return (
    <Sec title="WorkingRow" note="A bot is working on this now: tile, what it is doing, a stopwatch from when it started.">
      <div className="divide-y divide-line border-y border-line">
        <WorkingRow className="py-3" bot="accounting" label="Reconciling the bank feed" detail="214 bank lines · WF-2040" since={SINCE.short} />
        <WorkingRow className="py-3" bot="document_intelligence" label="Reading GL-20418.pdf" since={SINCE.long} />
        <WorkingRow className="py-3" bot="Controller bot" label="Running close checks for November 2026" detail="Kerrytown Coffee Roasters · 9 checks" since={SINCE.hour} />
        <WorkingRow
          className="py-3"
          bot="cash_operations"
          label="Preparing a payment run of seven bills for Huron Valley HVAC, due Friday"
          detail="A long label and a long detail line both truncate instead of pushing the stopwatch out of the row"
          since={SINCE.short}
        />
        <WorkingRow className="py-3" label="Starting the routine" detail="No bot named yet: the loader stands in for the tile" since={SINCE.short} />
        <WorkingRow className="py-3" bot="learning" label="Testing RULE-014" detail="No start time: no stopwatch" />
      </div>
    </Sec>
  );
}

function WhoseMoveSpecimen() {
  return (
    <Sec title="WhoseMove" note="Marker plus words. Colour only where somebody has to act.">
      <div className="grid gap-6 sm:grid-cols-2">
        <Case label="Defaults">
          <div className="flex flex-col items-start gap-1.5">
            <WhoseMove who="bot" />
            <WhoseMove who="employee" />
            <WhoseMove who="client" />
            <WhoseMove who="blocked" />
            <WhoseMove who="done" />
          </div>
        </Case>
        <Case label="Own words, live">
          <div className="flex flex-col items-start gap-1.5">
            <WhoseMove who="bot" live label="Accounting is on it" />
            <WhoseMove who="employee" label="Needs you" />
            <WhoseMove who="client" label="Waiting on Maya Okafor" />
            <WhoseMove who="blocked" label="Bank details changed" />
            <WhoseMove who="done" label="Paid Nov 27" />
          </div>
        </Case>
      </div>
      <Case label="In a table" className="mt-6">
        <table className="w-full border-collapse text-left text-[0.8125rem] leading-5">
          <thead>
            <tr className="border-b border-line text-xs text-ink-3">
              <th className="py-2 pr-4 font-medium">Workflow</th>
              <th className="py-2 pr-4 font-medium">Client</th>
              <th className="py-2 font-medium">Whose move</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-ink-2">
            {(
              [
                ["WF-2031", "Kerrytown Coffee Roasters", <WhoseMove key="a" who="employee" label="Needs you" />],
                ["WF-2032", "Huron Valley HVAC", <WhoseMove key="b" who="client" />],
                ["WF-2033", "Northside Dental Studio", <WhoseMove key="c" who="bot" />],
                ["WF-2034", "Kerrytown Coffee Roasters", <WhoseMove key="d" who="blocked" />],
                ["WF-2029", "Huron Valley HVAC", <WhoseMove key="e" who="done" />],
              ] as [string, string, ReactNode][]
            ).map(([id, client, move]) => (
              <tr key={id}>
                <td className="py-2 pr-4 font-mono text-xs text-ink-3">{id}</td>
                <td className="py-2 pr-4">{client}</td>
                <td className="py-2">{move}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Case>
    </Sec>
  );
}

const PAYMENT_STATES: { status: PaymentStatus; label?: string; reference?: string }[] = [
  { status: "draft" },
  { status: "awaiting", label: "Needs your OK" },
  { status: "authorized" },
  { status: "paid", reference: "ACH-20261212-0071" },
  { status: "blocked", label: "Bank details changed" },
  { status: "declined" },
];

function PaymentSpecimen() {
  return (
    <Sec title="PaymentCard" note="Payee, the amount as the largest thing, ruled facts, the status in words, the actions in the footer.">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {PAYMENT_STATES.map(({ status, label, reference }) => (
          <Case key={status} label={`status="${status}"`}>
            <PaymentCard
              payee={BILL.vendor_name}
              amount={BILL.amount}
              memo={status === "blocked" ? "Remit-to account ends 9026; the vendor file says 4471." : BILL.description}
              status={status}
              statusLabel={label}
              rows={[
                { label: "Invoice", value: BILL.invoice_number, mono: true },
                { label: "Due", value: dateLong(BILL.due_date) },
                { label: "Reference", value: reference ?? null, mono: true },
              ]}
              footer={
                status === "awaiting" ? (
                  <>
                    <Button variant="secondary">Decline</Button>
                    <Button>Authorize</Button>
                  </>
                ) : status === "blocked" ? (
                  <Button variant="secondary">Call the vendor</Button>
                ) : undefined
              }
            />
          </Case>
        ))}
        <Case label="No status, no rows, a small amount">
          <PaymentCard payee="Huron Waste & Recycling" amount={148} memo="November pickup" />
        </Case>
        <Case label="A long payee, a large amount, a refund">
          <PaymentCard
            payee="Cordillera Green Coffee Importers of North America, LLC"
            amount={-1284036.5}
            status="draft"
            rows={[{ label: "Paid from", value: "Operating ····4471" }]}
          />
        </Case>
      </div>
    </Sec>
  );
}

function BotFlowSpecimen() {
  const [walk, setWalk] = useState(3);
  const [picked, setPicked] = useState<string | null>(null);
  const review = flowFromWorkflow({ steps: AT_REVIEW });
  const authorize = flowFromWorkflow({ steps: AT_AUTHORIZE });
  const close = flowFromWorkflow({ steps: CLOSE_RUNNING });
  const blocked = flowFromWorkflow({ steps: BLOCKED });
  const finished = flowFromWorkflow({ steps: FINISHED });
  const blueprint = WORKFLOW_BLUEPRINTS.ap_invoice;

  return (
    <Sec title="BotFlow" note="Travelled connectors are solid, the ones ahead dashed; the connector into the current step carries the beam.">
      <div className="space-y-8">
        <Case label="Eight steps, waiting on the accountant (two rows when the row would be tight)">
          <BotFlow nodes={review.nodes} activeId={review.activeId} />
        </Case>
        <Case label="Waiting on the client">
          <BotFlow nodes={authorize.nodes} activeId={authorize.activeId} />
        </Case>
        <Case label='A bot at work · size="sm"'>
          <BotFlow nodes={close.nodes} activeId={close.activeId} size="sm" />
        </Case>
        <Case label="Blocked: no beam, nothing is moving">
          <BotFlow nodes={blocked.nodes} activeId={blocked.activeId} />
        </Case>
        <Case label="Finished">
          <BotFlow nodes={finished.nodes} activeId={finished.activeId} size="sm" />
        </Case>
        <Case label="Blueprint, no status: a neutral map with guardrail classes">
          <BotFlow nodes={WORKFLOW_BLUEPRINTS.month_end_close} />
        </Case>
        <Case label="Blueprint walked with activeId alone">
          <BotFlow nodes={blueprint} activeId={blueprint[walk].id} onNodeClick={(id) => setWalk(blueprint.findIndex((node) => node.id === id))} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setWalk((i) => (i + 1) % blueprint.length)}>
              Next step
            </Button>
            <span className="text-xs leading-5 text-ink-3">or select a step</span>
          </div>
        </Case>
        <div className="grid gap-8 sm:grid-cols-2">
          <Case label="Three nodes">
            <BotFlow nodes={review.nodes.slice(1, 4)} />
          </Case>
          <Case label="Five nodes">
            <BotFlow nodes={close.nodes.slice(0, 5)} size="sm" />
          </Case>
        </div>
        <Case label="Nine nodes">
          <BotFlow
            nodes={[...authorize.nodes, { id: "archive", label: "Archive", actor: { kind: "system" }, status: "pending" }]}
            activeId={authorize.activeId}
            size="sm"
          />
        </Case>
        <div className="grid gap-8 sm:grid-cols-2">
          <Case label='orientation="vertical"'>
            <BotFlow nodes={review.nodes.slice(0, 5)} orientation="vertical" />
          </Case>
          <div className="space-y-8">
            <Case label="showLabels={false}">
              <BotFlow nodes={review.nodes} showLabels={false} />
            </Case>
            <Case label='showLabels={false} · size="sm" · fixed width'>
              <BotFlow nodes={authorize.nodes} showLabels={false} size="sm" className="w-56" />
            </Case>
            <Case label="animate={false}: the live connector stands still">
              <BotFlow nodes={close.nodes.slice(0, 4)} animate={false} size="sm" />
            </Case>
            <Case label="Buttons">
              <BotFlow nodes={review.nodes.slice(2, 5)} onNodeClick={setPicked} size="sm" />
              <p className="mt-2 text-xs leading-5 text-ink-3" aria-live="polite">
                {picked ? `Selected: ${picked}` : "Nothing selected"}
              </p>
            </Case>
          </div>
        </div>
        <Case label='orientation="horizontal" in a narrow scroller: the beam stays on its connector while it scrolls'>
          <div data-scroller="flow" className="max-w-md rounded-[var(--r-card)] border border-line bg-surface p-4">
            <BotFlow nodes={review.nodes} activeId={review.activeId} orientation="horizontal" size="sm" />
          </div>
        </Case>
      </div>
    </Sec>
  );
}

function FleetSpecimen() {
  const [picked, setPicked] = useState<BotId | null>(null);
  return (
    <Sec title="FleetFlow" note="Stacked below 56rem of its own width. Every state: idle, working, waiting on either person, paused, blocked.">
      <FleetFlow
        bots={[
          { id: "chief_of_staff", state: "working", detail: "Planning the November close for three clients" },
          { id: "client_relations", state: "idle" },
          { id: "document_intelligence", state: "blocked", detail: "GL-20418.pdf: page 2 is unreadable" },
          { id: "accounting", state: "waiting", detail: "Entry JE-00418 is with Jordan Reyes" },
          { id: "controller", state: "idle" },
          { id: "cash_operations", state: "waiting", waitsOn: "client", detail: "Payment run needs Maya Okafor" },
          { id: "learning", state: "paused" },
        ]}
        handoff={{ from: "chief_of_staff", to: "accounting" }}
        onBotClick={setPicked}
      />
      <p className="mt-3 text-xs leading-5 text-ink-3" aria-live="polite">
        {picked ? `Selected: ${BOTS[picked].name}` : "Nothing selected"}
      </p>
    </Sec>
  );
}

function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-4 py-8 sm:p-8">
      <p className="ui-label mb-6 flex items-center gap-2">
        <span aria-hidden="true" className="size-1.5 rounded-[2px] bg-accent" />
        Theme · {theme}
      </p>
      <div className="space-y-12">
        <ToolCallSpecimen />
        <ThinkingSpecimen />
        <WorkingRowSpecimen />
        <WhoseMoveSpecimen />
        <PaymentSpecimen />
        <BotFlowSpecimen />
        <FleetSpecimen />
        {theme === "console" ? (
          <Sec title="Paper inside the console" note="The employee portal previewing the client's view: a nested theme scope.">
            <ThemeScope theme="paper" className="rounded-[var(--r-card)] border border-line bg-canvas p-5">
              <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
                <div className="min-w-0 space-y-5">
                  <WhoseMove who="client" label="Needs your OK" />
                  <BotFlow nodes={flowFromWorkflow({ steps: AT_AUTHORIZE }, { viewer: "client" }).nodes.slice(2, 6)} orientation="vertical" size="sm" />
                  <div className="flex flex-wrap gap-1.5">
                    <ToolCall name="prepare_payment" durationMs={640} />
                    <ToolCall name="request_client_authorization" state="running" />
                  </div>
                </div>
                <PaymentCard
                  payee={BILL.vendor_name}
                  amount={BILL.amount}
                  status="awaiting"
                  statusLabel="Needs your OK"
                  rows={[{ label: "Due", value: dateLong(BILL.due_date) }]}
                  footer={
                    <>
                      <Button variant="secondary">Decline</Button>
                      <Button>Authorize</Button>
                    </>
                  }
                />
              </div>
            </ThemeScope>
          </Sec>
        ) : null}
      </div>
    </ThemeScope>
  );
}

export default function FxAgenticPage() {
  return (
    <div className="min-h-dvh">
      <ThemeScope theme="console" root className="border-b border-line bg-canvas px-4 py-5 sm:px-8">
        <p className="ui-label mb-2">Arbor Ledger design system · bots, decisions, money</p>
        <p className="max-w-3xl text-[0.8125rem] leading-5 text-ink-2">
          The parts that show bots working, people deciding and money moving: <span className="text-ink">BotFlow</span>,{" "}
          <span className="text-ink">FleetFlow</span>, <span className="text-ink">ToolCall</span>, <span className="text-ink">Thinking</span>,{" "}
          <span className="text-ink">WorkingRow</span>, <span className="text-ink">WhoseMove</span> and <span className="text-ink">PaymentCard</span>. Import
          them from <span className="font-mono text-xs text-ink">@/components/fx</span>.{" "}
          <Link href="/design" className="-my-1.5 inline-block py-1.5 text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink-3">
            Back to the reference
          </Link>
        </p>
      </ThemeScope>

      <ThemeScope theme="paper" className="border-b border-line bg-canvas">
        <div data-scene="authorize" className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-14">
          <AuthorizeScene />
        </div>
      </ThemeScope>

      <ThemeScope theme="console" className="border-b border-line bg-canvas">
        <div data-scene="workflow" className="mx-auto max-w-[100rem] px-4 py-8 sm:px-8 sm:py-10">
          <WorkflowScene />
        </div>
      </ThemeScope>

      <ThemeScope theme="console" className="border-b border-line bg-canvas">
        <div data-scene="fleet" className="mx-auto max-w-[100rem] px-4 py-8 sm:px-8 sm:py-10">
          <FleetScene />
        </div>
      </ThemeScope>

      <ThemeScope theme="paper" className="border-b border-line bg-canvas">
        <div data-scene="fleet-paper" className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
          <p className="ui-label mb-6">The same fleet on paper, at rest</p>
          <FleetFlow bots={FLEET.map((entry) => ({ ...entry, state: entry.id === "accounting" ? "working" : entry.state }))} />
        </div>
      </ThemeScope>

      <div className="flex flex-col xl:flex-row">
        <Specimen theme="paper" />
        <Specimen theme="console" />
      </div>
    </div>
  );
}
