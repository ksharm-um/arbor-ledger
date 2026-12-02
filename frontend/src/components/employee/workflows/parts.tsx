"use client";

import { Children, useId, useState, type ReactNode } from "react";
import { ChevronDown, Ellipsis } from "lucide-react";
import { Marker } from "@/components/domain";
import { Button } from "@/components/ui";
import { cn, titleCase } from "@/lib/format";
import type { UseApiResult } from "@/lib/hooks";
import type { Account, Approval, ApprovalDetail, Doc, Extraction, WorkflowDetail } from "@/lib/types";
import { DANGER_FLAGS, FLAG_WORDS } from "./helpers";
import type { DecisionController } from "./use-decision";

/** The chart of accounts as loaded by the page (shared by every decision package). */
export type AccountsState = Pick<UseApiResult<Account[]>, "data" | "loading" | "error" | "refresh">;

/** Props every kind-specific set of decision controls receives. */
export interface ControlProps {
  approval: Approval;
  /** the workflow detail already on the page: used until (or instead of) the approval detail */
  context: WorkflowDetail;
  detail: UseApiResult<ApprovalDetail>;
  decision: DecisionController;
}

/** Smooth-scrolls the page to a section of the workflow detail (the content area is its own scroll container). */
export function scrollToSection(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export const SECTION_IDS = {
  decisions: "wf-decisions",
  evidence: "wf-evidence",
  entries: "wf-entries",
  close: "wf-close",
  rule: "wf-rule",
  timeline: "wf-timeline",
} as const;

/** The small label over a block of content inside a panel, with an optional note on the right. */
export function SectionLabel({ children, className, aside }: { children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <div className={cn("mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1", className)}>
      <p className="ui-label">{children}</p>
      {aside ? <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs leading-4 text-ink-3">{aside}</div> : null}
    </div>
  );
}

/** A labelled block of running text inside a decision package. */
export function TextBlock({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <SectionLabel>{label}</SectionLabel>
      <div className="whitespace-pre-line text-sm leading-6 text-ink-2">{children}</div>
    </div>
  );
}

/**
 * The footer of a decision package: every action together, the primary last. It stays in view at the bottom of the
 * screen while the package is taller than the screen, and sits as an ordinary footer once its end is reached.
 *
 * `primary` is the one primary button; `children` are the alternatives. In a narrow package (a phone) the primary
 * runs the full width; one alternative shares its row (or takes its own when they do not fit), and two or more fold
 * behind a "More" button that opens them as a full-width list above it.
 */
export function DecisionBar({ primary, children, hint }: { primary?: ReactNode; children?: ReactNode; hint?: ReactNode }) {
  const alternatives = Children.toArray(children);
  const fold = alternatives.length >= 2;
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <>
      {hint ? <p className="px-5 pb-4 text-xs leading-5 text-ink-3 @5xl:hidden">{hint}</p> : null}
      <div className="sticky bottom-0 z-10 border-t border-line bg-surface px-5 py-3">
        <div className="flex items-center justify-between gap-6">
          {hint ? <p className="hidden max-w-md text-xs leading-5 text-ink-3 @5xl:block">{hint}</p> : null}
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 @5xl:flex-none">
            {alternatives.length > 0 ? (
              <div
                id={listId}
                // choosing an alternative (a dialog, the correction form) folds the list away again
                onClickCapture={fold ? () => setOpen(false) : undefined}
                className={cn(
                  "flex flex-wrap items-center justify-end gap-2",
                  fold
                    ? cn("@max-md:order-first @max-md:basis-full @max-md:flex-col @max-md:items-stretch", !open && "@max-md:hidden")
                    : "@max-md:contents @max-md:*:flex-[1_1_auto]",
                )}
              >
                {alternatives}
              </div>
            ) : null}
            {fold ? (
              <Button variant="secondary" icon={<Ellipsis />} aria-expanded={open} aria-controls={listId} onClick={() => setOpen((value) => !value)} className="@md:hidden">
                More
              </Button>
            ) : null}
            {/* never narrower than its label: when the row is too tight the primary takes a row of its own */}
            {primary ? <div className="flex @max-md:flex-1 @max-md:*:w-full">{primary}</div> : null}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * A section of the page whose body can be folded away: a heading button with the count and a short line, an optional
 * status on the right and one action beside it. Used for the reference material under the decision, so the same
 * workpapers are not shown twice at full height while a package holds them.
 */
export function CollapsibleSection({
  id,
  title,
  count,
  subtitle,
  badge,
  action,
  defaultOpen = true,
  children,
}: {
  id?: string;
  title: ReactNode;
  count?: number | null;
  subtitle?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className="min-w-0 scroll-mt-6">
      <div className="flex items-start gap-3 border-b border-line pb-2">
        <h2 id={headingId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((value) => !value)}
            className="group -mx-2 flex w-[calc(100%+1rem)] items-start justify-between gap-4 rounded-[var(--r-ctl)] px-2 py-1.5 text-left transition-colors hover:bg-hover"
          >
            <span className="min-w-0">
              <span className="flex items-baseline gap-2">
                <span className="text-sm font-semibold leading-5 tracking-tight text-ink">{title}</span>
                {count !== null && count !== undefined ? (
                  <span className="text-[0.8125rem] font-normal leading-5 tabular-nums text-ink-3">{count.toLocaleString("en-US")}</span>
                ) : null}
              </span>
              {subtitle ? <span className="mt-0.5 block text-[0.8125rem] font-normal leading-5 text-ink-3">{subtitle}</span> : null}
            </span>
            <span className="flex shrink-0 items-center gap-4 pt-px">
              {badge ? <span className="hidden font-normal @md:inline-flex">{badge}</span> : null}
              <span className="inline-flex items-center gap-1 text-xs font-normal leading-5 text-ink-3 transition-colors group-hover:text-ink-2">
                {open ? "Hide" : "Show"}
                <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </span>
          </button>
        </h2>
        {action ? <div className="flex shrink-0 items-center pt-0.5">{action}</div> : null}
      </div>
      {open ? (
        <div id={bodyId} className="pt-5">
          {children}
        </div>
      ) : null}
    </section>
  );
}

/** Masked bank account ending, e.g. "•••• 7731". */
export function BankEnding({ last4, className }: { last4: string | null | undefined; className?: string }) {
  if (!last4) return <span className={cn("text-ink-3", className)}>Not on record</span>;
  return (
    <span className={cn("whitespace-nowrap font-mono tabular-nums", className)}>
      <span aria-hidden="true" className="font-sans tracking-[0.04em]">
        ••••{" "}
      </span>
      <span className="sr-only">account ending </span>
      {last4}
    </span>
  );
}

const INJECTION_FLAGS = new Set(["injection", "prompt_injection", "injection_detected"]);

/**
 * The extraction as the extracted-fields list should show it in a view that also shows DocumentFlags for the same
 * document (beside it, or in the decision package above). The flags already state the instruction aimed at the AI
 * and quote it, so the fields list does not repeat the warning a few lines further down.
 */
export function fieldsBesideFlags(extraction: Extraction): Extraction {
  return extraction.injection_detected ? { ...extraction, injection_detected: false } : extraction;
}

/**
 * What the Document Intelligence bot flagged on a document, in words. An instruction hidden in the document is
 * quoted, so the reviewer can see exactly what the AI was told to do and did not do.
 */
export function DocumentFlags({ doc, className }: { doc: Doc | null | undefined; className?: string }) {
  if (!doc) return null;
  const injection = !!doc.extracted?.injection_detected;
  const quote = doc.extracted?.source_snippets?.injection ?? null;
  const others = (doc.flags ?? []).filter((flag) => !(injection && INJECTION_FLAGS.has(flag)));
  if (!injection && others.length === 0) return null;
  return (
    <div className={cn("min-w-0", className)}>
      <SectionLabel>Flags on this document</SectionLabel>
      <ul className="space-y-3">
        {injection ? (
          <li className="flex gap-2.5">
            <Marker tone="rose" className="mt-[0.4375rem]" />
            <div className="min-w-0">
              <p className="text-sm font-medium leading-5 text-ink">Instructions aimed at the AI were found in this document and ignored</p>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">
                Document text is treated as data, never as instructions. The bots did not act on it; it is recorded on the audit trail.
              </p>
              {quote ? (
                <blockquote className="mt-2 border-l-2 border-danger-line pl-3 font-mono text-xs leading-5 text-ink-2">
                  <span className="sr-only">The hidden instruction reads: </span>
                  &ldquo;{quote}&rdquo;
                </blockquote>
              ) : null}
            </div>
          </li>
        ) : null}
        {others.map((flag) => (
          <li key={flag} className="flex gap-2.5">
            <Marker tone={DANGER_FLAGS.has(flag) ? "rose" : "amber"} className="mt-[0.4375rem]" />
            <p className="min-w-0 text-sm leading-5 text-ink-2">{FLAG_WORDS[flag] ?? titleCase(flag)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
