"use client";

/**
 * Vendor test bench: the React Bits "confirm" set (deliberate gestures, status marks, toasts, the assistant composer)
 * in both themes. Reference for docs/vendor/reactbits-confirm.md. Not linked from the product navigation.
 */
import { useRef, useState, type ReactNode } from "react";
import { Check, FileText, Lock, OctagonPause, Paperclip, Stamp } from "lucide-react";
import { Button } from "@/components/ui";
import { CallChip, type CallChipStatus } from "@/components/vendor/reactbits/CallChip";
import { FuseButton } from "@/components/vendor/reactbits/FuseButton";
import { HoldButton } from "@/components/vendor/reactbits/HoldButton";
import { LatticeLoader, type LatticeStatus } from "@/components/vendor/reactbits/LatticeLoader";
import { PromptBar } from "@/components/vendor/reactbits/PromptBar";
import { SlideCommit } from "@/components/vendor/reactbits/SlideCommit";
import { StatusMark, type StatusMarkStatus } from "@/components/vendor/reactbits/StatusMark";
import { SwipeToast } from "@/components/vendor/reactbits/SwipeToast";
import { TearTicket } from "@/components/vendor/reactbits/TearTicket";
import { ThoughtLine } from "@/components/vendor/reactbits/ThoughtLine";
import { BOTS } from "@/lib/bots";
import { ThemeScope, type ThemeName } from "@/lib/theme";

function Section({ id, label, note, children }: { id: string; label: string; note?: string; children: ReactNode }) {
  return (
    <section data-demo={id} className="border-t border-line py-7">
      <div className="mb-4 flex items-baseline justify-between gap-6">
        <p className="ui-label">{label}</p>
        {note ? <p className="max-w-[26rem] text-right text-xs text-ink-3">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/* ── HoldButton ── */
function HoldDemo() {
  const [fired, setFired] = useState(0);
  const [taps, setTaps] = useState(0);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef(0);
  const nudge = () => {
    setTaps((n) => n + 1);
    setHint(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(false), 1800);
  };
  return (
    <div className="space-y-4">
      <div className="ui-card ui-card-pad">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="ui-label">Payment authorization</p>
            <p className="mt-1 truncate font-medium text-ink">Great Lakes Restaurant Supply</p>
            <p className="ui-mono mt-0.5 text-xs text-ink-3">INV-20418 · Operating ··4471 · due Dec 12</p>
          </div>
          <p className="ui-figure text-2xl">$8,450.00</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <HoldButton
            icon={<Lock size={15} />}
            doneIcon={<Check size={15} />}
            doneLabel="Authorized"
            holdTime={1400}
            resetAfter={0}
            onHold={() => setFired((n) => n + 1)}
            onTap={nudge}
          >
            Hold to authorize $8,450.00
          </HoldButton>
          <p className="text-xs text-ink-3" aria-live="polite">
            {hint
              ? "Keep holding to authorize."
              : fired
                ? "Authorized. ACH-20261201-0071 is queued."
                : "Press and hold, or hold Space."}
          </p>
        </div>
        <p className="ui-mono mt-3 text-[11px] text-ink-3" data-demo="hold-count">
          onHold × {fired} · onTap × {taps}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <HoldButton size="sm" fillDirection="up" icon={<Stamp size={14} />} doneLabel="November signed off">
          Hold to sign off November
        </HoldButton>
        <HoldButton
          size="sm"
          fillColor="var(--danger)"
          fillTextColor="var(--on-solid)"
          icon={<OctagonPause size={14} />}
          doneLabel="All bots paused"
        >
          Hold to pause all bots
        </HoldButton>
        <HoldButton size="sm" disabled>
          Hold to release payroll
        </HoldButton>
      </div>
    </div>
  );
}

/* ── SlideCommit ── */
function SlideDemo() {
  const [log, setLog] = useState("Nothing sent yet.");
  return (
    <div>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <div data-demo="slide-ok">
          <SlideCommit
            label="Slide to authorize"
            doneLabel="Authorized"
            width={292}
            holdMs={0}
            onConfirm={() => new Promise((resolve) => window.setTimeout(resolve, 900))}
            onDone={() => setLog("Authorized $8,450.00 to Great Lakes Restaurant Supply.")}
          />
          <p className="ui-label mt-2">Resolves after 0.9s, stays done</p>
        </div>
        <div data-demo="slide-fail">
          <SlideCommit
            label="Slide to pay 3 bills"
            errorLabel="Bank declined"
            width={292}
            onConfirm={() =>
              new Promise((_, reject) => window.setTimeout(() => reject(new Error("declined")), 900))
            }
            onError={() => setLog("Payment run failed: the bank declined the batch.")}
          />
          <p className="ui-label mt-2">Rejects, shakes, returns</p>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-3" aria-live="polite">
        {log}
      </p>
    </div>
  );
}

/* ── StatusMark ── */
const STATUSES: { status: StatusMarkStatus; label: string }[] = [
  { status: "pending", label: "Queued" },
  { status: "running", label: "Bot working" },
  { status: "done", label: "Done" },
  { status: "waiting-employee", label: "Needs the firm" },
  { status: "waiting-client", label: "Needs the client" },
  { status: "blocked", label: "Blocked" },
  { status: "failed", label: "Failed" },
  { status: "cancelled", label: "Cancelled" },
];

const WORKFLOW: { label: string; actor: string; active: StatusMarkStatus }[] = [
  { label: "Read invoice INV-20418", actor: BOTS.document_intelligence.name, active: "running" },
  { label: "Match vendor file and PO-1182", actor: BOTS.accounting.name, active: "running" },
  { label: "Check POL-B1 capitalization threshold", actor: BOTS.controller.name, active: "running" },
  { label: "Review the coding to 1500 Equipment", actor: "Accountant", active: "waiting-employee" },
  { label: "Authorize $8,450.00", actor: "Client", active: "waiting-client" },
  { label: "Execute ACH payment", actor: BOTS.cash_operations.name, active: "running" },
];

function StatusDemo() {
  const [stage, setStage] = useState(3);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-x-4 gap-y-3">
        {STATUSES.map((s) => (
          <StatusMark key={s.status} status={s.status} label={s.label} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {[14, 16, 20].map((size) => (
          <div key={size} className="flex items-center gap-2.5">
            <span className="ui-label w-8">{size}px</span>
            {STATUSES.map((s) => (
              <StatusMark key={s.status} status={s.status} size={size} />
            ))}
            <StatusMark status="running" progress={0.62} size={size} />
          </div>
        ))}
      </div>
      <div className="ui-card">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <p className="ui-mono text-xs text-ink-3">WF-2016 · Great Lakes Restaurant Supply</p>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setStage(0)}>
              Restart
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setStage((n) => Math.min(WORKFLOW.length, n + 1))}>
              Advance step
            </Button>
          </div>
        </div>
        <ul className="divide-y divide-line">
          {WORKFLOW.map((step, i) => (
            <li key={step.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <StatusMark
                status={i < stage ? "done" : i === stage ? step.active : "pending"}
                label={step.label}
                className="text-ink"
              />
              <span className="ui-label shrink-0">{step.actor}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 px-4 py-2.5">
            <StatusMark status="blocked" label="Verify Packline remit-to change (··4471 vs ··9026)" className="text-ink" />
            <span className="ui-label shrink-0">Class D</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

/* ── LatticeLoader ── */
function LatticeDemo() {
  const [status, setStatus] = useState<LatticeStatus>("working");
  return (
    <div className="space-y-4">
      <div className="ui-card flex flex-wrap items-center justify-between gap-4 px-4 py-3">
        <LatticeLoader
          status={status}
          label={`${BOTS.document_intelligence.name} · reading invoice`}
          doneLabel="Extracted 14 fields in"
          errorLabel="Could not read page 2 after"
        />
        <div className="flex flex-wrap gap-1.5">
          {(["working", "done", "error"] as const).map((s) => (
            <Button key={s} size="sm" variant={status === s ? "secondary" : "ghost"} onClick={() => setStatus(s)}>
              {s}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-ink-2">
        <LatticeLoader grid={4} pattern="sweep" shape="square" label={`${BOTS.controller.name} · running close checks`} />
        <LatticeLoader pattern="snake" label={`${BOTS.accounting.name} · reconciling`} showTimer={false} />
        <LatticeLoader status="done" elapsed={4.1} doneLabel="Reconciled 41 transactions in" />
        <LatticeLoader status="error" elapsed={12.4} errorLabel="Bank feed timed out after" />
      </div>
    </div>
  );
}

/* ── ThoughtLine ── */
const TRACE = [
  "Read INV-20418 from Great Lakes Restaurant Supply",
  "Matched the vendor file and PO-1182",
  "Checking POL-B1 capitalization threshold",
];

function ThoughtDemo() {
  const [run, setRun] = useState(0);
  return (
    <div className="space-y-4">
      <div className="ui-card flex items-start justify-between gap-4 px-4 py-3">
        <ThoughtLine key={run} label="Thinking…" doneLabel="Checked 3 rules in" steps={TRACE} settleAfter={4.1} />
        <Button size="sm" variant="ghost" onClick={() => setRun((n) => n + 1)}>
          Replay
        </Button>
      </div>
      <div className="flex flex-wrap items-start gap-x-10 gap-y-3 text-ink-2">
        <ThoughtLine label="Asking Grok…" />
        <ThoughtLine working={false} elapsed={12.4} doneLabel="Answered from 3 ledgers in" steps={TRACE} />
        <ThoughtLine label="Drafting the close memo…" glyph="sparkle" showTimer={false} />
      </div>
    </div>
  );
}

/* ── CallChip ── */
function CallChipDemo() {
  const [pay, setPay] = useState<CallChipStatus>("error");
  const [run, setRun] = useState(0);
  const retry = () => {
    setPay("running");
    window.setTimeout(() => setPay("done"), 1600);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" key={run}>
        <CallChip icon="file" name="submit_extraction" argument="INV-20418" status="done" durationMs={842} />
        <CallChip icon="search" name="review_proposal" argument="WF-2016" status="running" expectedMs={6000} />
        <CallChip name="execute_payment" argument="ACH $8,450.00" status={pay} onRetry={retry} />
        <CallChip name="post_journal_entry" argument="JE-1107" status="idle" />
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => setRun((n) => n + 1)}>
          Restart timers
        </Button>
        <p className="text-xs text-ink-3">The failed chip is a retry button: click it, or Tab to it and press Enter.</p>
      </div>
    </div>
  );
}

/* ── TearTicket ── */
function Voucher({ paid }: { paid: boolean }) {
  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="ui-label">Payment voucher</p>
          <p className="mt-1 truncate text-[15px] font-medium text-ink">Great Lakes Restaurant Supply</p>
        </div>
        <span className={`ui-badge ${paid ? "ui-tone-emerald" : "ui-tone-blue"}`}>
          <span className="ui-badge-dot" />
          {paid ? "Paid" : "Scheduled"}
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="ui-figure text-[26px]">$8,450.00</p>
          <p className="ui-mono mt-1.5 text-[11px] whitespace-nowrap text-ink-3">INV-20418 · Operating ··4471</p>
        </div>
        <p className="ui-mono text-[11px] whitespace-nowrap text-ink-3">Dec 12</p>
      </div>
    </div>
  );
}

function Stub() {
  return (
    <div className="flex h-full flex-col justify-between p-4 pl-5">
      <p className="ui-label">Remittance</p>
      <div>
        <p className="ui-mono text-[11px] whitespace-nowrap text-ink">ACH-1212-0071</p>
        <p className="ui-mono mt-1 text-[11px] text-ink-3">to ··9026</p>
        <p className="ui-mono mt-1 text-[11px] text-ink-3">$8,450.00</p>
      </div>
    </div>
  );
}

function TicketDemo() {
  const [paid, setPaid] = useState(false);
  const [torn, setTorn] = useState(0);
  return (
    <div className="space-y-6">
      <div>
        <div data-demo="ticket-state">
          <TearTicket torn={paid} interactive={false} width={456} height={160} stubSize={132} holes={9} tornLabel="Paid" stub={<Stub />}>
            <Voucher paid={paid} />
          </TearTicket>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" variant="secondary" onClick={() => setPaid((p) => !p)}>
            {paid ? "Reset voucher" : "Mark paid"}
          </Button>
          <p className="text-xs text-ink-3">State-driven: the stub falls when the payment settles.</p>
        </div>
      </div>
      <div>
        <div data-demo="ticket-drag">
          <TearTicket
            key={torn}
            width={456}
            height={160}
            stubSize={132}
            holes={9}
            stubBackground="var(--well)"
            ariaLabel="Tear off the remittance stub"
            stub={<Stub />}
          >
            <Voucher paid={false} />
          </TearTicket>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" variant="ghost" onClick={() => setTorn((n) => n + 1)}>
            New voucher
          </Button>
          <p className="text-xs text-ink-3">Interactive: drag the stub away, or focus it and press Enter.</p>
        </div>
      </div>
    </div>
  );
}

/* ── SwipeToast ── */
function ToastDemo() {
  const [run, setRun] = useState(0);
  const [closed, setClosed] = useState("");
  const [fixed, setFixed] = useState(false);
  return (
    <div>
      <div key={run} className="-mt-2.5 flex flex-col">
        <SwipeToast
          inline
          tone="success"
          title="Payment authorized"
          description="$8,450.00 to Great Lakes Restaurant Supply leaves on Dec 12."
          duration={16000}
          onClose={(reason) => setClosed(`success toast closed: ${reason}`)}
        />
        <SwipeToast
          inline
          tone="warning"
          title="Receipt needed"
          description="$148.00 at Restaurant Depot on Nov 24 has no receipt."
          actionLabel="Upload"
          duration={24000}
          onClose={(reason) => setClosed(`warning toast closed: ${reason}`)}
        />
        <SwipeToast
          inline
          tone="info"
          title="Waiting on Maya"
          description="Asked the client to confirm the Packline bank change."
          closeButton
          duration={0}
          onClose={(reason) => setClosed(`info toast closed: ${reason}`)}
        />
        <SwipeToast
          inline
          tone="error"
          title="Payment blocked"
          description="Packline remit-to ends 4471, the vendor file says 9026."
          closeButton
          fuse="top"
          duration={32000}
          onClose={(reason) => setClosed(`error toast closed: ${reason}`)}
        />
        <SwipeToast inline title="November close started" duration={0} onClose={(reason) => setClosed(`neutral toast closed: ${reason}`)} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => setRun((n) => n + 1)}>
          Replay toasts
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setFixed(true)}>
          Show fixed toast
        </Button>
        <p className="text-xs text-ink-3" aria-live="polite">
          {closed || "Swipe down, press Escape, or let the fuse run out. Hover pauses the fuse."}
        </p>
      </div>
      {fixed ? (
        <SwipeToast
          tone="success"
          title="Close checklist saved"
          description="7 of 9 items are done for November."
          closeButton
          duration={6000}
          onClose={(reason) => {
            setFixed(false);
            setClosed(`fixed toast closed: ${reason}`);
          }}
        />
      ) : null}
    </div>
  );
}

/* ── PromptBar ── */
const SUGGESTIONS = ["Why is margin down this month?", "Which bills are due this week?", "What is blocking the November close?"];
const COMMANDS = [
  { key: "explain", name: "/explain", description: "Walk through how a number was built" },
  { key: "find", name: "/find", description: "Find a bill, payment or journal entry" },
  { key: "close", name: "/close", description: "Where the month-end close stands" },
];

function PromptDemo() {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <div data-demo="prompt-main" className="max-w-[32rem]">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setValue(s)}
              className="rounded-[var(--r-ctl)] border border-line bg-surface px-2.5 py-1 text-xs text-ink-2 transition-colors hover:border-line-2 hover:bg-surface-hover hover:text-ink"
            >
              {s}
            </button>
          ))}
        </div>
        <PromptBar
          value={value}
          onChange={setValue}
          busy={busy}
          onStop={() => setBusy(false)}
          placeholder="Ask Grok about Cedar & Vine's books"
          ariaLabel="Ask Grok"
          commands={COMMANDS}
          hint={
            <>
              Enter to send · <span className="ui-kbd">/</span> for commands
            </>
          }
          onSubmit={(text) => {
            setSent(text);
            setBusy(true);
            window.setTimeout(() => setBusy(false), 2400);
          }}
        />
        <p className="mt-2 text-xs text-ink-3" data-demo="prompt-sent" aria-live="polite">
          {sent ? `Sent: ${sent}` : "Controlled value. Enter sends, Shift+Enter adds a line."}
        </p>
      </div>
      <div className="grid max-w-[44rem] gap-4 sm:grid-cols-2">
        <div>
          <p className="ui-label mb-2">Disabled</p>
          <PromptBar disabled placeholder="Paused while November is locked" />
        </div>
        <div data-demo="prompt-extras">
          <p className="ui-label mb-2">Optional features, off by default</p>
          <PromptBar
            placeholder="Sources, model, effort, dictation"
            sources={[
              { key: "bills", name: "Open bills", description: "AP ledger", icon: <FileText /> },
              { key: "upload", name: "Attach a document", description: "PDF or image", icon: <Paperclip />, attach: true },
            ]}
            onAttach={() => "INV-20418.pdf"}
            models={[
              { key: "grok-4", name: "Grok 4", tag: "Default" },
              { key: "grok-fast", name: "Grok Fast", tag: "Quick" },
            ]}
            efforts={["Low", "Medium", "High"]}
            defaultEffort="High"
            onDictate={() =>
              new Promise<string>((resolve) => window.setTimeout(() => resolve("show me unpaid bills over five thousand"), 1200))
            }
            onSubmit={(text, detail) => setExtra(`${detail.model?.name ?? "?"} · ${detail.effort ?? "?"} · ${text}`)}
          />
          {extra ? <p className="ui-mono mt-2 text-[11px] text-ink-3">{extra}</p> : null}
        </div>
      </div>
    </div>
  );
}

/* ── FuseButton ── */
const SETUP = ["Connect the operating bank feed", "Upload last year's trial balance", "Confirm who can authorize payments"];

function FuseDemo() {
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [run, setRun] = useState(0);
  return (
    <div>
      <ul key={run} className="ui-card divide-y divide-line">
        {SETUP.map((label, i) => (
          <li key={label} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <StatusMark status={done[i] ? "done" : "waiting-employee"} label={label} className="text-ink" />
            <FuseButton
              size="sm"
              label="Mark done"
              doneLabel="Done"
              settle="stay"
              fuse={i === 1 ? "bottom" : "outline"}
              undoWindow={i === 0 ? 6000 : 4000}
              onCommit={() => setDone((d) => ({ ...d, [i]: true }))}
              onUndo={() => setDone((d) => ({ ...d, [i]: false }))}
            />
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setDone({});
            setRun((n) => n + 1);
          }}
        >
          Reset steps
        </Button>
        <p className="text-xs text-ink-3">Commits on press; Undo (or Escape) is live until the fuse burns out. Hover pauses it.</p>
      </div>
    </div>
  );
}

function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-8 pt-8 pb-16">
      <header className="pb-7">
        <p className="ui-label">Vendor · React Bits · rb-confirm · {theme}</p>
        <h1 className="ui-title mt-2 text-[calc(1.5rem*var(--title-scale))]">Deliberate gestures and live status</h1>
        <p className="mt-2 max-w-[34rem] text-sm text-ink-2">
          Ten vendored pieces, re-coloured from the tokens. Accent means the machine has it, amber the firm, blue the
          client, red blocked.
        </p>
      </header>

      <Section id="hold" label="HoldButton" note="Anything that moves money or locks the books. A tap does nothing but ask you to keep holding.">
        <HoldDemo />
      </Section>
      <Section id="slide" label="SlideCommit" note="The same moments on touch screens. Arrow keys and End work too.">
        <SlideDemo />
      </Section>
      <Section id="status" label="StatusMark" note="One glyph for a workflow step or bot task, 14 to 20px.">
        <StatusDemo />
      </Section>
      <Section id="lattice" label="LatticeLoader" note="A bot is working: lattice, label, stopwatch.">
        <LatticeDemo />
      </Section>
      <Section id="thought" label="ThoughtLine" note="Reasoning trace header; folds to a one-line summary when it settles.">
        <ThoughtDemo />
      </Section>
      <Section id="chip" label="CallChip" note="One bot tool call with a live timer.">
        <CallChipDemo />
      </Section>
      <Section id="ticket" label="TearTicket" note="Payment voucher with a remittance stub.">
        <TicketDemo />
      </Section>
      <Section id="toast" label="SwipeToast" note="Toast look: tone, description, action, fuse for the time left.">
        <ToastDemo />
      </Section>
      <Section id="prompt" label="PromptBar" note="Composer for the Ask Grok panel.">
        <PromptDemo />
      </Section>
      <Section id="fuse" label="FuseButton" note="An action whose done state carries its own undo.">
        <FuseDemo />
      </Section>
    </ThemeScope>
  );
}

export default function RbConfirmShowcase() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
