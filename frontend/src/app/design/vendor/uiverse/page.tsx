"use client";

/**
 * Specimen page for the Uiverse set (src/components/vendor/uiverse): every component in both themes.
 * Test bench and reference; not linked from the product navigation. Usage notes: docs/vendor/uiverse.md.
 */
import { useState, type ReactNode } from "react";
import { Download, Info, RotateCcw } from "lucide-react";
import {
  ArrowButton,
  BarsLoader,
  DrawCheck,
  FloatInput,
  FrameButton,
  HintTooltip,
  MasterSwitch,
  NoticeCard,
  PaperStack,
  PatternBackdrop,
  ScanLoader,
  SegmentedChoice,
} from "@/components/vendor/uiverse";
import { ThemeScope, type ThemeName } from "@/lib/theme";

type Queue = "review" | "client" | "done";
type Method = "ach" | "check" | "wire";
type Period = "month" | "quarter" | "year";

const CLOSE_STEPS: { id: string; label: string; done: boolean; disabled?: boolean }[] = [
  { id: "bank", label: "Reconcile Chase ····4471 to the ledger", done: true },
  { id: "payroll", label: "Accrue unbilled November payroll", done: true },
  { id: "uncat", label: "Review 3 uncategorised transactions", done: false },
  { id: "lock", label: "Lock the period", done: false, disabled: true },
];

const NOTICE_IDS = ["paid", "capex", "receipt", "bank"] as const;
type NoticeId = (typeof NOTICE_IDS)[number];

function Section({ caption, note, children }: { caption: string; note?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <p className="ui-label">{caption}</p>
        {note ? <p className="text-xs text-ink-3">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function BotRow({ number, name, task, children }: { number: string; name: string; task: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
      <span className="ui-mono w-5 shrink-0 text-xs text-ink-3">{number}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{name}</p>
        <p className="truncate text-xs text-ink-3">{task}</p>
      </div>
      <div className="flex shrink-0 items-center justify-end">{children}</div>
    </div>
  );
}

function Specimen({ theme }: { theme: ThemeName }) {
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState(true);
  const [steps, setSteps] = useState<Record<string, boolean>>(() => Object.fromEntries(CLOSE_STEPS.map((step) => [step.id, step.done])));
  const [remember, setRemember] = useState(true);
  const [queue, setQueue] = useState<Queue>("review");
  const [method, setMethod] = useState<Method>("ach");
  const [period, setPeriod] = useState<Period>("month");
  const [vendor, setVendor] = useState("Cordillera Green Coffee");
  const [memo, setMemo] = useState("");
  const [open, setOpen] = useState<Record<NoticeId, boolean>>({ paid: true, capex: true, receipt: true, bank: true });
  const dismiss = (id: NoticeId) => setOpen((current) => ({ ...current, [id]: false }));
  const anyDismissed = NOTICE_IDS.some((id) => !open[id]);

  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas p-8">
      <header className="mb-10">
        <p className="ui-label">Vendor · Uiverse · {theme}</p>
        <h1 className="ui-title mt-2 text-4xl">Small parts</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-2">
          Twelve community elements, rebuilt on the tokens: loaders, an emergency switch, a drawn tick, two buttons, a floating-label
          field, a tooltip, a segmented control, three paper textures and two card treatments.
        </p>
      </header>

      <Section caption="BarsLoader · ScanLoader" note="A bot is working">
        <div className="ui-card">
          <BotRow number="03" name="Document Intelligence" task="Reading a 3-page invoice from Cordillera Green Coffee">
            <ScanLoader text="INV-2041.pdf · p 2/3" label="Document Intelligence is reading INV-2041" />
          </BotRow>
          <BotRow number="04" name="Accounting" task="Matching 14 bank lines to open bills">
            <BarsLoader label="Accounting is matching bank lines" />
          </BotRow>
          <BotRow number="05" name="Cash Operations" task="Building the Friday payment run">
            <ScanLoader label="Cash Operations is building the payment run" />
          </BotRow>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <BarsLoader size="sm" />
            <BarsLoader />
            <BarsLoader size="lg" />
            <BarsLoader size="lg" bars={5} />
            <BarsLoader tone="ink" />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <ScanLoader size="sm" />
            <ScanLoader />
            <ScanLoader size="lg" />
            <ScanLoader tone="ink" />
          </div>
          <p className="flex items-center gap-2 text-xs text-ink-3">
            <BarsLoader size="sm" tone="current" label="Posting" />
            Posting 6 journal entries
          </p>
        </div>
      </Section>

      <Section caption="MasterSwitch" note="Off is neutral, on is danger">
        <div className="ui-card divide-y divide-line">
          <div className="p-4">
            <MasterSwitch
              checked={paused}
              onChange={setPaused}
              label="Emergency pause"
              description="Stop all seven bots. Nothing new starts until you resume."
              onText="Paused"
              offText="Running"
            />
          </div>
          <div className="p-4">
            <MasterSwitch
              checked={frozen}
              onChange={setFrozen}
              label="Freeze payment runs"
              description="Cash Operations prepares payments but releases none."
              onText="Frozen"
              offText="Open"
            />
          </div>
          <div className="p-4">
            <MasterSwitch
              checked={false}
              onChange={() => undefined}
              disabled
              className="[--uv-master-w:8rem] [--uv-master-h:2.25rem]"
              label="Lock the general ledger"
              description="Only the Controller can lock a period."
              onText="Locked"
              offText="Open"
            />
          </div>
        </div>
      </Section>

      <Section caption="DrawCheck" note="Month-end close · November">
        <div className="ui-card ui-card-pad">
          <div className="flex flex-col gap-3">
            {CLOSE_STEPS.map((step) => (
              <DrawCheck
                key={step.id}
                strike
                checked={steps[step.id]}
                disabled={step.disabled}
                onChange={(next) => setSteps((current) => ({ ...current, [step.id]: next }))}
                label={step.label}
              />
            ))}
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <DrawCheck
              checked={remember}
              onChange={setRemember}
              label="Remember this as a vendor rule"
              description="Always code Packline Packaging to 5030 Cafe Supplies."
            />
          </div>
        </div>
      </Section>

      <Section caption="ArrowButton" note="Primary call to action">
        <div className="flex flex-wrap items-center gap-3">
          <ArrowButton>Start month-end close</ArrowButton>
          <ArrowButton variant="secondary">Review 3 bills</ArrowButton>
          <ArrowButton variant="plain" href="#audit-trail">
            View the audit trail
          </ArrowButton>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ArrowButton size="lg">Authorize $13,610.50</ArrowButton>
          <ArrowButton size="sm" variant="secondary">
            Open bill
          </ArrowButton>
          <ArrowButton disabled>Send payment run</ArrowButton>
        </div>
      </Section>

      <Section caption="FrameButton" note="Corner marks draw into a frame">
        <div className="flex flex-wrap items-center gap-3">
          <FrameButton>
            <Download aria-hidden="true" />
            Export ledger
          </FrameButton>
          <FrameButton tone="accent">Approve batch</FrameButton>
          <FrameButton tone="danger">Reject bill</FrameButton>
          <FrameButton size="sm" href="#vendor-file">
            Vendor file
          </FrameButton>
          <FrameButton size="lg">Add a note</FrameButton>
          <FrameButton disabled>Reopen period</FrameButton>
        </div>
      </Section>

      <Section caption="FloatInput" note="Label lifts on focus or value">
        <div className="ui-card ui-card-pad grid grid-cols-2 gap-x-6 gap-y-5">
          <FloatInput label="Vendor name" value={vendor} onChange={(event) => setVendor(event.target.value)} autoComplete="off" />
          <FloatInput label="Amount" mono defaultValue="4,024.00" hint="USD · due Dec 09" inputMode="decimal" />
          <FloatInput label="Memo" value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="Shown on the remittance advice" />
          <FloatInput label="Remit-to account" mono defaultValue="····4471" error="Does not match the vendor file (ends 9026)." />
          <FloatInput label="Period" defaultValue="November 2026" disabled />
          <FloatInput label="Approval note" hint="Required to reject a bill" />
        </div>
      </Section>

      <Section caption="HintTooltip" note="Hover or tab to each">
        <div className="grid grid-cols-2 items-center gap-x-4 gap-y-4 text-sm text-ink-2 sm:flex sm:flex-wrap sm:gap-x-8">
          <HintTooltip content="Posts 6 journal entries and locks November. You can reopen it for 5 days." align="start">
            <FrameButton data-hint="close">Close the books</FrameButton>
          </HintTooltip>
          <p>
            Routed as{" "}
            <HintTooltip content="Class B: unusual entries and policy choices wait for an employee." side="bottom" align="end">
              Class B
            </HintTooltip>
          </p>
          <HintTooltip content="Automation rate counts workflows that finished with no human touch." align="start">
            <button type="button" aria-label="About automation rate" className="ui-iconbtn ui-iconbtn-sm">
              <span className="ui-btn-icon">
                <Info aria-hidden="true" />
              </span>
            </button>
          </HintTooltip>
          <HintTooltip content="ACH-20261127-0071 left Chase ····4471 at 14:02." align="end" focusable>
            <span className="ui-badge ui-tone-emerald">
              <span className="ui-badge-dot" />
              Paid
            </span>
          </HintTooltip>
        </div>
      </Section>

      <Section caption="SegmentedChoice" note="A radio group">
        <div className="flex flex-col items-start gap-4">
          <SegmentedChoice<Queue>
            label="Queue"
            value={queue}
            onChange={setQueue}
            options={[
              { value: "review", label: "Needs review", count: 3 },
              { value: "client", label: "Waiting on client", count: 1 },
              { value: "done", label: "Done" },
            ]}
          />
          <div className="flex w-full flex-wrap items-end gap-6">
            <SegmentedChoice<Method>
              label="Pay by"
              showLabel
              size="sm"
              value={method}
              onChange={setMethod}
              options={[
                { value: "ach", label: "ACH" },
                { value: "check", label: "Check" },
                { value: "wire", label: "Wire", disabled: true },
              ]}
            />
            <SegmentedChoice<Period>
              className="min-w-0 flex-1"
              block
              label="Compare against"
              showLabel
              value={period}
              onChange={setPeriod}
              options={[
                { value: "month", label: "Last month" },
                { value: "quarter", label: "Last quarter" },
                { value: "year", label: "Last year" },
              ]}
            />
          </div>
        </div>
      </Section>

      <Section caption="PatternBackdrop" note="Drawn in --tx">
        <div className="grid grid-cols-3 gap-4">
          <div className="relative h-36 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="ledger" margin />
            <p className="ui-label absolute bottom-3 left-4">Ledger · margin</p>
          </div>
          <div className="relative h-36 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="graph" />
            <p className="ui-label absolute bottom-3 left-4">Graph</p>
          </div>
          <div className="relative h-36 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="dots" />
            <p className="ui-label absolute bottom-3 left-4">Dots</p>
          </div>
          <div className="relative h-24 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="ledger" size="1.25rem" strong fade="right" />
            <p className="ui-label absolute bottom-3 left-4">Ledger · strong · fade right</p>
          </div>
          <div className="relative h-24 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="graph" size="1rem" strong fade="bottom" />
            <p className="ui-label absolute bottom-3 left-4">Graph · strong · fade bottom</p>
          </div>
          <div className="relative h-24 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
            <PatternBackdrop variant="dots" size="0.75rem" strong fade="radial" />
            <p className="ui-label absolute bottom-3 left-4">Dots · strong · radial</p>
          </div>
        </div>
      </Section>

      <Section caption="NoticeCard" note="The chip says whose move it is">
        <div className="grid grid-cols-2 gap-4">
          {open.paid ? (
            <NoticeCard
              tone="ok"
              title="Payment sent to Great Lakes Restaurant Supply"
              body="Cash Operations released $8,450.00 from Chase ····4471."
              meta="ACH-20261127-0071 · 14:02:11"
              onDismiss={() => dismiss("paid")}
            />
          ) : null}
          {open.capex ? (
            <NoticeCard
              tone="warn"
              title="Capitalise or expense?"
              body="Espresso grinder, $2,480.00. Policy POL-B1 capitalises from $2,500."
              meta="WF-2016 · waiting 2h"
              action={
                <ArrowButton size="sm" variant="secondary">
                  Decide
                </ArrowButton>
              }
              onDismiss={() => dismiss("capex")}
            />
          ) : null}
          {open.receipt ? (
            <NoticeCard
              tone="info"
              title="Receipt needed from Maya"
              body="$148.00 at Restaurant Depot on Nov 24 has no receipt attached."
              meta="Asked Nov 25 · reminder tomorrow"
              onDismiss={() => dismiss("receipt")}
            />
          ) : null}
          {open.bank ? (
            <NoticeCard
              tone="danger"
              title="Bank details changed"
              body="Packline remit-to ends 4471, the vendor file says 9026. Verify by phone before paying."
              meta="BILL-0388 · $1,136.50 held"
              action={
                <FrameButton size="sm" tone="danger">
                  Open bill
                </FrameButton>
              }
              onDismiss={() => dismiss("bank")}
            />
          ) : null}
          <NoticeCard title="Learning proposed 2 new rules" body="Both come from corrections you made last week." />
          {anyDismissed ? (
            <div className="flex items-center justify-center rounded-[var(--r-card)] border border-dashed border-line-2 p-3">
              <FrameButton size="sm" onClick={() => setOpen({ paid: true, capex: true, receipt: true, bank: true })}>
                <RotateCcw aria-hidden="true" />
                Restore dismissed
              </FrameButton>
            </div>
          ) : null}
        </div>
      </Section>

      <Section caption="PaperStack" note="More than one document">
        <div className="grid grid-cols-2 items-start gap-6">
          <PaperStack interactive cardClassName="p-4">
            <p className="ui-label">Payment run · Fri Dec 04</p>
            <p className="ui-figure mt-2 text-3xl">$13,610.50</p>
            <ul className="mt-3 space-y-1.5 text-[0.8125rem] text-ink-2">
              <li className="flex justify-between gap-3">
                <span className="truncate">Great Lakes Restaurant Supply</span>
                <span className="ui-mono text-ink">8,450.00</span>
              </li>
              <li className="flex justify-between gap-3">
                <span className="truncate">Cordillera Green Coffee</span>
                <span className="ui-mono text-ink">4,024.00</span>
              </li>
              <li className="flex justify-between gap-3">
                <span className="truncate">Packline Packaging</span>
                <span className="ui-mono text-ink">1,136.50</span>
              </li>
            </ul>
            <div className="mt-4 flex justify-end border-t border-line pt-3">
              <ArrowButton variant="plain" href="#payment-run">
                Review 3 bills
              </ArrowButton>
            </div>
          </PaperStack>
          <div className="space-y-6">
            <PaperStack sheets={1} cardClassName="p-4">
              <p className="ui-label">Evidence · 2 files</p>
              <p className="mt-1.5 text-sm font-medium text-ink">INV-2041.pdf</p>
              <p className="text-xs text-ink-3">Invoice and packing slip, matched to PO-1187</p>
            </PaperStack>
            <PaperStack edge="top" cardClassName="p-4">
              <p className="ui-label">Close packet · November</p>
              <p className="mt-1.5 text-sm font-medium text-ink">Trial balance, bank rec, accruals</p>
              <p className="text-xs text-ink-3">Signed off by the Controller on Dec 03</p>
            </PaperStack>
          </div>
        </div>
      </Section>
    </ThemeScope>
  );
}

export default function UiverseVendorPage() {
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <Specimen theme="paper" />
      <Specimen theme="console" />
    </div>
  );
}
