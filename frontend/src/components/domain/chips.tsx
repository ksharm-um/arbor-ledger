"use client";

import type { ReactNode } from "react";
import { Badge, TONE_CLASS } from "@/components/ui";
import { GUARDRAILS } from "@/lib/bots";
import { DRIVERS, driverName, isDriverKey } from "@/lib/drivers";
import { titleCase } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AiMode, ApprovalKind, Driver, GuardrailClass, Health } from "@/lib/types";
import type { Tone } from "./shared";

/*
 * Status grammar: a 6px square marker plus words. The marker colour answers one question, whose move is it:
 *   teal (accent), pulsing   a bot is working on it right now
 *   emerald (ok)             the machine has it: live, healthy, or cleared to carry on by itself
 *   amber (warn)             the firm's employee
 *   blue (info)              the client
 *   rose (danger)            blocked, failed or at risk
 *   slate (neutral)          nobody: finished, inactive or not started
 */

// ───────────────────────────── Marker / StatusText ─────────────────────────────
/** The status marker on its own: a 6px square in the tone's solid colour. Pair it with words. */
export function Marker({ tone = "slate", pulse = false, className }: { tone?: Tone; pulse?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        TONE_CLASS[tone] ?? TONE_CLASS.slate,
        "inline-block size-1.5 shrink-0 rounded-[2px]",
        tone === "slate" ? "bg-ink-4" : "bg-[var(--tone-solid)]",
        pulse && "animate-pulse-dot",
        className,
      )}
    />
  );
}

/** A pulsing marker in the current text colour: something is live right now. */
export function PulseDot({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block size-1.5 shrink-0 animate-pulse-dot rounded-[2px] bg-current", className)} />;
}

const STATUS_TEXT = "relative inline-flex max-w-full items-center gap-1.5 whitespace-nowrap align-middle text-[0.8125rem] font-normal leading-5 text-ink-2";
/** The same, for words that may wrap: the marker stays on the first line (20px line, 6px marker). */
const STATUS_WRAP = "relative inline-flex max-w-full items-start gap-1.5 align-top text-[0.8125rem] font-normal leading-5 text-ink-2";
const MARKER_ON_FIRST_LINE = "mt-[7px]";

/** Marker plus free words, for a status that is not in the `StatusChip` vocabulary. */
export function StatusText({
  tone = "slate",
  pulse = false,
  wrap = false,
  children,
  className,
  title,
}: {
  tone?: Tone;
  /** work is in flight right now */
  pulse?: boolean;
  /** let long words wrap onto more lines instead of being cut with an ellipsis. Default false (one line). */
  wrap?: boolean;
  children: ReactNode;
  className?: string;
  /** native tooltip */
  title?: string;
}) {
  return (
    <span title={title} className={cn(wrap ? STATUS_WRAP : STATUS_TEXT, className)}>
      <Marker tone={tone} pulse={pulse} className={wrap ? MARKER_ON_FIRST_LINE : undefined} />
      <span className={wrap ? "min-w-0 break-words" : "min-w-0 truncate"}>{children}</span>
    </span>
  );
}

// ───────────────────────────── StatusChip ─────────────────────────────
export type StatusKind =
  | "workflow"
  | "step"
  | "task"
  | "doc"
  | "bill"
  | "invoice"
  | "approval"
  | "close"
  | "rule"
  | "connection"
  | "entry"
  | "txn"
  | "feedback"
  // extras beyond the binding list (same component, more vocab)
  | "bot"
  | "exception"
  | "check"
  | "meeting"
  | "firm_invoice"
  | "change"
  | "client"
  | "risk";

interface StatusDef {
  tone: Tone;
  label: string;
  /** the marker pulses: work is in flight right now */
  pulse?: boolean;
  /**
   * an attribute, not a state anybody has to act on (risk): words in neutral ink, no marker, so it never reads as
   * whose move it is. `strong` sets it in a heavier ink.
   */
  plain?: "quiet" | "strong";
}

const STATUS: Record<StatusKind, Record<string, StatusDef>> = {
  workflow: {
    queued: { tone: "slate", label: "Queued" },
    running: { tone: "teal", label: "Bots working", pulse: true },
    awaiting_employee: { tone: "amber", label: "Needs accountant" },
    awaiting_client: { tone: "blue", label: "Waiting on client" },
    blocked: { tone: "rose", label: "Blocked" },
    // stays paused until someone at the firm resumes it
    paused: { tone: "amber", label: "Paused" },
    completed: { tone: "slate", label: "Completed" },
    failed: { tone: "rose", label: "Failed" },
    // a person stopped it: finished, nobody's move (red is for blocked work)
    rejected: { tone: "slate", label: "Rejected" },
    cancelled: { tone: "slate", label: "Cancelled" },
  },
  step: {
    pending: { tone: "slate", label: "Pending" },
    running: { tone: "teal", label: "In progress", pulse: true },
    waiting: { tone: "amber", label: "Waiting" },
    done: { tone: "slate", label: "Done" },
    skipped: { tone: "slate", label: "Skipped" },
    failed: { tone: "rose", label: "Failed" },
    blocked: { tone: "rose", label: "Blocked" },
    // the step where a person stopped the workflow
    rejected: { tone: "slate", label: "Rejected" },
    cancelled: { tone: "slate", label: "Cancelled" },
  },
  task: {
    queued: { tone: "slate", label: "Queued" },
    running: { tone: "teal", label: "Running", pulse: true },
    awaiting_employee: { tone: "amber", label: "Needs accountant" },
    awaiting_client: { tone: "blue", label: "Waiting on client" },
    validated: { tone: "emerald", label: "Validated" },
    executed: { tone: "slate", label: "Executed" },
    completed: { tone: "slate", label: "Completed" },
    failed: { tone: "rose", label: "Failed" },
    blocked: { tone: "rose", label: "Blocked" },
  },
  // Documents live in the client's vault: the binding labels are the client's words, the firm's are in EMPLOYEE_LABELS.
  doc: {
    received: { tone: "slate", label: "Received" },
    extracting: { tone: "teal", label: "Reading", pulse: true },
    extracted: { tone: "emerald", label: "Extracted" },
    // an accountant looks at it: an unusual bill, or an upload that is not a readable bill
    needs_review: { tone: "amber", label: "With your accountant" },
    // booked and double-checked
    processed: { tone: "slate", label: "Processed" },
    // the payment waits on the client's authorization
    awaiting_authorization: { tone: "blue", label: "Waiting on you" },
    paid: { tone: "slate", label: "Paid" },
    blocked: { tone: "rose", label: "Blocked" },
    // stopped before it was booked a second time: nothing left to do
    duplicate: { tone: "slate", label: "Duplicate" },
    // the client declined the payment, or the firm rejected the entry: finished, nobody's move
    rejected: { tone: "slate", label: "Declined" },
  },
  bill: {
    processing: { tone: "teal", label: "Processing", pulse: true },
    in_review: { tone: "amber", label: "In review" },
    awaiting_authorization: { tone: "blue", label: "Needs your OK" },
    // authorized and queued for a payment run: the machine carries it from here
    approved: { tone: "emerald", label: "Approved" },
    paid: { tone: "slate", label: "Paid" },
    blocked: { tone: "rose", label: "Blocked" },
    // declined by the client or rejected by the firm: finished, nobody's move
    rejected: { tone: "slate", label: "Declined" },
  },
  invoice: {
    open: { tone: "slate", label: "Open" },
    // the client's to chase, the same colour on every page of both portals
    overdue: { tone: "blue", label: "Overdue" },
    paid: { tone: "slate", label: "Paid" },
  },
  approval: {
    pending: { tone: "amber", label: "Pending" },
    approved: { tone: "slate", label: "Approved" },
    corrected: { tone: "slate", label: "Corrected" },
    rejected: { tone: "rose", label: "Rejected" },
    returned: { tone: "slate", label: "Returned" },
    superseded: { tone: "slate", label: "Superseded" },
  },
  close: {
    open: { tone: "slate", label: "Open" },
    in_progress: { tone: "teal", label: "In progress", pulse: true },
    awaiting_signoff: { tone: "amber", label: "Awaiting sign-off" },
    closed: { tone: "slate", label: "Closed" },
  },
  rule: {
    proposed: { tone: "amber", label: "Proposed" },
    approved: { tone: "emerald", label: "Approved" },
    // in force: the bots apply it
    published: { tone: "emerald", label: "Published" },
    rejected: { tone: "rose", label: "Rejected" },
    rolled_back: { tone: "slate", label: "Rolled back" },
  },
  connection: {
    connected: { tone: "emerald", label: "Connected" },
    disconnected: { tone: "slate", label: "Disconnected" },
    // the client has to sign in again
    needs_attention: { tone: "blue", label: "Needs attention" },
  },
  entry: {
    proposed: { tone: "amber", label: "Proposed" },
    posted: { tone: "slate", label: "Posted" },
    rejected: { tone: "rose", label: "Rejected" },
    superseded: { tone: "slate", label: "Superseded" },
  },
  txn: {
    matched: { tone: "slate", label: "Matched" },
    unmatched: { tone: "amber", label: "Unmatched" },
    needs_explanation: { tone: "blue", label: "Needs explanation" },
    categorized: { tone: "slate", label: "Categorized" },
  },
  feedback: {
    captured: { tone: "slate", label: "Captured" },
    proposed: { tone: "amber", label: "Rule proposed" },
    published: { tone: "emerald", label: "Rule published" },
    dismissed: { tone: "slate", label: "Dismissed" },
  },
  bot: {
    idle: { tone: "slate", label: "Idle" },
    working: { tone: "teal", label: "Working", pulse: true },
    paused: { tone: "amber", label: "Paused" },
  },
  exception: {
    open: { tone: "amber", label: "Open" },
    resolved: { tone: "slate", label: "Resolved" },
  },
  check: {
    pass: { tone: "emerald", label: "Pass" },
    warn: { tone: "amber", label: "Warning" },
    fail: { tone: "rose", label: "Fail" },
    pending: { tone: "slate", label: "Pending" },
  },
  meeting: {
    booked: { tone: "slate", label: "Booked" },
    cancelled: { tone: "slate", label: "Cancelled" },
  },
  firm_invoice: {
    // the client pays the firm
    due: { tone: "blue", label: "Due" },
    paid: { tone: "slate", label: "Paid" },
  },
  change: {
    // a business change is handled by people at the firm
    received: { tone: "amber", label: "Received" },
    in_progress: { tone: "amber", label: "In progress" },
    done: { tone: "slate", label: "Done" },
  },
  client: {
    active: { tone: "slate", label: "Active" },
    onboarding: { tone: "blue", label: "Onboarding" },
  },
  // Risk is an attribute of the work, not whose move it is: neutral words, never amber or rose (DESIGN_SYSTEM 2.2)
  risk: {
    low: { tone: "slate", label: "Low risk", plain: "quiet" },
    medium: { tone: "slate", label: "Medium risk", plain: "quiet" },
    high: { tone: "slate", label: "High risk", plain: "strong" },
  },
};

/**
 * Labels that only make sense from the client's side get an accountant-side wording. The employee's own queue is
 * "Needs you" everywhere (status, lanes, tabs).
 */
const EMPLOYEE_LABELS: Partial<Record<StatusKind, Record<string, string>>> = {
  bill: { awaiting_authorization: "Awaiting client OK", rejected: "Rejected" },
  workflow: { awaiting_employee: "Needs you" },
  task: { awaiting_employee: "Needs you" },
  doc: { needs_review: "In review", awaiting_authorization: "Waiting on the client", rejected: "Rejected" },
};
const CLIENT_LABELS: Partial<Record<StatusKind, Record<string, string>>> = {
  workflow: { awaiting_client: "Needs your OK", awaiting_employee: "With your accountant", running: "We're on it" },
  task: { awaiting_client: "Needs your OK", awaiting_employee: "With your accountant" },
};

/** A status the vocabulary does not know: its words, in neutral ink. A document reads "In review". */
function unknownStatus(kind: StatusKind, status: string): StatusDef {
  return { tone: "slate", label: kind === "doc" ? "In review" : titleCase(status) || "Unknown" };
}

/**
 * Resolves a status to its tone + human label (exported for filters, legends and CSV exports). Pass the `viewer`
 * wherever the reader is known: without it a status reads in its binding words (for documents, the client's).
 */
export function statusInfo(kind: StatusKind, status: string, viewer?: "client" | "employee"): StatusDef {
  const def = STATUS[kind]?.[status];
  if (!def) return unknownStatus(kind, status);
  const override =
    viewer === "employee" ? EMPLOYEE_LABELS[kind]?.[status] : viewer === "client" ? CLIENT_LABELS[kind]?.[status] : undefined;
  return override ? { ...def, label: override } : def;
}

/**
 * Who is reading: the `viewer` when it is given, else the side of the nearest theme scope. The client portal (and any
 * preview of it inside the firm's portal) is drawn in "paper", the firm's portal in "console".
 */
export function useStatusViewer(viewer?: "client" | "employee"): "client" | "employee" {
  const theme = useTheme();
  return viewer ?? (theme === "paper" ? "client" : "employee");
}

/**
 * A status: a square marker plus words. `variant="tag"` boxes it (the kit `Badge`) for the rare place where a
 * status has to stand out from running text. A risk level is words only (no marker, neutral ink).
 */
export function StatusChip({
  kind,
  status,
  className,
  viewer,
  variant = "quiet",
  wrap = false,
}: {
  kind: StatusKind;
  status: string;
  className?: string;
  /**
   * optional: rewords "your"-style labels for the reader. Left out, the reader is the side of the nearest theme
   * scope (paper = the client, console = the firm), so a document reads "Waiting on you" to the client and
   * "Waiting on the client" to the firm.
   */
  viewer?: "client" | "employee";
  /** "quiet" (default) = marker plus words · "tag" = boxed */
  variant?: "quiet" | "tag";
  /** let a long label wrap instead of being cut with an ellipsis. Default false (one line). */
  wrap?: boolean;
}) {
  const reader = useStatusViewer(viewer);
  const def = statusInfo(kind, status, reader);
  if (def.plain) {
    return (
      <span
        className={cn(
          wrap ? "align-top" : "inline-block max-w-full truncate whitespace-nowrap align-middle",
          "text-[0.8125rem] leading-5",
          def.plain === "strong" ? "font-medium text-ink-2" : "font-normal text-ink-3",
          className,
        )}
      >
        {def.label}
      </span>
    );
  }
  if (variant === "tag") {
    return (
      <Badge tone={def.tone} className={className} icon={<Marker tone={def.tone} pulse={def.pulse} className="block" />}>
        {def.label}
      </Badge>
    );
  }
  return (
    <StatusText tone={def.tone} pulse={def.pulse} wrap={wrap} className={className}>
      {def.label}
    </StatusText>
  );
}

// ───────────────────────────── GuardrailBadge ─────────────────────────────
export const GUARDRAIL_TONE: Record<GuardrailClass, Tone> = { A: "emerald", B: "amber", C: "blue", D: "rose" };

/** Guardrail class: a 16px letter tile in the class colour, followed by its label (`compact` = the tile alone). */
export function GuardrailBadge({
  klass,
  kind,
  compact = false,
  dimmed = false,
  className,
}: {
  klass: GuardrailClass;
  kind?: ApprovalKind;
  compact?: boolean;
  /** quiet the tile (a step still ahead, a resolved item); the words for screen readers keep full contrast */
  dimmed?: boolean;
  className?: string;
}) {
  const g = GUARDRAILS[klass];
  if (!g) return null;
  const label = klass === "C" && (kind === "transaction_explanation" || kind === "missing_document")
    ? "Client input" : kind === "payment_authorization" ? "Client authorization" : g.label;
  const tip = `Class ${g.klass} · ${label}: ${g.description}`;
  return (
    <span title={tip} className={cn(STATUS_TEXT, className)}>
      <span
        aria-hidden="true"
        className={cn(
          TONE_CLASS[GUARDRAIL_TONE[klass]],
          "inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-[color:var(--tone-border)] bg-[var(--tone-bg)] text-[0.625rem] font-semibold leading-none text-[var(--tone-fg)]",
          dimmed && "opacity-55",
        )}
      >
        {g.klass}
      </span>
      {compact ? (
        <span className="sr-only">
          Class {g.klass} · {label}
        </span>
      ) : (
        <span className="min-w-0 truncate">
          <span className="sr-only">Class {g.klass} · </span>
          {label}
        </span>
      )}
    </span>
  );
}

// ───────────────────────────── HealthChip ─────────────────────────────
const HEALTH: Record<Health, { tone: Tone; label: string }> = {
  good: { tone: "emerald", label: "Healthy" },
  watch: { tone: "amber", label: "Watch" },
  at_risk: { tone: "rose", label: "At risk" },
};

export function HealthChip({ health, className }: { health: Health; className?: string }) {
  const def = HEALTH[health] ?? { tone: "slate" as Tone, label: titleCase(health) };
  return (
    <StatusText tone={def.tone} className={className}>
      {def.label}
    </StatusText>
  );
}

// ───────────────────────────── DriverBadge / AiModeBadge ─────────────────────────────
/*
 * Both speak the interface's one driver vocabulary, `@/lib/drivers` (the backend's DRIVER_LABELS): "Grok Bot
 * routines", "Grok API" and "Simulation". Nothing here names a driver in its own words.
 */

/** The tooltip for a driver: its full name, then what it does. */
function driverTip(driver: string, fallback?: string): string {
  return isDriverKey(driver) ? `${DRIVERS[driver].name}. ${DRIVERS[driver].description}` : fallback || driverName(driver);
}

/**
 * Who drives a workflow: the driver's short name ("Grok Bot", "Grok API", "Simulation") with its full name and what
 * it does as the tooltip, and "Driver: <full name>" for screen readers. Plain quiet words by default, because it is
 * metadata that repeats on every row; `variant="tag"` boxes it, only where it must stand out (a workflow run by a
 * different driver than the firm's).
 */
export function DriverBadge({
  driver,
  label,
  variant = "text",
  className,
}: {
  driver: Driver;
  /** the API's wording (`wf.driver_label`): used only for a driver the interface does not know */
  label?: string;
  /** kept so existing callers still compile: the badge always shows the short name now */
  short?: boolean;
  /** "text" (default) = plain words in ink-3 · "tag" = a small boxed tag */
  variant?: "text" | "tag";
  className?: string;
}) {
  const known = isDriverKey(driver) ? DRIVERS[driver] : null;
  const name = known ? known.name : label || driverName(driver);
  return (
    <span
      title={driverTip(driver, name)}
      className={cn(
        variant === "tag"
          ? "relative inline-flex h-[1.125rem] shrink-0 items-center whitespace-nowrap rounded-[4px] border border-line bg-well px-1.5 align-middle text-[0.6875rem] font-medium leading-none text-ink-2"
          : "relative inline whitespace-nowrap text-ink-3",
        className,
      )}
    >
      <span aria-hidden="true">{known ? known.short : name}</span>
      <span className="sr-only">Driver: {name}</span>
    </span>
  );
}

/**
 * The AI mode of the whole product, in the API's words (`meta.ai.label`, e.g. "Simulation (no API key)"): a live Grok
 * driver reads ok, the offline simulation neutral. The tooltip names the driver and what it does, and a live driver's
 * model, which also shows in mono from `sm`.
 */
export function AiModeBadge({ ai, className }: { ai: AiMode; className?: string }) {
  const live = ai.driver !== "sim";
  const tip = `${driverTip(ai.driver)}${live && ai.model ? ` Model: ${ai.model}.` : ""}`;
  return (
    <span title={tip} className={cn(STATUS_TEXT, className)}>
      <Marker tone={live ? "emerald" : "slate"} />
      <span className="min-w-0 truncate">{ai.label || driverName(ai.driver)}</span>
      {live && ai.model ? <span className="hidden shrink-0 font-mono text-[0.6875rem] tracking-tight text-ink-3 sm:inline">{ai.model}</span> : null}
    </span>
  );
}
