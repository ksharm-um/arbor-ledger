"use client";

import type { ReactNode } from "react";
import { ArrowDown, BookOpen, Building2, FileSpreadsheet, FileText, Landmark, Paperclip, Receipt, ScrollText, StickyNote } from "lucide-react";
import { CopyButton } from "@/components/ui";
import { GUARDRAILS } from "@/lib/bots";
import { cn, readableText } from "@/lib/format";
import type { Approval, Evidence, WorkflowDetail } from "@/lib/types";
import { policyParts, splitPolicies, splitReasons } from "./helpers";
import { SECTION_IDS, SectionLabel, scrollToSection, TextBlock } from "./parts";

const EVIDENCE_ICON: Record<Evidence["type"], ReactNode> = {
  document: <FileText />,
  journal_entry: <BookOpen />,
  bank_txn: <Landmark />,
  rule: <ScrollText />,
  report: <FileSpreadsheet />,
  note: <StickyNote />,
  vendor: <Building2 />,
  bill: <Receipt />,
};

const EVIDENCE_LABEL: Record<Evidence["type"], string> = {
  document: "Document",
  journal_entry: "Journal entry",
  bank_txn: "Bank transaction",
  rule: "Rule",
  report: "Report",
  note: "Note",
  vendor: "Vendor",
  bill: "Bill",
};

/** Which section of the page (if it is rendered) holds the thing a piece of evidence refers to. */
function evidenceTarget(item: Evidence, context: WorkflowDetail): string | null {
  switch (item.type) {
    case "document":
    case "bill":
    case "vendor":
      return context.document || context.bill || context.vendor ? SECTION_IDS.evidence : null;
    case "journal_entry":
      return context.journal_entries.length > 0 ? SECTION_IDS.entries : null;
    case "rule":
      return context.rule ? SECTION_IDS.rule : null;
    case "report":
    case "bank_txn":
      return context.close ? SECTION_IDS.close : null;
    default:
      return null;
  }
}

/** Why the guardrail sent this to a person: the reasons the bot gave, one per line. */
export function Reasons({ approval, label = "Why it needs a person", parts }: { approval: Approval; label?: string; parts?: string[] }) {
  // the API writes dates as 2026-11-24: read them as the rest of the interface does ("Nov 24")
  const reasons = (parts ?? splitReasons(approval.summary)).map((reason) => readableText(reason));
  if (reasons.length === 0) return null;
  return (
    <div className="min-w-0">
      <SectionLabel>{label}</SectionLabel>
      {reasons.length === 1 ? (
        <p className="text-sm leading-6 text-ink-2">{reasons[0]}</p>
      ) : (
        <ul className="space-y-1.5">
          {reasons.map((reason, index) => (
            <li key={index} className="flex gap-2.5 text-sm leading-6 text-ink-2">
              <span aria-hidden="true" className="mt-[0.6875rem] size-1 shrink-0 rounded-full bg-ink-3" />
              <span className="min-w-0">{reason}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Recommendation({ approval }: { approval: Approval }) {
  return <TextBlock label="Recommendation">{readableText(approval.recommendation) || "The bot made no recommendation."}</TextBlock>;
}

export function Impact({ approval }: { approval: Approval }) {
  return <TextBlock label="Impact">{readableText(approval.impact) || "No impact statement was provided."}</TextBlock>;
}

/** The policy (or policies) that fired, each with its code in mono. Without one, the guardrail class explains itself. */
export function Policy({ approval }: { approval: Approval }) {
  const policies = splitPolicies(approval.policy);
  return (
    <div className="min-w-0">
      <SectionLabel>{policies.length > 1 ? "Policies that fired" : "Policy"}</SectionLabel>
      {policies.length === 0 ? (
        <p className="text-sm leading-6 text-ink-2">{GUARDRAILS[approval.guardrail_class]?.description ?? "No policy is attached to this package."}</p>
      ) : (
        <ul className="space-y-1.5">
          {policies.map((policy) => {
            const { code, name } = policyParts(policy);
            return (
              <li key={policy} className="flex gap-2.5 text-sm leading-6 text-ink-2">
                {code ? <span className="w-[3.75rem] shrink-0 pt-px font-mono text-xs leading-6 text-ink-3">{code}</span> : null}
                <span className="min-w-0">{name}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The exact action the decision is bound to, with its hash: if the action changes, it must be approved again. */
export function ExactAction({ approval, className }: { approval: Approval; className?: string }) {
  const hash = approval.action.hash;
  return (
    <div className={cn("min-w-0", className)}>
      <SectionLabel>Exact action</SectionLabel>
      <p className="whitespace-pre-line text-sm font-medium leading-6 text-ink">{approval.action.description}</p>
      <div className="mt-1.5 flex items-start gap-1">
        <p className="min-w-0 flex-1 break-words pt-1 text-xs leading-5 text-ink-3">
          Bound to action <span className="font-mono text-ink-2">{hash || "unhashed"}</span>, version {approval.action_version}. If the action changes,
          it must be approved again.
        </p>
        {hash ? <CopyButton value={hash} aria-label="Copy action hash" /> : null}
      </div>
    </div>
  );
}

/** The evidence the bot attached. A row that points at something on this page jumps to it. */
export function EvidenceList({ approval, context, className }: { approval: Approval; context: WorkflowDetail; className?: string }) {
  const evidence = approval.evidence ?? [];
  return (
    <div className={cn("@container min-w-0", className)}>
      <SectionLabel>Evidence</SectionLabel>
      {evidence.length === 0 ? (
        <p className="text-sm leading-6 text-ink-3">No evidence was attached to this package.</p>
      ) : (
        <ul className="grid border-t border-line @xl:grid-cols-2 @xl:gap-x-8 [&>li]:border-b [&>li]:border-line">
          {evidence.map((item, index) => {
            const target = evidenceTarget(item, context);
            const body = (
              <>
                <span aria-hidden="true" className="mt-0.5 flex shrink-0 text-ink-3 [&>svg]:size-4 [&>svg]:stroke-[1.75]">
                  {EVIDENCE_ICON[item.type] ?? <Paperclip />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[0.8125rem] font-medium leading-5 text-ink">{item.label}</span>
                    {item.id ? <span className="font-mono text-[0.6875rem] leading-5 text-ink-3">{item.id}</span> : null}
                  </span>
                  {item.detail ? <span className="mt-0.5 block text-xs leading-[1.125rem] text-ink-3">{readableText(item.detail)}</span> : null}
                  <span className="sr-only">{EVIDENCE_LABEL[item.type] ?? "Evidence"}</span>
                </span>
              </>
            );
            return (
              <li key={`${item.type}-${item.id ?? index}-${index}`}>
                {target ? (
                  <button
                    type="button"
                    onClick={() => scrollToSection(target)}
                    title={`Jump to this ${(EVIDENCE_LABEL[item.type] ?? "evidence").toLowerCase()} on the page`}
                    className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-[var(--r-ctl)] px-2 py-2.5 text-left transition-colors hover:bg-hover"
                  >
                    {body}
                    <ArrowDown className="mt-0.5 size-3.5 shrink-0 text-ink-4 transition-colors group-hover:text-ink-2" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="flex items-start gap-3 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
