"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, ConfirmDialog, Field, Textarea } from "@/components/ui";
import { cn } from "@/lib/format";
import type { Approval, ApprovalOption, BankTxn, DecisionInput, TodoItem } from "@/lib/types";
import { answerParts, NOT_RECOGNIZED_NOTE, restatedOnPage } from "./helpers";
import {
  AnswerUse,
  checkedContent,
  DecisionGrid,
  DecisionPanel,
  ImpactNote,
  PanelBand,
  PanelFooter,
  Question,
  StatementLine,
  WhoChecked,
} from "./parts";
import { useDecide } from "./useDecide";

/** Arrow keys move through the answers (and pick them), wrapping at either end, as in any radio group. */
const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * The suggested answers as ordinary radio rows, keyboard-operated like a native radio group: one Tab stop (the picked
 * answer, or the first), arrow keys to move and pick. Choosing the picked row again clears it, so the client can fall
 * back to typing an answer of their own.
 */
function QuickAnswers({
  options,
  value,
  onChange,
  disabled,
}: {
  options: ApprovalOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled: boolean;
}) {
  const labelId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const picked = options.findIndex((option) => option.id === value);
  const tabStop = picked >= 0 ? picked : 0;

  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = STEP[event.key];
    if (!step || disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    buttons.current[next]?.focus();
    onChange(options[next].id);
  };

  return (
    <div>
      <p id={labelId} className="ui-label mb-2">
        Quick answers
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="divide-y divide-line rounded-[var(--r-ctl)] border border-line-2 bg-field">
        {options.map((option, index) => {
          const selected = option.id === value;
          return (
            <button
              key={option.id}
              ref={(node) => {
                buttons.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={index === tabStop ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(selected ? null : option.id)}
              onKeyDown={onKeyDown(index)}
              className={cn(
                "flex min-h-10 w-full items-center gap-3 px-3 py-2 text-left text-sm leading-5 transition-colors -outline-offset-2 first:rounded-t-[calc(var(--r-ctl)-1px)] last:rounded-b-[calc(var(--r-ctl)-1px)] disabled:cursor-not-allowed disabled:opacity-60",
                selected ? "bg-well font-medium text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                  selected ? "border-invert bg-invert" : "border-ink-4 bg-field",
                )}
              >
                {selected ? <span className="size-1.5 rounded-full bg-on-invert" /> : null}
              </span>
              <span className="min-w-0 flex-1 break-words">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** What the client answered, in place of the question once it is answered. */
function AnswerOnFile({ approval, txn }: { approval: Approval; txn: BankTxn | null }) {
  if (approval.status === "rejected") {
    return (
      <div>
        <p className="ui-label">Your answer</p>
        <p className="mt-1.5 text-[0.9375rem] leading-6 text-ink">You do not recognize this transaction.</p>
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">
          It was flagged for your accountant to check with the bank. Nothing is booked until that is settled.
        </p>
      </div>
    );
  }
  const answer = answerParts(approval, txn);
  if (!answer) return null;
  return (
    <div>
      <p className="ui-label">Your answer</p>
      {answer.option ? <p className="mt-1.5 break-words text-[0.9375rem] font-medium leading-6 text-ink">{answer.option.label}</p> : null}
      {answer.details ? (
        <p
          className={cn(
            "break-words",
            answer.option ? "mt-0.5 text-[0.8125rem] leading-5 text-ink-2" : "mt-1.5 text-[0.9375rem] leading-6 text-ink",
          )}
        >
          {answer.details}
        </p>
      ) : null}
    </div>
  );
}

export function TransactionExplanation({
  item,
  readOnly,
  onDecided,
}: {
  item: TodoItem;
  readOnly: boolean;
  onDecided: (updated: TodoItem) => void;
}) {
  const { approval, txn } = item;
  const { busy, decide } = useDecide(approval.id, onDecided);
  const [optionId, setOptionId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [confirmUnknown, setConfirmUnknown] = useState(false);
  const [sending, setSending] = useState(false);

  const options = approval.options ?? [];
  const allowed = approval.allowed_decisions ?? [];
  const canExplain = !readOnly && allowed.includes("approve");
  const canReject = !readOnly && allowed.includes("reject");
  const explanation = text.trim();
  const ready = Boolean(optionId) || explanation.length > 0;

  const send = async () => {
    if (!ready || busy) return;
    const input: DecisionInput = { decision: "approve" };
    if (optionId) input.option_id = optionId;
    if (explanation) input.explanation = explanation;
    setSending(true);
    try {
      await decide(input, "Explanation sent - thank you");
    } catch {
      /* the failure was toasted; the form keeps what was typed */
    } finally {
      setSending(false);
    }
  };

  // Beside the form while it is open: how the answer is used (the bot's note) and why it matters. The bank line
  // evidence is the card itself, so it is not listed again. Once answered, the answer replaces all of that.
  const showAnswerUse = !readOnly && Boolean(approval.recommendation);
  const showImpact = !readOnly && Boolean(approval.impact);
  const checked = checkedContent(approval, "What we looked at", {
    restated: restatedOnPage(item, { txn: Boolean(txn) }),
    recommendation: false,
  });
  const reasons =
    showAnswerUse || checked || showImpact ? (
      <>
        {showAnswerUse ? <AnswerUse approval={approval} /> : null}
        <WhoChecked approval={approval} content={checked} title="What we looked at" />
        {showImpact ? <ImpactNote approval={approval} /> : null}
      </>
    ) : null;
  const answered = readOnly && (approval.status === "rejected" || Boolean(answerParts(approval, txn)));

  // The bank line, then the question and the answer form while open, or the answer once given.
  const panel =
    !readOnly || txn || answered ? (
      <DecisionPanel waiting={!readOnly}>
        {txn ? (
          <PanelBand>
            {/* once answered, the answer below is the explanation on file */}
            <StatementLine txn={txn} label="The bank transaction" showExplanation={!readOnly} />
          </PanelBand>
        ) : null}

        {readOnly ? (
          answered ? (
            <PanelBand divided={Boolean(txn)} className="py-5">
              <AnswerOnFile approval={approval} txn={txn} />
            </PanelBand>
          ) : null
        ) : (
          <PanelBand divided={Boolean(txn)} className="space-y-5 py-5">
            <Question label="What we need to know" text={approval.summary || "What was this transaction for?"} />

            {canExplain ? (
              <>
                {options.length > 0 ? <QuickAnswers options={options} value={optionId} onChange={setOptionId} disabled={busy} /> : null}
                <Field
                  label={options.length > 0 ? "Add details (optional if you picked an option)" : "Tell us what this was"}
                  hint={
                    showAnswerUse
                      ? "A sentence is plenty."
                      : "A sentence is plenty. We use it to book this correctly and to recognize it next time."
                  }
                >
                  <Textarea
                    rows={3}
                    value={text}
                    disabled={busy}
                    placeholder="For example: an equipment lease payment, a customer refund, or a personal expense"
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                        event.preventDefault();
                        void send();
                      }
                    }}
                  />
                </Field>
              </>
            ) : null}
          </PanelBand>
        )}

        {canExplain || canReject ? (
          <PanelFooter note={canExplain && !ready ? "Pick a quick answer or type a few words to continue." : null}>
            {canReject ? (
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmUnknown(true)}>
                I do not recognize this
              </Button>
            ) : null}
            {canExplain ? (
              <Button loading={sending} disabled={!ready || busy} onClick={() => void send()}>
                Send explanation
              </Button>
            ) : null}
          </PanelFooter>
        ) : null}
      </DecisionPanel>
    ) : null;

  return (
    <div className="space-y-8">
      {panel ? <DecisionGrid main={panel} aside={reasons} /> : reasons ? <div className="max-w-xl space-y-7">{reasons}</div> : null}

      <ConfirmDialog
        open={confirmUnknown}
        onClose={() => setConfirmUnknown(false)}
        tone="danger"
        title="You do not recognize this transaction?"
        description="We flag it for your accountant right away so it can be checked with the bank. Nothing is booked until that is settled."
        confirmLabel="Yes, flag it"
        onConfirm={() => decide({ decision: "reject", note: NOT_RECOGNIZED_NOTE }, "Flagged for your accountant")}
      />
    </div>
  );
}
