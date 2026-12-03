"use client";

/**
 * Vendor reference: the React Bits control set (components/vendor/reactbits) in both themes, with Arbor Ledger content.
 * Test bench and usage reference; not linked from the product navigation. Docs: docs/vendor/reactbits-controls.md
 */
import { useState, type ReactNode } from "react";
import {
  Banknote,
  BookOpenCheck,
  Building2,
  FileSearch,
  FileText,
  Landmark,
  LayoutGrid,
  List,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserRound,
} from "lucide-react";
import { ThemeScope, type ThemeName } from "@/lib/theme";
import { AnimatedList, type AnimatedListEntry } from "@/components/vendor/reactbits/AnimatedList";
import { BellToggle } from "@/components/vendor/reactbits/BellToggle";
import { BranchedMenu, type BranchedMenuItem } from "@/components/vendor/reactbits/BranchedMenu";
import { Counter } from "@/components/vendor/reactbits/Counter";
import { CountUp } from "@/components/vendor/reactbits/CountUp";
import { GlideSelect } from "@/components/vendor/reactbits/GlideSelect";
import { JellyRadio } from "@/components/vendor/reactbits/JellyRadio";
import { RubberSegment } from "@/components/vendor/reactbits/RubberSegment";
import { ScrubField } from "@/components/vendor/reactbits/ScrubField";
import { SpringCheck } from "@/components/vendor/reactbits/SpringCheck";
import { SquishSwitch } from "@/components/vendor/reactbits/SquishSwitch";
import { Step, Stepper } from "@/components/vendor/reactbits/Stepper";
import { WarmTooltip, WarmTooltipGroup } from "@/components/vendor/reactbits/WarmTooltip";

const usd = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

function Block({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-6">
      <div className="mb-4 flex items-baseline justify-between gap-6">
        <p className="ui-label shrink-0">{name}</p>
        <p className="text-right text-xs text-ink-3">{note}</p>
      </div>
      {children}
    </section>
  );
}

/* ── SpringCheck ── */
const CLOSE_STEPS = [
  { id: "bank", label: "Reconcile Chase operating ••4471", owner: "Cash Operations" },
  { id: "uncat", label: "Clear 3 uncategorized transactions", owner: "Accounting" },
  { id: "accrual", label: "Post the payroll accrual", owner: "Accounting" },
  { id: "dep", label: "Run depreciation on POL-B1 assets", owner: "Accounting" },
  { id: "lock", label: "Review and lock November", owner: "Controller" },
];

function CloseChecklist() {
  const [done, setDone] = useState<Record<string, boolean>>({ bank: true, uncat: true });
  const count = CLOSE_STEPS.filter((s) => done[s.id]).length;
  return (
    <div className="ui-card">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <p className="text-sm font-medium text-ink">Month-end close · November</p>
        <p className="ui-mono text-xs text-ink-3">
          {count}/{CLOSE_STEPS.length}
        </p>
      </div>
      <ul>
        {CLOSE_STEPS.map((step) => (
          <li key={step.id} className="flex items-center justify-between gap-4 border-b border-line px-4 last:border-b-0">
            <SpringCheck
              label={step.label}
              checked={Boolean(done[step.id])}
              onChange={(next) => setDone((prev) => ({ ...prev, [step.id]: next }))}
            />
            <span className="ui-label shrink-0">{step.owner}</span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-4 px-4">
          <SpringCheck label="File the sales-tax return" disabled />
          <span className="ui-label shrink-0">Waiting on client</span>
        </li>
      </ul>
    </div>
  );
}

/* ── SquishSwitch ── */
function PolicySwitches() {
  const [autoApprove, setAutoApprove] = useState(true);
  const [paused, setPaused] = useState(false);
  return (
    <div className="ui-card divide-y divide-line">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Auto-approve recurring vendors</p>
          <p className="text-xs text-ink-3">POL-A2 · under the limit, confidence above 0.85</p>
        </div>
        <SquishSwitch checked={autoApprove} onChange={setAutoApprove} ariaLabel="Auto-approve recurring vendors" />
      </div>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Pause the Cash Operations bot</p>
          <p className="text-xs text-ink-3">{paused ? "Paused. Payment runs wait for you." : "Running. Next payment run 16:00."}</p>
        </div>
        <SquishSwitch checked={paused} onChange={setPaused} ariaLabel="Pause the Cash Operations bot" />
      </div>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <SquishSwitch defaultChecked label="Learning bot may propose rule changes" className="text-sm text-ink-2" />
        <SquishSwitch disabled defaultChecked ariaLabel="Locked by the firm" />
      </div>
    </div>
  );
}

/* ── RubberSegment ── */
function Segments() {
  const [period, setPeriod] = useState("This month");
  const [view, setView] = useState("board");
  const [portal, setPortal] = useState("client");
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <RubberSegment
        aria-label="Period"
        items={["This month", "Last month", "Quarter"]}
        value={period}
        onChange={setPeriod}
      />
      <RubberSegment
        aria-label="View"
        size="sm"
        equalSlots={false}
        value={view}
        onChange={setView}
        items={[
          { value: "board", label: "Board", icon: <LayoutGrid size={13} /> },
          { value: "list", label: "List", icon: <List size={13} /> },
        ]}
      />
      <RubberSegment
        aria-label="Portal"
        size="lg"
        value={portal}
        onChange={setPortal}
        items={[
          { value: "client", label: "Client portal" },
          { value: "employee", label: "Employee portal" },
        ]}
      />
      <RubberSegment aria-label="Disabled period" size="sm" items={["Open", "Locked"]} defaultValue="Locked" disabled />
      <p className="ui-mono w-full text-xs text-ink-3">
        period={period} · view={view} · portal={portal}
      </p>
    </div>
  );
}

/* ── ScrubField ── */
function Thresholds() {
  const [limit, setLimit] = useState(5000);
  const [capex, setCapex] = useState(2500);
  const [confidence, setConfidence] = useState(0.85);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 pt-5">
        <ScrubField
          label="Auto-approve limit"
          suffix="USD"
          value={limit}
          onChange={setLimit}
          min={0}
          max={25000}
          step={50}
          sensitivity={3}
          className="w-64"
        />
        <ScrubField
          label="Capitalize from"
          suffix="USD"
          value={capex}
          onChange={setCapex}
          min={500}
          max={10000}
          step={100}
          sensitivity={4}
          showDirty
          defaultValue={2500}
          className="w-56"
        />
        <ScrubField
          label="Confidence"
          value={confidence}
          onChange={setConfidence}
          min={0.5}
          max={1}
          step={0.01}
          sensitivity={4}
          size="sm"
          className="w-36"
        />
        <ScrubField label="Locked" suffix="USD" defaultValue={1000} max={5000} size="sm" disabled className="w-36" />
      </div>
      <p className="ui-mono text-xs text-ink-3">
        POL-A2 limit {usd(limit)} · POL-B1 threshold {usd(capex)} · confidence {confidence.toFixed(2)}
      </p>
    </div>
  );
}

/* ── WarmTooltip ── */
const GUARDRAILS = [
  { id: "A", tone: "ui-tone-emerald", label: "A · Automate", tip: "The bot posts it. You see it in the log." },
  { id: "B", tone: "ui-tone-amber", label: "B · Employee review", tip: "Waits for someone at the firm." },
  { id: "C", tone: "ui-tone-blue", label: "C · Client authorize", tip: "Waits for the client to say yes." },
  { id: "D", tone: "ui-tone-rose", label: "D · Blocked", tip: "Stopped by policy. Nothing moves." },
];

function Tooltips() {
  return (
    <WarmTooltipGroup>
      <div className="flex flex-wrap items-center gap-2">
        {GUARDRAILS.map((g) => (
          <WarmTooltip key={g.id} content={g.tip}>
            <button type="button" className={`ui-badge ${g.tone}`}>
              <span className="ui-badge-dot" />
              {g.label}
            </button>
          </WarmTooltip>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <WarmTooltip content="Great Lakes Restaurant Supply Co. · remit to PO Box 4471, Chicago IL" side="bottom">
          <span tabIndex={0} className="block max-w-44 truncate rounded-sm text-sm text-ink-2">
            Great Lakes Restaurant Supply Co. · remit to PO Box 4471, Chicago IL
          </span>
        </WarmTooltip>
        <WarmTooltip content="Sync bank feed" shortcut="R" showFuse>
          <button type="button" className="ui-iconbtn ui-iconbtn-outline" aria-label="Sync bank feed">
            <RefreshCw size={16} />
          </button>
        </WarmTooltip>
        <WarmTooltip
          side="right"
          size="sm"
          content={
            <span className="block w-56 py-0.5 whitespace-normal">
              POL-B1 capitalises purchases from $2,500. This one is $8,450.00, so it becomes a fixed asset and needs an
              employee to confirm the useful life.
            </span>
          }
        >
          <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost">
            <ShieldAlert size={14} />
            Why class B?
          </button>
        </WarmTooltip>
      </div>
    </WarmTooltipGroup>
  );
}

/* ── GlideSelect ── */
function Pickers() {
  const [client, setClient] = useState("harbor");
  const [period, setPeriod] = useState("2026-11");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <GlideSelect
        ariaLabel="Client"
        value={client}
        onChange={setClient}
        menuWidth={248}
        options={[
          { value: "harbor", label: "Harbor Coffee Roasters", tag: "C-014" },
          { value: "northside", label: "Northside Dental Group", tag: "C-021" },
          { value: "lumen", label: "Lumen Design Studio", tag: "C-033" },
          { value: "ridge", label: "Ridgeline Outfitters", tag: "C-040" },
        ]}
      />
      <GlideSelect
        ariaLabel="Period"
        size="sm"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "2026-11", label: "November 2026", tag: "open" },
          { value: "2026-10", label: "October 2026", tag: "locked" },
          { value: "2026-09", label: "September 2026", tag: "locked" },
          { value: "2026-q3", label: "Q3 2026" },
        ]}
      />
      <GlideSelect ariaLabel="Payment rail" placeholder="Payment rail" options={["ACH", "Check", "Wire"]} align="right" />
      <GlideSelect ariaLabel="Entity" options={["Harbor Coffee LLC"]} defaultValue="Harbor Coffee LLC" disabled />
    </div>
  );
}

/* ── BranchedMenu ── */
const WORKFLOW: BranchedMenuItem[] = [
  {
    label: "1 · Read the bill",
    children: [
      { value: "extract_document", label: "extract_document", icon: <FileSearch size={15} /> },
      { value: "match_vendor", label: "match_vendor", icon: <Building2 size={15} /> },
    ],
  },
  {
    label: "2 · Code and check",
    children: [
      { value: "propose_journal_entry", label: "propose_journal_entry", icon: <BookOpenCheck size={15} /> },
      { value: "check_policy", label: "check_policy · POL-B1", icon: <ShieldCheck size={15} /> },
    ],
  },
  {
    label: "3 · Pay",
    children: [
      { value: "prepare_payment", label: "prepare_payment", icon: <Banknote size={15} /> },
      { value: "execute_payment", label: "execute_payment", icon: <Send size={15} /> },
    ],
  },
  { label: "4 · Reconcile", value: "reconcile_bank" },
];

const NAVIGATION: BranchedMenuItem[] = [
  {
    label: "Books",
    children: [
      { value: "ledger", label: "General ledger" },
      { value: "bills", label: "Bills" },
      { value: "payments", label: "Payments" },
    ],
  },
  {
    label: "Close",
    children: [
      { value: "checklist", label: "Checklist" },
      { value: "recs", label: "Reconciliations" },
    ],
  },
  { label: "Policies", value: "policies" },
];

function Menus() {
  const [tool, setTool] = useState("check_policy");
  return (
    <div className="grid grid-cols-2 gap-6">
      <div>
        <p className="ui-mono mb-2 text-xs text-ink-3">WF-2016 · selected {tool}</p>
        <BranchedMenu
          items={WORKFLOW}
          defaultOpen={[0, 1]}
          defaultActive="check_policy"
          onSelect={setTool}
          fontSize={13}
          rowHeight={32}
          width={280}
          className="font-mono"
        />
      </div>
      <div>
        <p className="ui-mono mb-2 text-xs text-ink-3">Grouped navigation</p>
        <BranchedMenu items={NAVIGATION} defaultOpen={0} defaultActive="bills" rowHeight={32} indent={34} />
      </div>
    </div>
  );
}

/* ── BellToggle ── */
function Bells() {
  const [watching, setWatching] = useState(true);
  const [count, setCount] = useState(2);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <BellToggle
        pressed={watching}
        onChange={setWatching}
        offLabel="Notify me when the close is ready"
        onLabel="You'll hear when it's ready"
        count={count}
      />
      <button type="button" className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setCount((c) => c + 1)}>
        New decision arrives
      </button>
      <BellToggle size="sm" offLabel="Watch this vendor" onLabel="Watching" badge={false} />
      <BellToggle size="sm" offLabel="Watch" onLabel="Watching" disabled />
    </div>
  );
}

/* ── JellyRadio ── */
const DECISION_COPY: Record<string, string> = {
  approve: "Posts the entry and queues the payment.",
  correct: "You fix the coding. The Learning bot records why.",
  return: "Goes back to the client with a question.",
  reject: "Voids the bill. Nothing posts.",
};

function Decisions() {
  const [decision, setDecision] = useState("approve");
  return (
    <div className="space-y-2">
      <JellyRadio
        ariaLabel="Decision"
        value={decision}
        onChange={setDecision}
        items={[
          { value: "approve", label: "Approve" },
          { value: "correct", label: "Correct" },
          { value: "return", label: "Return" },
          { value: "reject", label: "Reject" },
        ]}
      />
      <p className="px-1.5 text-xs text-ink-3">{DECISION_COPY[decision]}</p>
      <JellyRadio
        ariaLabel="Payment rail"
        size="sm"
        defaultValue="ach"
        items={[
          { value: "ach", label: "ACH" },
          { value: "check", label: "Check" },
          { value: "wire", label: "Wire", disabled: true },
        ]}
      />
    </div>
  );
}

/* ── Counter ── */
function Odometers() {
  const [cash, setCash] = useState(74783.03);
  const [waiting, setWaiting] = useState(3);
  return (
    <div className="grid sm:grid-cols-[1.6fr_1fr] gap-4">
      <div className="ui-card ui-card-pad">
        <p className="ui-label mb-3">Cash in the bank</p>
        <Counter
          value={cash}
          format={{ style: "currency", currency: "USD" }}
          className="ui-figure text-[2.75rem]"
          padding={6}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="ui-btn ui-btn-sm ui-btn-secondary"
            onClick={() => setCash((c) => Math.round((c - 8450) * 100) / 100)}
          >
            Pay Great Lakes · 8,450.00
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-sm ui-btn-secondary"
            onClick={() => setCash((c) => Math.round((c + 31216.97) * 100) / 100)}
          >
            Deposit · 31,216.97
          </button>
        </div>
      </div>
      <div className="ui-card ui-card-pad">
        <p className="ui-label mb-3">Decisions waiting</p>
        <Counter value={waiting} className="ui-figure text-[2.75rem] text-warn-fg" padding={6} minDigits={2} />
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="ui-btn ui-btn-sm ui-btn-secondary"
            onClick={() => setWaiting((w) => Math.max(0, w - 1))}
          >
            Decide one
          </button>
          <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => setWaiting((w) => w + 8)}>
            8 arrive
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── CountUp ── */
function Kpis() {
  const [run, setRun] = useState(0);
  return (
    <div>
      <div key={run} className="grid grid-cols-4 divide-x divide-line rounded-[var(--r-card)] border border-line bg-surface">
        <div className="p-4">
          <p className="ui-label mb-2">Automation rate</p>
          <CountUp to={82} suffix="%" duration={1.4} className="ui-figure text-3xl" />
        </div>
        <div className="p-4">
          <p className="ui-label mb-2">Bills processed</p>
          <CountUp to={1284} separator="," duration={1.6} className="ui-figure text-3xl" />
        </div>
        <div className="p-4">
          <p className="ui-label mb-2">Hours returned</p>
          <CountUp to={46.5} decimals={1} duration={1.6} easing="expo" className="ui-figure text-3xl" />
        </div>
        <div className="p-4">
          <p className="ui-label mb-2">Paid this month</p>
          <CountUp to={25410} prefix="$" separator="," mode="roll" duration={1.8} className="ui-figure text-3xl" />
        </div>
      </div>
      <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost mt-3" onClick={() => setRun((n) => n + 1)}>
        <RefreshCw size={13} />
        Replay
      </button>
    </div>
  );
}

/* ── Stepper ── */
function Onboarding() {
  const [finished, setFinished] = useState(false);
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-6">
      <Stepper
        width="100%"
        onFinalStepCompleted={() => setFinished(true)}
        nextButtonText="Continue"
        completeButtonText="Finish setup"
        completedContent={
          <div className="py-2">
            <p className="text-sm font-medium text-ink">You&apos;re connected.</p>
            <p className="mt-1 text-sm text-ink-2">
              Document Intelligence is reading your first bill. The first decision lands in your to-do list in about a
              minute.
            </p>
          </div>
        }
      >
        <Step title="Connect bank" icon={<Landmark size={12} />}>
          <p className="text-sm font-medium text-ink">Connect your operating account</p>
          <p className="mt-1 text-sm text-ink-2">
            Read-only to start. Cash Operations uses the feed to match payments; nothing moves without a decision.
          </p>
          <div className="mt-3 flex items-center justify-between rounded-[var(--r-ctl)] border border-line bg-well px-3 py-2">
            <span className="text-sm text-ink">Chase Business Checking</span>
            <span className="ui-mono text-xs text-ink-3">••4471</span>
          </div>
        </Step>
        <Step title="First bill" icon={<Upload size={12} />}>
          <p className="text-sm font-medium text-ink">Upload your first bill</p>
          <p className="mt-1 text-sm text-ink-2">A PDF or a phone photo is enough. Forwarding to bills@ works too.</p>
          <div className="mt-3 flex items-center gap-2 rounded-[var(--r-ctl)] border border-dashed border-line-2 px-3 py-4 text-sm text-ink-3">
            <FileText size={15} />
            great-lakes-INV-20931.pdf
          </div>
        </Step>
        <Step title="Controller" icon={<UserRound size={12} />}>
          <p className="text-sm font-medium text-ink">Meet your controller</p>
          <p className="mt-1 text-sm text-ink-2">
            Maya Okafor reviews anything the bots flag as class B and signs off on each month-end close.
          </p>
        </Step>
      </Stepper>
      <div className="min-w-0 space-y-5">
        <div>
          <p className="ui-mono mb-2 text-xs text-ink-3">indicator=&quot;bars&quot; · frame=false · linear</p>
          <Stepper indicator="bars" frame={false} linear width="100%" initialStep={2} backButtonText="Back">
            <Step title="Connect bank">
              <p className="text-sm text-ink-2">Chase ••4471 connected.</p>
            </Step>
            <Step title="First bill">
              <p className="text-sm text-ink-2">Drop a bill to see it coded.</p>
            </Step>
            <Step title="Controller">
              <p className="text-sm text-ink-2">Maya signs off on the close.</p>
            </Step>
          </Stepper>
        </div>
        <p className="ui-mono text-xs text-ink-3">onFinalStepCompleted fired: {finished ? "yes" : "no"}</p>
      </div>
    </div>
  );
}

/* ── AnimatedList ── */
const QUEUE: AnimatedListEntry[] = [
  {
    id: "WF-2016",
    icon: <ShieldAlert size={15} />,
    title: "Great Lakes Restaurant Supply",
    description: "Class B · over the capitalization threshold",
    meta: "8,450.00",
  },
  {
    id: "WF-2017",
    icon: <Send size={15} />,
    title: "Cordillera Green Coffee",
    description: "Class C · client authorizes the payment",
    meta: "4,024.00",
  },
  {
    id: "WF-2019",
    icon: <Building2 size={15} />,
    title: "Packline Packaging",
    description: "Class D · remit-to bank details changed",
    meta: "1,136.50",
  },
  {
    id: "WF-2021",
    icon: <FileSearch size={15} />,
    title: "Receipt needed",
    description: "Card ••0387 · Nov 24 · no document",
    meta: "148.00",
  },
  {
    id: "WF-2022",
    icon: <BookOpenCheck size={15} />,
    title: "Payroll accrual",
    description: "Month-end close · propose_journal_entry",
    meta: "12,300.00",
  },
  {
    id: "WF-2024",
    icon: <Landmark size={15} />,
    title: "Unmatched deposit",
    description: "Chase ••4471 · Nov 27 · reconcile_bank",
    meta: "2,910.40",
  },
  {
    id: "WF-2025",
    icon: <Banknote size={15} />,
    title: "Metro Water & Power",
    description: "Class A · recurring vendor, posted",
    meta: "412.18",
  },
  {
    id: "WF-2027",
    icon: <FileText size={15} />,
    title: "Lakeshore Linen Service",
    description: "Class B · new vendor, no W-9 on file",
    meta: "684.00",
  },
];

function Queue() {
  const [opened, setOpened] = useState("nothing yet");
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-6">
      <AnimatedList
        ariaLabel="Decisions queue"
        items={QUEUE}
        maxHeight={308}
        initialSelectedIndex={0}
        onItemSelect={(item) => setOpened(typeof item === "string" ? item : String(item.id))}
      />
      <div className="min-w-0 space-y-4">
        <p className="ui-mono text-xs text-ink-3">opened: {opened}</p>
        <div>
          <p className="ui-mono mb-2 text-xs text-ink-3">frame=false · strings · animation=&quot;slide&quot;</p>
          <AnimatedList
            ariaLabel="Search results"
            frame={false}
            animation="slide"
            showGradients={false}
            displayScrollbar={false}
            width="100%"
            items={["Great Lakes Restaurant Supply", "Great Lakes Linen", "Greenline Freight", "Gresham Insurance"]}
          />
        </div>
      </div>
    </div>
  );
}

function Specimen({ theme }: { theme: ThemeName }) {
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas px-8 pt-8 pb-16">
      <header className="mb-6">
        <p className="ui-label">Vendor · React Bits · controls · {theme}</p>
        <h1 className="ui-title mt-2 text-3xl">{theme === "paper" ? "Controls on paper" : "Controls on the console"}</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-2">
          Thirteen vendored controls, themed from the tokens. Colour still only says whose move it is; selection and
          motion stay neutral.
        </p>
      </header>

      <Block name="SpringCheck" note="Checklist rows: box fills, tick draws, label strikes through.">
        <CloseChecklist />
      </Block>
      <Block name="SquishSwitch" note="Switches. On = accent. Draggable thumb.">
        <PolicySwitches />
      </Block>
      <Block name="RubberSegment" note="Segmented control. Click, drag the thumb, or arrow keys.">
        <Segments />
      </Block>
      <Block name="ScrubField" note="Drag to scrub (Shift ×10, Alt ×0.1), click to type.">
        <Thresholds />
      </Block>
      <Block name="WarmTooltip" note="Hover or focus. After the first tip the group stays warm.">
        <Tooltips />
      </Block>
      <Block name="GlideSelect" note="Select chip with a gliding highlight and typeahead.">
        <Pickers />
      </Block>
      <Block name="BranchedMenu" note="Collapsible tree: workflow steps and their tool calls.">
        <Menus />
      </Block>
      <Block name="BellToggle" note="Notification toggle. Rings on a pointer press.">
        <Bells />
      </Block>
      <Block name="JellyRadio" note="Radio chips for a decision.">
        <Decisions />
      </Block>
      <Block name="Counter" note="Odometer: animates whenever the value changes.">
        <Odometers />
      </Block>
      <Block name="CountUp" note="Counts up once, on first view.">
        <Kpis />
      </Block>
      <Block name="Stepper" note="Multi-step flow with a gliding step tile.">
        <Onboarding />
      </Block>
      <Block name="AnimatedList" note="Rows spring in; the selection glides. Arrow keys when focused.">
        <Queue />
      </Block>
    </ThemeScope>
  );
}

export default function RbControlsShowcase() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
