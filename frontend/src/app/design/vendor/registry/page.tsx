"use client";

/**
 * Vendor bench: the "registry" set (components listed on 21st.dev, taken from their authors' own registries).
 * Every vendored component in both themes, with Arbor Ledger content. Not linked from the product navigation.
 * Usage reference: docs/vendor/registry.md
 */
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  Banknote,
  BookOpenCheck,
  Bot,
  CalendarCheck,
  FileText,
  Gauge,
  Inbox,
  Landmark,
  LayoutDashboard,
  Paperclip,
  Receipt,
  ScanLine,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { ActionSearchBar, type CommandItem as PaletteItem } from "@/components/vendor/registry/action-search-bar";
import { AITextLoading } from "@/components/vendor/registry/ai-text-loading";
import { AnimatedBackground } from "@/components/vendor/registry/animated-background";
import { AnimatedNumber } from "@/components/vendor/registry/animated-number";
import { BackgroundBeams } from "@/components/vendor/registry/background-beams";
import { BackgroundPaths } from "@/components/vendor/registry/background-paths";
import { BentoGrid, BentoGridItem } from "@/components/vendor/registry/bento-grid";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/vendor/registry/command";
import { CursorSpotlight } from "@/components/vendor/registry/cursor-spotlight";
import { Dropzone, DropzoneContent, DropzoneEmptyState } from "@/components/vendor/registry/dropzone";
import { FileUpload } from "@/components/vendor/registry/file-upload";
import { GlowingEffect } from "@/components/vendor/registry/glowing-effect";
import { Loader, type LoaderProps } from "@/components/vendor/registry/loader";
import {
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/vendor/registry/prompt-input";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/vendor/registry/sidebar";
import { SlidingNumber } from "@/components/vendor/registry/sliding-number";
import { Spotlight } from "@/components/vendor/registry/spotlight";
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/vendor/registry/stepper";
import { TextShimmer } from "@/components/vendor/registry/text-shimmer";
import { Timeline } from "@/components/vendor/registry/timeline";
import { ThemeScope, type ThemeName } from "@/lib/theme";

/* ───────────────────────────── content ───────────────────────────── */

const BOTS = [
  { id: "chief_of_staff", number: "01", name: "Chief of Staff", role: "Orchestrator" },
  { id: "client_relations", number: "02", name: "Client Relations", role: "Client assistant" },
  { id: "document_intelligence", number: "03", name: "Document Intelligence", role: "Extraction & evidence" },
  { id: "accounting", number: "04", name: "Accounting", role: "Categorize & reconcile" },
  { id: "cash_operations", number: "05", name: "Cash Operations", role: "AP / AR & payments" },
  { id: "controller", number: "06", name: "Controller", role: "Verify & close" },
  { id: "learning", number: "07", name: "Learning & Optimization", role: "Rules & evaluation" },
] as const;

const QUEUES = [
  { id: "review", label: "Needs review", count: 3 },
  { id: "client", label: "Waiting on client", count: 1 },
  { id: "done", label: "Done", count: 42 },
];

const STAGES = ["Intake", "Extract", "Code", "Approve", "Pay"];

const CLOSE_STEPS = [
  { title: "Bank feeds reconciled", description: "Checking 4471 and the Amex card tie out to the statements." },
  { title: "Accruals posted", description: "Payroll accrual and the Cordillera invoice not yet received." },
  { title: "Controller review", description: "Variance over 5% on Cafe Supplies needs a note." },
  { title: "Books locked for November", description: "Client report goes out once Dana signs off." },
];

const LOADERS: NonNullable<LoaderProps["variant"]>[] = ["circular", "dots", "typing", "wave", "bars", "terminal"];

const usd = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

const ICON = "size-4";

const PALETTE: PaletteItem[] = [
  {
    id: "pay-run",
    label: "Start a payment run",
    icon: <Banknote className={ICON} />,
    group: "Actions",
    keywords: ["ach", "pay", "bills"],
    shortcut: ["⌘", "P"],
  },
  {
    id: "upload",
    label: "Upload a bill or receipt",
    icon: <Receipt className={ICON} />,
    group: "Actions",
    keywords: ["invoice", "document", "scan"],
    shortcut: ["⌘", "U"],
  },
  {
    id: "assign",
    label: "Hand off to a bot…",
    icon: <Bot className={ICON} />,
    group: "Actions",
    keywords: ["assign", "route", "agent"],
    placeholder: "Which bot takes it?",
    children: BOTS.map((bot) => ({
      id: `bot-${bot.id}`,
      label: bot.name,
      icon: <Bot className={ICON} />,
      keywords: [bot.role],
    })),
  },
  {
    id: "close",
    label: "Month-end close",
    icon: <CalendarCheck className={ICON} />,
    group: "Actions",
    keywords: ["november", "lock", "period"],
    placeholder: "Which step?",
    children: [
      { id: "close-recon", label: "Reconcile bank feeds", icon: <Landmark className={ICON} /> },
      { id: "close-accruals", label: "Post accruals", icon: <BookOpenCheck className={ICON} /> },
      { id: "close-lock", label: "Lock the period", icon: <ShieldCheck className={ICON} /> },
    ],
  },
  {
    id: "bill-8450",
    label: "Great Lakes Restaurant Supply · $8,450.00",
    icon: <FileText className={ICON} />,
    group: "Bills",
    keywords: ["WF-2016", "equipment"],
    href: "/employee",
  },
  {
    id: "bill-4024",
    label: "Cordillera Green Coffee · $4,024.00",
    icon: <FileText className={ICON} />,
    group: "Bills",
    keywords: ["WF-2019", "inventory"],
    href: "/employee",
  },
  {
    id: "bill-1136",
    label: "Packline Packaging · $1,136.50",
    icon: <FileText className={ICON} />,
    group: "Bills",
    keywords: ["WF-2021", "blocked", "bank change"],
    href: "/employee",
  },
];

/* ───────────────────────────── scaffolding ───────────────────────────── */

function Section({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <p className="ui-label">{label}</p>
        {note ? <p className="text-right text-xs text-ink-3">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-[var(--r-card)] border border-line bg-surface p-5 shadow-card ${className}`}>{children}</div>;
}

function Tag({ tone, children }: { tone: "amber" | "blue" | "emerald" | "rose" | "slate"; children: ReactNode }) {
  return (
    <span className={`ui-badge ui-tone-${tone}`}>
      <span className="ui-badge-dot" />
      {children}
    </span>
  );
}

/* ───────────────────────────── one theme column ───────────────────────────── */

function Bench({ theme }: { theme: ThemeName }) {
  const [queue, setQueue] = useState("review");
  const [run, setRun] = useState(0);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [lastCommand, setLastCommand] = useState("nothing yet");
  const [stage, setStage] = useState(3);
  const [closeStep, setCloseStep] = useState(3);
  const [dropped, setDropped] = useState<File[] | undefined>(undefined);
  const [dropError, setDropError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [railOpen, setRailOpen] = useState(false);
  const auditScroller = useRef<HTMLDivElement>(null);
  const storyScroller = useRef<HTMLDivElement>(null);

  const cash = [74783.03, 66333.03, 62309.03][run % 3];
  const waiting = [3, 2, 0][run % 3];
  const automation = [82, 86, 91][run % 3];

  const ask = () => {
    if (!question.trim()) return;
    setAsked(question.trim());
    setQuestion("");
  };

  return (
    <ThemeScope theme={theme} data-bench={theme} className="min-w-0 flex-1 bg-canvas p-8">
      <header className="mb-10">
        <p className="ui-label">Vendor bench · registry · {theme}</p>
        <h1 className="ui-title mt-2 text-3xl">Components listed on 21st.dev</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-2">
          Twenty components from Motion Primitives, Prompt Kit, Kokonut UI, Aceternity UI, Kibo UI, Origin UI and
          shadcn/ui, recoloured to the tokens. Reference: <span className="ui-mono text-xs">docs/vendor/registry.md</span>
        </p>
      </header>

      {/* ── agent status text ── */}
      <Section label="TextShimmer · AITextLoading" note="Agent status lines">
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <TextShimmer className="text-sm font-medium" duration={1.6}>
              Reading invoice INV-20418…
            </TextShimmer>
            <TextShimmer as="span" className="font-mono text-xs [--base-gradient-color:var(--accent-fg)]" spread={3}>
              document_intelligence · extract_fields
            </TextShimmer>
          </div>
          <div className="flex items-center gap-3 border-t border-line pt-4">
            <span className="ui-label">Step 3 of 5</span>
            <AITextLoading
              className="justify-start text-sm font-medium"
              label="Document Intelligence is working on the invoice"
              showElapsed
              interval={1800}
              texts={["Reading the invoice…", "Matching the vendor…", "Checking the bank details…", "Coding to 5030 Cafe Supplies…"]}
            />
          </div>
        </Panel>
      </Section>

      {/* ── loaders ── */}
      <Section label="Loader" note="circular · dots · typing · wave · bars · terminal · text-shimmer · loading-dots">
        <Panel>
          <div className="grid grid-cols-3 gap-x-6 gap-y-5 sm:grid-cols-6">
            {LOADERS.map((variant) => (
              <div key={variant} className="flex flex-col items-start gap-3">
                <div className="flex h-6 items-center">
                  <Loader variant={variant} />
                </div>
                <span className="ui-label">{variant}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-4">
            <Loader variant="text-shimmer" text="Reconciling 214 bank lines" />
            <Loader variant="loading-dots" text="Posting journal entry" />
            <span className="flex items-center gap-2 text-sm text-ink-2">
              <Loader variant="typing" size="sm" /> Accounting bot is typing
            </span>
            <span className="flex items-center gap-2 text-sm text-ink-2">
              <Loader variant="circular" size="sm" className="border-warn border-t-transparent" /> Waiting on Dana
            </span>
          </div>
        </Panel>
      </Section>

      {/* ── numbers ── */}
      <Section label="SlidingNumber · AnimatedNumber" note="KPIs and money">
        <Panel>
          <div className="grid grid-cols-3 gap-6">
            <div>
              <p className="ui-label">Cash in the bank</p>
              <AnimatedNumber value={cash} format={usd} className="ui-figure mt-2 block text-3xl" />
              <p className="mt-1 text-xs text-ink-3">AnimatedNumber · format = usd</p>
            </div>
            <div>
              <p className="ui-label">Decisions waiting</p>
              <div className="ui-figure mt-2 text-3xl">
                <SlidingNumber value={waiting} padStart />
              </div>
              <p className="mt-1 text-xs text-ink-3">SlidingNumber · padStart</p>
            </div>
            <div>
              <p className="ui-label">Automation rate</p>
              <div className="ui-figure mt-2 flex items-baseline text-3xl">
                <SlidingNumber value={automation} />
                <span className="ml-0.5 text-xl text-ink-3">%</span>
              </div>
              <p className="mt-1 text-xs text-ink-3">SlidingNumber</p>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setRun((n) => n + 1)}>
              Post next payment run
            </button>
            <span className="text-xs text-ink-3">Run {(run % 3) + 1} of 3</span>
          </div>
        </Panel>
      </Section>

      {/* ── animated background ── */}
      <Section label="AnimatedBackground" note="Segmented control (click) · list highlight (hover)">
        <Panel className="space-y-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex rounded-[var(--r-ctl)] border border-line bg-well p-1" role="tablist" aria-label="Queue">
              <AnimatedBackground
                defaultValue={queue}
                onValueChange={(id) => id && setQueue(id)}
                className="rounded-[calc(var(--r-ctl)-2px)] border border-line bg-raised shadow-card"
                transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
              >
                {QUEUES.map((item) => (
                  <button
                    key={item.id}
                    data-id={item.id}
                    type="button"
                    role="tab"
                    aria-selected={queue === item.id}
                    className="items-center gap-2 rounded-[calc(var(--r-ctl)-2px)] px-3 py-1.5 text-[13px] font-medium text-ink-3 transition-colors data-[checked=true]:text-ink"
                  >
                    <span className="flex items-center gap-2">
                      {item.label}
                      <span className="ui-mono text-[11px] text-ink-3">{item.count}</span>
                    </span>
                  </button>
                ))}
              </AnimatedBackground>
            </div>
            <span className="text-xs text-ink-3">
              Showing: <span className="text-ink">{QUEUES.find((item) => item.id === queue)?.label}</span>
            </span>
          </div>
          <div className="flex flex-col border-t border-line pt-3">
            <AnimatedBackground
              enableHover
              className="rounded-[var(--r-ctl)] bg-hover"
              transition={{ type: "spring", bounce: 0, duration: 0.25 }}
            >
              {BOTS.slice(0, 4).map((bot) => (
                <div key={bot.id} data-id={bot.id} className="w-full cursor-default px-3 py-2">
                  <div className="flex w-full items-center gap-3 text-sm">
                    <span className="ui-mono text-xs text-ink-3">{bot.number}</span>
                    <span className="font-medium text-ink">{bot.name}</span>
                    <span className="text-ink-3">{bot.role}</span>
                  </div>
                </div>
              ))}
            </AnimatedBackground>
          </div>
        </Panel>
      </Section>

      {/* ── prompt input ── */}
      <Section label="PromptInput" note="Ask Grok composer · Enter sends, Shift+Enter breaks the line">
        <PromptInput value={question} onValueChange={setQuestion} onSubmit={ask} maxHeight={160}>
          <PromptInputTextarea placeholder="Ask about Harbor Street Coffee's books…" aria-label="Ask Grok" />
          <PromptInputActions className="justify-between pt-1">
            <PromptInputAction tooltip="Attach a bill or receipt">
              <button type="button" aria-label="Attach a bill or receipt" className="ui-iconbtn ui-iconbtn-sm">
                <Paperclip className="size-4" aria-hidden="true" />
              </button>
            </PromptInputAction>
            <PromptInputAction tooltip={question.trim() ? "Send" : "Type a question first"} side="left">
              <button
                type="button"
                aria-label="Send"
                disabled={!question.trim()}
                onClick={ask}
                className="ui-iconbtn ui-iconbtn-sm bg-invert text-on-invert hover:bg-invert hover:text-on-invert disabled:border-line disabled:bg-well disabled:text-ink-3 disabled:opacity-100"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            </PromptInputAction>
          </PromptInputActions>
        </PromptInput>
        <p className="mt-2 text-xs text-ink-3">
          Last question: <span className="text-ink-2">{asked ?? "none yet"}</span>
        </p>
      </Section>

      {/* ── action search bar ── */}
      <Section label="ActionSearchBar" note="Inline palette · nested pages · fuzzy match · async rows">
        <div className="min-h-[420px] rounded-[var(--r-card)] border border-line bg-surface p-5 shadow-card">
          <ActionSearchBar
            items={PALETTE}
            defaultRecent={["bill-8450"]}
            label="Search bills, vendors and actions"
            placeholder="Search bills, vendors, actions…"
            className="max-w-lg"
            onSelect={(item) => {
              setLastCommand(item.label);
              // An async action shows a spinner in its row until it settles.
              return item.id === "pay-run" ? new Promise((resolve) => setTimeout(resolve, 900)) : undefined;
            }}
          />
          <p className="mt-4 text-xs text-ink-3">
            Last command: <span className="text-ink-2">{lastCommand}</span>
          </p>
        </div>
      </Section>

      {/* ── cmdk command ── */}
      <Section label="Command (cmdk)" note="Primitives for the ⌘K palette. Goes inside the app's Modal.">
        <Command defaultValue="unselected" label="Command palette" className="h-auto border border-line-2 shadow-pop">
          <CommandInput placeholder="Jump to a bill, a vendor or a bot…" />
          <CommandList>
            <CommandEmpty>Nothing matches. Try a vendor name or a workflow id.</CommandEmpty>
            <CommandGroup heading="Go to">
              <CommandItem value="inbox" onSelect={() => setLastCommand("Inbox")}>
                <LayoutDashboard />
                Inbox
                <CommandShortcut>G C</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => setLastCommand("Open bills")}>
                <Inbox />
                Open bills
                <CommandShortcut>G B</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => setLastCommand("Month-end close")}>
                <CalendarCheck />
                Month-end close · November
                <CommandShortcut>G M</CommandShortcut>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Bots">
              {BOTS.slice(2, 6).map((bot) => (
                <CommandItem key={bot.id} keywords={[bot.role]} onSelect={() => setLastCommand(`${bot.name} bot`)}>
                  <Bot />
                  {bot.name}
                  <span className="text-ink-3">{bot.role}</span>
                  <CommandShortcut>{bot.number}</CommandShortcut>
                </CommandItem>
              ))}
              <CommandItem disabled>
                <Sparkles />
                Learning & Optimization
                <span className="text-ink-3">paused during close</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </Section>

      {/* ── stepper ── */}
      <Section label="Stepper" note="Workflow stages · month-end close">
        <Panel className="space-y-6">
          <div>
            <div className="mb-4 flex items-center justify-between gap-4">
              <p className="text-sm text-ink-2">
                <span className="ui-mono text-xs text-ink-3">WF-2016</span> · Great Lakes Restaurant Supply · $8,450.00
              </p>
              <Tag tone={stage === 4 ? "amber" : stage > 4 ? "emerald" : "slate"}>
                {stage === 4 ? "Employee review" : stage > 4 ? "Automated" : "In progress"}
              </Tag>
            </div>
            <Stepper value={stage} onValueChange={setStage} className="flex-wrap gap-y-2">
              {STAGES.map((name, index) => (
                <StepperItem key={name} step={index + 1} loading={index + 1 === 3} className="not-last:flex-1">
                  <StepperTrigger className="rounded-[var(--r-ctl)]">
                    <StepperIndicator />
                    <StepperTitle className="whitespace-nowrap">{name}</StepperTitle>
                  </StepperTrigger>
                  {index < STAGES.length - 1 ? <StepperSeparator className="mx-3" /> : null}
                </StepperItem>
              ))}
            </Stepper>
            <p className="mt-3 text-xs text-ink-3">Click a stage. Stage 3 shows the loading indicator while it is the active one.</p>
          </div>
          <div className="border-t border-line pt-5">
            <Stepper value={closeStep} onValueChange={setCloseStep} orientation="vertical">
              {CLOSE_STEPS.map((step, index) => (
                <StepperItem key={step.title} step={index + 1} className="relative items-start not-last:flex-1">
                  <StepperTrigger className="items-start rounded-[var(--r-ctl)] pb-8 text-left last:pb-0">
                    <StepperIndicator className="data-[state=active]:bg-warn data-[state=active]:text-on-solid" />
                    <div className="mt-0.5 space-y-0.5 px-1">
                      <StepperTitle>{step.title}</StepperTitle>
                      <StepperDescription className="text-[13px]">{step.description}</StepperDescription>
                    </div>
                  </StepperTrigger>
                  {index < CLOSE_STEPS.length - 1 ? (
                    <StepperSeparator className="absolute inset-y-0 top-[calc(1.5rem+0.125rem)] left-3 -order-1 m-0 -translate-x-1/2 group-data-[orientation=vertical]/stepper:h-[calc(100%-1.5rem-0.25rem)]" />
                  ) : null}
                </StepperItem>
              ))}
            </Stepper>
          </div>
        </Panel>
      </Section>

      {/* ── timeline ── */}
      <Section label="Timeline · compact" note="Audit trail in a panel. Scroll the box: the line draws itself.">
        <div
          ref={auditScroller}
          data-scroller="audit"
          className="relative h-[340px] overflow-y-auto rounded-[var(--r-card)] border border-line bg-surface px-4 shadow-card"
        >
          <Timeline
            compact
            scrollContainer={auditScroller}
            className="[--reg-timeline-bg:var(--surface)]"
            data={[
              {
                title: "Invoice received by email",
                content: <AuditLine actor="Document Intelligence" time="Nov 27 · 14:02:11" text="INV-20418 from Great Lakes Restaurant Supply, 2 pages, $8,450.00." />,
              },
              {
                title: "Fields extracted, vendor matched",
                content: <AuditLine actor="Document Intelligence" time="14:02:19" text="Vendor V-0114, remit-to ends 9026. Confidence 0.98." />,
              },
              {
                title: "Coded to 1500 Equipment",
                content: (
                  <AuditLine actor="Accounting" time="14:02:24" text="Over the $2,500 capitalization threshold (POL-B1), so it goes to an accountant.">
                    <Tag tone="amber">Employee review</Tag>
                  </AuditLine>
                ),
              },
              {
                title: "Approved with a note",
                content: <AuditLine actor="Dana Whitfield" time="15:40:02" text="Espresso machine for the Harbor Street store. Capitalize over 5 years." />,
              },
              {
                title: "Payment authorized by the client",
                content: (
                  <AuditLine actor="Maya Okafor" time="Nov 28 · 09:12:45" text="ACH from Checking 4471, scheduled for Dec 12.">
                    <Tag tone="blue">Client authorize</Tag>
                  </AuditLine>
                ),
              },
              {
                title: "ACH sent and reconciled",
                content: (
                  <AuditLine actor="Cash Operations" time="Dec 12 · 06:00:03" text="ACH-20261212-0071 cleared and matched to the bank line.">
                    <Tag tone="emerald">Automated</Tag>
                  </AuditLine>
                ),
              },
            ]}
          />
        </div>
      </Section>

      <Section label="Timeline · default" note="Landing: how a bill moves. Sticky titles, upstream sizes.">
        <div
          ref={storyScroller}
          data-scroller="story"
          className="relative h-[460px] overflow-y-auto rounded-[var(--r-card)] border border-line bg-canvas"
        >
          <Timeline
            scrollContainer={storyScroller}
            data={[
              {
                title: "Arrives",
                content: <StoryCard heading="A bill lands in the inbox" body="Email, upload or a photo from the stockroom. Document Intelligence reads every line and keeps the page as evidence." />,
              },
              {
                title: "Coded",
                content: <StoryCard heading="It is coded the way you would" body="Accounting applies your rules and your chart of accounts. Anything unusual is stopped and shown to a person." />,
              },
              {
                title: "Paid",
                content: <StoryCard heading="You authorize, it pays" body="Payments wait for the owner. Cash Operations sends the ACH and reconciles it the morning it clears." />,
              },
            ]}
          />
        </div>
      </Section>

      {/* ── uploads ── */}
      <Section label="FileUpload" note="Animated drop area. One file per drop.">
        <div className="rounded-[var(--r-card)] border border-dashed border-line-2 bg-surface">
          <FileUpload
            title="Drop a bill or receipt"
            description="PDF, PNG or JPG. Document Intelligence reads it in about ten seconds."
            onChange={(files) => setUploaded((names) => [...names, ...files.map((file) => file.name)])}
          />
        </div>
        <p className="mt-2 text-xs text-ink-3">
          Received: <span className="text-ink-2">{uploaded.length > 0 ? uploaded.join(", ") : "nothing yet"}</span>
        </p>
      </Section>

      <Section label="Dropzone" note="Compound dropzone with accept, size and count checks">
        <Dropzone
          accept={{ "application/pdf": [".pdf"], "image/*": [".png", ".jpg", ".jpeg"] }}
          maxFiles={5}
          maxSize={10 * 1024 * 1024}
          src={dropped}
          onDrop={(files) => {
            setDropError(null);
            setDropped(files);
          }}
          onError={(error) => setDropError(error.message)}
        >
          <DropzoneEmptyState />
          <DropzoneContent />
        </Dropzone>
        <p className={`mt-2 text-xs ${dropError ? "text-danger-fg" : "text-ink-3"}`} role={dropError ? "alert" : undefined}>
          {dropError ? `Rejected: ${dropError}` : "Up to 5 files, 10 MB each. A rejected drop reports the first error."}
        </p>
      </Section>

      {/* ── glowing effect ── */}
      <Section label="GlowingEffect" note="Move the cursor near a card: the border lights toward it">
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: <ScanLine className="size-4" />, title: "Reads every bill", body: "Line items, tax, remit-to and due date, with the page kept as evidence." },
            { icon: <Scale className="size-4" />, title: "Knows when to stop", body: "Policy thresholds and bank changes go to a person, with the reason." },
            { icon: <Gauge className="size-4" />, title: "Closes in days", body: "Reconciliations and accruals are ready before month-end starts.", variant: "white" as const },
          ].map((card) => (
            <div key={card.title} className="relative rounded-[var(--r-card)] border border-line p-1.5">
              <GlowingEffect
                disabled={false}
                glow
                spread={40}
                proximity={64}
                inactiveZone={0.01}
                borderWidth={2}
                variant={card.variant}
              />
              <div className="relative h-full rounded-[calc(var(--r-card)-4px)] bg-surface p-4">
                <span className="flex size-8 items-center justify-center rounded-[var(--r-ctl)] border border-line bg-well text-ink-2">
                  {card.icon}
                </span>
                <p className="mt-3 text-sm font-medium text-ink">{card.title}</p>
                <p className="mt-1 text-[13px] leading-5 text-ink-3">{card.body}</p>
                {card.variant ? <p className="ui-label mt-3">variant = white</p> : null}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── spotlights ── */}
      <Section label="Spotlight (Aceternity)" note="Sweeps in once on mount">
        <div className="relative flex h-64 items-center overflow-hidden rounded-[var(--r-card)] border border-line bg-canvas">
          <div className="tx-grid mask-radial absolute inset-0" />
          <Spotlight className="-top-32 left-0 md:-top-16 md:left-40" />
          <div className="relative z-10 px-8">
            <p className="ui-label">Arbor Ledger</p>
            <p className="ui-title mt-2 text-5xl">Books that close themselves.</p>
            <p className="mt-3 max-w-sm text-sm text-ink-2">Seven bots do the bookkeeping. People make the decisions.</p>
          </div>
        </div>
      </Section>

      <Section label="CursorSpotlight (Motion Primitives)" note="Follows the cursor inside its parent">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[var(--r-card)] border border-line bg-surface p-5" data-spot="accent">
            <CursorSpotlight size={220} />
            <p className="ui-label relative">Bills to pay</p>
            <p className="ui-figure relative mt-2 text-3xl">$25,410.50</p>
            <p className="relative mt-1 text-xs text-ink-3">Due in the next 7 days · hover me</p>
          </div>
          <div className="rounded-[var(--r-card)] border border-line bg-surface p-5" data-spot="ink">
            <CursorSpotlight size={160} className="[--reg-spot:var(--ink)]" springOptions={{ bounce: 0.2, duration: 0.4 }} />
            <p className="ui-label relative">Gross margin</p>
            <p className="ui-figure relative mt-2 text-3xl">57.0%</p>
            <p className="relative mt-1 text-xs text-ink-3">Neutral light: --reg-spot = ink</p>
          </div>
        </div>
      </Section>

      {/* ── backdrops ── */}
      <Section label="BackgroundBeams" note="Landing backdrop. Accent only.">
        <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-[var(--r-card)] border border-line bg-canvas">
          {/* The beams are 0.5 units wide in a 696-unit viewBox: made for a full-width hero. Oversized here so they read in a small box. */}
          <BackgroundBeams className="-inset-x-[40%] -inset-y-[70%] h-auto w-auto" />
          <div className="relative z-10 text-center">
            <p className="ui-title text-3xl">Month-end, without the month-end.</p>
            <p className="mt-2 text-sm text-ink-2">November closed in 2 days. 82% of entries needed no one.</p>
          </div>
        </div>
      </Section>

      <Section label="BackgroundPaths" note="Canvas ribbon. Parts around the cursor.">
        <BackgroundPaths className="h-64 min-h-0 rounded-[var(--r-card)] border border-line" count={36}>
          <div className="relative z-10 text-center">
            <p className="ui-label">How a bill moves</p>
            <p className="ui-title mt-2 text-3xl">Inbox to ledger in 40 seconds.</p>
          </div>
        </BackgroundPaths>
      </Section>

      {/* ── sidebar ── */}
      <Section label="Sidebar" note="Rail widens on hover or keyboard focus (reference for the employee navigation)">
        <div className="flex h-[380px] overflow-hidden rounded-[var(--r-card)] border border-line bg-canvas">
          <Sidebar open={railOpen} setOpen={setRailOpen}>
            <SidebarBody className="justify-between gap-8">
              <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
                <div className="flex h-6 items-center gap-2">
                  <span className="size-5 shrink-0 rounded-[5px] bg-accent" />
                  {railOpen ? <span className="ui-title text-base whitespace-pre">Arbor Ledger</span> : null}
                </div>
                <nav className="mt-6 flex flex-col gap-0.5" aria-label="Employee navigation (sample)">
                  {[
                    { label: "Command Center", icon: <LayoutDashboard className="size-5 shrink-0" /> },
                    { label: "Review queue", icon: <Inbox className="size-5 shrink-0" /> },
                    { label: "Clients", icon: <Users className="size-5 shrink-0" /> },
                    { label: "Vendors", icon: <Store className="size-5 shrink-0" /> },
                    { label: "Month-end close", icon: <CalendarCheck className="size-5 shrink-0" /> },
                    { label: "Bots", icon: <Bot className="size-5 shrink-0" /> },
                  ].map((link) => (
                    <SidebarLink key={link.label} link={{ ...link, href: "#registry-sidebar" }} />
                  ))}
                </nav>
              </div>
              <SidebarLink link={{ label: "Settings", href: "#registry-sidebar", icon: <Settings className="size-5 shrink-0" /> }} />
            </SidebarBody>
          </Sidebar>
          <div className="min-w-0 flex-1 p-6">
            <p className="ui-label">Review queue</p>
            <p className="ui-title mt-2 text-2xl">3 decisions waiting</p>
            <div className="mt-4 space-y-2">
              {[
                ["Great Lakes Restaurant Supply", "8,450.00", "amber", "Employee review"],
                ["Cordillera Green Coffee", "4,024.00", "blue", "Client authorize"],
                ["Packline Packaging", "1,136.50", "rose", "Blocked"],
              ].map(([vendor, amount, tone, status]) => (
                <div key={vendor} className="flex items-center justify-between gap-3 rounded-[var(--r-ctl)] border border-line bg-surface px-3 py-2 text-sm">
                  <span className="truncate text-ink">{vendor}</span>
                  <span className="flex shrink-0 items-center gap-3">
                    <Tag tone={tone as "amber" | "blue" | "rose"}>{status}</Tag>
                    <span className="ui-mono text-[13px] text-ink-2">{amount}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* ── bento ── */}
      <Section label="BentoGrid" note="Landing feature grid">
        <BentoGrid className="max-w-none md:auto-rows-[15rem] md:grid-cols-3">
          <BentoGridItem
            className="md:col-span-2"
            title="Seven bots, one ledger"
            description="Each bot has one job and leaves evidence. You see who did what, and why it stopped."
            icon={<Bot className="size-4 text-ink-3" />}
            header={
              <div className="grid min-h-0 flex-1 grid-cols-7 gap-1.5">
                {BOTS.map((bot) => (
                  <div key={bot.id} className="flex flex-col justify-between rounded-[var(--r-ctl)] border border-line bg-well p-2">
                    <span className="ui-mono text-[10px] text-ink-3">{bot.number}</span>
                    <span className="h-1 w-full rounded-full bg-accent" style={{ opacity: 0.35 + (Number(bot.number) % 4) * 0.2 }} />
                  </div>
                ))}
              </div>
            }
          />
          <BentoGridItem
            title="Colour means whose move"
            description="Green is the machine. Amber is your accountant. Blue is you. Red is blocked."
            icon={<Sparkles className="size-4 text-ink-3" />}
            header={
              <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-1.5">
                <Tag tone="emerald">A · Automate</Tag>
                <Tag tone="amber">B · Employee review</Tag>
                <Tag tone="blue">C · Client authorize</Tag>
                <Tag tone="rose">D · Blocked</Tag>
              </div>
            }
          />
          <BentoGridItem
            title="Evidence on every entry"
            description="The invoice page, the rule that fired and the person who approved."
            icon={<FileText className="size-4 text-ink-3" />}
            header={<div className="tx-ledger min-h-0 flex-1 rounded-[var(--r-ctl)] border border-line bg-well" />}
          />
          <BentoGridItem
            className="md:col-span-2"
            title="Close the month in days"
            description="Reconciliations, accruals and the controller review are ready before the period ends."
            icon={<CalendarCheck className="size-4 text-ink-3" />}
            header={
              <div className="flex min-h-0 flex-1 items-end gap-1.5 rounded-[var(--r-ctl)] border border-line bg-well p-3">
                {[38, 52, 44, 61, 70, 66, 82, 78, 91, 86, 94, 100].map((height, index) => (
                  <span key={index} className="flex-1 rounded-sm bg-accent" style={{ height: `${height}%`, opacity: 0.3 + index * 0.06 }} />
                ))}
              </div>
            }
          />
        </BentoGrid>
      </Section>
    </ThemeScope>
  );
}

function AuditLine({ actor, time, text, children }: { actor: string; time: string; text: string; children?: ReactNode }) {
  return (
    <div className="text-[13px] leading-5">
      <p className="text-ink-2">{text}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="ui-mono text-xs text-ink-3">
          {actor} · {time}
        </span>
        {children}
      </p>
    </div>
  );
}

function StoryCard({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="rounded-[var(--r-card)] border border-line bg-surface p-5 shadow-card">
      <p className="text-base font-medium text-ink">{heading}</p>
      <p className="mt-1.5 text-sm leading-6 text-ink-2">{body}</p>
    </div>
  );
}

export default function VendorRegistryPage() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Bench theme="paper" />
      <Bench theme="console" />
    </div>
  );
}
