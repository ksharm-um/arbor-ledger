"use client";

import { useState, type ReactNode } from "react";
import { Check, Pencil, Undo2, X } from "lucide-react";
import { Disclosure, Button, ConfirmDialog, type ButtonVariant } from "@/components/ui";
import type { Decision } from "@/lib/types";
import { EvidenceList, ExactAction, Impact, Policy, Reasons, Recommendation } from "./package-parts";
import { DecisionBar, DocumentFlags, type ControlProps } from "./parts";

const DECISION_UI: Record<
  Decision,
  { label: string; variant: ButtonVariant; icon: ReactNode; needsNote: boolean; title: string; description: string; noteLabel: string; danger?: boolean }
> = {
  approve: {
    label: "Approve",
    variant: "primary",
    icon: <Check />,
    needsNote: false,
    title: "Approve this action?",
    description: "The exact action shown in the package is carried out.",
    noteLabel: "Note",
  },
  correct: {
    label: "Correct",
    variant: "secondary",
    icon: <Pencil />,
    needsNote: true,
    title: "Record a correction",
    description: "Describe what should change. The correction is carried on the audit trail.",
    noteLabel: "What should be different?",
  },
  return: {
    label: "Return to bot",
    variant: "secondary",
    icon: <Undo2 />,
    needsNote: true,
    title: "Return this to the bot?",
    description: "The bot reworks its proposal with your note. Nothing is executed.",
    noteLabel: "What should the bot reconsider?",
  },
  reject: {
    label: "Reject",
    variant: "secondary",
    icon: <X />,
    needsNote: true,
    title: "Reject this action?",
    description: "The proposed action will not be carried out.",
    noteLabel: "Reason for rejecting",
    danger: true,
  },
};

/** Fallback controls for approval kinds without a dedicated layout: one button per allowed decision. */
export function GenericDecision({ approval, context, detail, decision }: ControlProps) {
  const [dialog, setDialog] = useState<Decision | null>(null);
  const active = dialog ? DECISION_UI[dialog] : null;

  const button = (kind: Decision) => {
    const ui = DECISION_UI[kind];
    if (!ui) return null;
    return (
      <Button key={kind} variant={ui.variant} icon={ui.icon} loading={decision.busyKey === kind} disabled={decision.busy} onClick={() => setDialog(kind)}>
        {ui.label}
      </Button>
    );
  };

  return (
    <>
      <div className="space-y-9 px-5 pb-8 pt-6">
        <DocumentFlags doc={detail.data?.document ?? context.document} />
      <div className="px-5 py-3"><Disclosure title="Evidence and policy">
        <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
          <Reasons approval={approval} />
          <Recommendation approval={approval} />
          <Impact approval={approval} />
          <Policy approval={approval} />
        </div>
        <EvidenceList approval={approval} context={context} />
        <ExactAction approval={approval} className="max-w-3xl" />
      </Disclosure></div>
      </div>

      {approval.allowed_decisions.length === 0 ? (
        <p className="border-t border-line px-5 py-4 text-sm text-ink-3">No decision is available on this package right now.</p>
      ) : (
        <DecisionBar
          hint="Rejecting or returning needs a note so the bot and the audit trail know why."
          primary={approval.allowed_decisions.includes("approve") ? button("approve") : null}
        >
          {approval.allowed_decisions.filter((kind) => kind !== "approve").map((kind) => button(kind))}
        </DecisionBar>
      )}
      {/* every decision is confirmed; the ones that send work back or stop it also need a note */}
      <ConfirmDialog
        open={!!dialog && !!active}
        onClose={() => setDialog(null)}
        tone={active?.danger ? "danger" : "primary"}
        title={active?.title ?? ""}
        description={active?.description}
        confirmLabel={active?.label}
        noteLabel={active?.needsNote ? active.noteLabel : undefined}
        noteRequired={active?.needsNote}
        onConfirm={async (note) => {
          if (!dialog) return;
          await decision.submit(dialog, active?.needsNote ? { decision: dialog, note } : { decision: dialog });
        }}
      />
    </>
  );
}
