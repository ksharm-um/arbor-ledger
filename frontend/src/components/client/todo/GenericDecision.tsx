"use client";

import { useState } from "react";
import { Button, ConfirmDialog } from "@/components/ui";
import { DocumentPreview } from "@/components/domain";
import type { TodoItem } from "@/lib/types";
import { policySentence, readableText, restatedOnPage } from "./helpers";
import {
  BillLines,
  checkedContent,
  DecisionGrid,
  DecisionPanel,
  DetailSection,
  ImpactNote,
  Lede,
  PanelBand,
  PanelFooter,
  PolicyNote,
  StatementLine,
  Unbroken,
  WhoChecked,
} from "./parts";
import { useDecide } from "./useDecide";

/** Any to-do kind without a dedicated layout: the full decision package plus Approve / Decline. */
export function GenericDecision({
  item,
  readOnly,
  onDecided,
}: {
  item: TodoItem;
  readOnly: boolean;
  onDecided: (updated: TodoItem) => void;
}) {
  const { approval, bill, txn, document: doc } = item;
  const { busy, decide } = useDecide(approval.id, onDecided);
  const [dialog, setDialog] = useState<"approve" | "reject" | "return" | null>(null);

  const allowed = readOnly ? [] : (approval.allowed_decisions ?? []);
  const canApprove = allowed.includes("approve");
  const canReject = allowed.includes("reject");
  const canReturn = allowed.includes("return");
  const canAct = canApprove || canReject || canReturn;

  const description = approval.action?.description;
  const hasPanel = Boolean(description || bill || txn || canAct);
  // The bill, the bank line and the document have their own place on the page, so the checks do not list them
  // again. Once decided, "What happens next" and why it comes to you are pre-decision copy: the banner says what
  // happened.
  const checked = checkedContent(approval, "Who checked this", {
    restated: restatedOnPage(item, { bill: Boolean(bill), txn: Boolean(txn), document: Boolean(doc) }),
  });
  const showImpact = !readOnly && Boolean(approval.impact);
  const showPolicy = !readOnly && Boolean(policySentence(approval.policy));
  const hasReasons = Boolean(checked) || showImpact || showPolicy;

  const panel = hasPanel ? (
    <DecisionPanel waiting={!readOnly}>
      {description ? (
        <PanelBand>
          <p className="ui-label">{readOnly ? "What was asked" : "What you are approving"}</p>
          <p className="mt-1.5 break-words text-[0.9375rem] font-medium leading-6 text-ink">
            <Unbroken text={description} />
          </p>
        </PanelBand>
      ) : null}
      {bill ? (
        <PanelBand divided={Boolean(description)}>
          <BillLines bill={bill} label="Related bill" />
        </PanelBand>
      ) : null}
      {txn ? (
        <PanelBand divided={Boolean(description || bill)}>
          <StatementLine txn={txn} label="Related bank transaction" />
        </PanelBand>
      ) : null}
      {canAct ? (
        <PanelFooter>
          {canReturn ? (
            <Button variant="ghost" disabled={busy} onClick={() => setDialog("return")}>
              Send back with a question
            </Button>
          ) : null}
          {canReject ? (
            <Button variant="secondary" disabled={busy} onClick={() => setDialog("reject")}>
              Decline
            </Button>
          ) : null}
          {canApprove ? (
            <Button disabled={busy} onClick={() => setDialog("approve")}>
              Approve
            </Button>
          ) : null}
        </PanelFooter>
      ) : null}
    </DecisionPanel>
  ) : null;

  const reasons = hasReasons ? (
    <>
      <WhoChecked approval={approval} content={checked} />
      {showImpact ? <ImpactNote approval={approval} /> : null}
      {showPolicy ? <PolicyNote policy={approval.policy} /> : null}
    </>
  ) : null;

  return (
    <div className="space-y-8">
      {approval.summary ? <Lede text={approval.summary} /> : null}

      {panel ? <DecisionGrid main={panel} aside={reasons} /> : reasons ? <div className="max-w-xl space-y-7">{reasons}</div> : null}

      {doc ? (
        <DetailSection title="Related document">
          <DocumentPreview key={doc.id} portal="client" doc={doc} className="h-[32rem] @2xl/detail:h-[40rem]" />
        </DetailSection>
      ) : null}

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title="Approve this?"
        description={readableText(approval.action?.description || approval.title)}
        confirmLabel="Approve"
        noteLabel="Add a note"
        onConfirm={(note) => decide(note ? { decision: "approve", note } : { decision: "approve" }, "Approved")}
      />
      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title="Decline this?"
        description="Nothing is done without your approval. Your accountant sees your reason and follows up."
        confirmLabel="Decline"
        noteLabel="Why are you declining?"
        noteRequired
        onConfirm={(note) => decide({ decision: "reject", note }, "Declined")}
      />
      <ConfirmDialog
        open={dialog === "return"}
        onClose={() => setDialog(null)}
        title="Send this back?"
        description="It returns to the firm with your question. You will see it here again once it is answered."
        confirmLabel="Send back"
        noteLabel="Your question"
        noteRequired
        onConfirm={(note) => decide({ decision: "return", note }, "Sent back to the firm")}
      />
    </div>
  );
}
