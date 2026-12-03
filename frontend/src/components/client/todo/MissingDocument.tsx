"use client";

import { useState } from "react";
import { Button, ConfirmDialog } from "@/components/ui";
import { DocumentPreview } from "@/components/domain";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { TodoItem } from "@/lib/types";
import { DropArea } from "./DropArea";
import { restatedOnPage } from "./helpers";
import {
  BillLines,
  checkedContent,
  DecisionGrid,
  DecisionPanel,
  DetailSection,
  ImpactNote,
  PanelBand,
  PanelFooter,
  Question,
  ReceivedNote,
  StatementLine,
  WhoChecked,
} from "./parts";
import { useDecide } from "./useDecide";

export function MissingDocument({
  item,
  readOnly,
  onDecided,
}: {
  item: TodoItem;
  readOnly: boolean;
  onDecided: (updated: TodoItem) => void;
}) {
  const { approval, txn, bill, document: doc } = item;
  const upload = useAction();
  const { busy: deciding, decide } = useDecide(approval.id, onDecided);
  const [confirmNone, setConfirmNone] = useState(false);

  const allowed = approval.allowed_decisions ?? [];
  const canUpload = !readOnly;
  const canReject = !readOnly && allowed.includes("reject");
  const busy = upload.busy || deciding;

  const sendFile = (file: File) => {
    void upload.run(() => clientApi.uploadForTodo(approval.id, file), {
      success: "Document sent - thank you",
      error: "Upload failed",
      onSuccess: onDecided,
    });
  };

  // Why we ask and what happens without it, while the request is open. The bank line and the bill are the cards in
  // the panel, so they are not listed again. Once answered, the banner above says what happened instead.
  const checked = readOnly
    ? null
    : checkedContent(approval, "Why we are asking", {
        restated: restatedOnPage(item, { txn: Boolean(txn), bill: Boolean(bill), document: Boolean(doc) }),
      });
  const showImpact = !readOnly && Boolean(approval.impact);
  const hasSubject = Boolean(txn || bill);
  // the request itself, while open; once answered only when the panel would otherwise be empty
  const showRequest = !readOnly || !hasSubject;

  return (
    <div className="space-y-8">
      <DecisionGrid
        main={
          <DecisionPanel waiting={!readOnly}>
            {txn ? (
              <PanelBand>
                <StatementLine txn={txn} label="The transaction it belongs to" />
              </PanelBand>
            ) : null}
            {bill ? (
              <PanelBand divided={Boolean(txn)}>
                <BillLines bill={bill} label="The bill it belongs to" />
              </PanelBand>
            ) : null}

            {showRequest ? (
              <PanelBand divided={hasSubject} className="space-y-5 py-5">
                <Question
                  label={readOnly ? "What we asked for" : "What we need"}
                  text={approval.summary || "Please send the document that goes with this item."}
                />

                {doc && !readOnly ? <ReceivedNote filename={doc.filename} /> : null}

                {canUpload ? (
                  <div>
                    <p className="ui-label mb-2">Send the document</p>
                    <DropArea
                      onFile={sendFile}
                      busy={upload.busy}
                      disabled={deciding}
                      title="Drag the document here"
                      busyLabel="Sending to Document Intelligence Bot"
                    />
                  </div>
                ) : null}
              </PanelBand>
            ) : null}

            {canReject ? (
              <PanelFooter note="No document? Tell us why and your accountant takes it from there.">
                <Button variant="secondary" disabled={busy} onClick={() => setConfirmNone(true)}>
                  I do not have it
                </Button>
              </PanelFooter>
            ) : null}
          </DecisionPanel>
        }
        aside={
          checked || showImpact ? (
            <>
              <WhoChecked approval={approval} content={checked} title="Why we are asking" />
              {showImpact ? <ImpactNote approval={approval} /> : null}
            </>
          ) : null
        }
      />

      {doc && readOnly ? (
        <DetailSection title="What you sent">
          <DocumentPreview key={doc.id} portal="client" doc={doc} className="h-[32rem] @2xl/detail:h-[40rem]" />
        </DetailSection>
      ) : null}

      <ConfirmDialog
        open={confirmNone}
        onClose={() => setConfirmNone(false)}
        title="You do not have this document?"
        description="Add a short note so your accountant knows how to treat it - for example where the purchase was made or who might have the receipt."
        confirmLabel="Send note"
        noteLabel="What should we know?"
        notePlaceholder="For example: paid in cash at the market, no receipt was given"
        noteRequired
        onConfirm={(note) => decide({ decision: "reject", note }, "Thanks - your accountant has your note")}
      />
    </div>
  );
}
