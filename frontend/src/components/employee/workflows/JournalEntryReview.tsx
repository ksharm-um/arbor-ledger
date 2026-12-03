"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Pencil, Undo2, X } from "lucide-react";
import { DocumentPreview, ExtractionFields, JournalEntryTable } from "@/components/domain";
import { Disclosure, Button, ConfirmDialog, ErrorState, Field, Input, LoadingBlock, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/format";
import type { JournalEntry } from "@/lib/types";
import { groupAccounts, previewCorrection, recodeLineIndex, resolveAccountCode } from "./helpers";
import { EvidenceList, ExactAction, Impact, Policy, Reasons, Recommendation } from "./package-parts";
import { DecisionBar, DocumentFlags, fieldsBesideFlags, SectionLabel, type AccountsState, type ControlProps } from "./parts";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Class B review of a proposed journal entry: approve as proposed, re-code it (the correction becomes a lesson
 * for the Learning bot), send it back to the bot, or reject it.
 */
export function JournalEntryReview({
  approval,
  context,
  detail,
  decision,
  accounts,
}: ControlProps & { accounts: AccountsState }) {
  const allowed = approval.allowed_decisions ?? [];
  const payload = approval.action.payload ?? {};
  const entry: JournalEntry | null =
    detail.data?.entry ?? context.journal_entries.find((row) => row.id === approval.entry_id) ?? null;
  const doc = detail.data?.document ?? context.document;

  const [correcting, setCorrecting] = useState(false);
  const [accountChoice, setAccountChoice] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const [note, setNote] = useState("");
  const [dialog, setDialog] = useState<"approve" | "return" | "reject" | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLSelectElement>(null);
  /** set when the form was closed with Cancel correction, so focus goes back to the Correct button */
  const returnFocus = useRef(false);
  const barRef = useRef<HTMLDivElement>(null);

  const targetIndex = entry ? recodeLineIndex(entry) : -1;
  const targetLine = entry && targetIndex >= 0 ? (entry.lines[targetIndex] ?? null) : null;

  const recommended = useMemo(
    () => resolveAccountCode(payload.recommended_account, accounts.data),
    [payload.recommended_account, accounts.data],
  );
  const quickOptions = (approval.options ?? []).filter((option) => !!option.account_code);
  const defaultAccount = recommended ?? quickOptions[0]?.account_code ?? targetLine?.account_code ?? "";
  const accountCode = accountChoice ?? defaultAccount;
  const account = accounts.data?.find((row) => row.code === accountCode) ?? null;
  const groups = useMemo(() => groupAccounts(accounts.data ?? []), [accounts.data]);

  const unchanged = !!targetLine && targetLine.account_code === accountCode && memo.trim() === "";
  const preview = entry && account ? previewCorrection(entry, account, memo) : null;
  const subject = account ? `${account.code} ${account.name}` : accountCode;

  // The form opens next to the entry it corrects: bring it into view (clear of the action bar pinned to the bottom of
  // the screen) and put the cursor in its first field. The button that opened it is replaced by the form's own
  // actions, so focus would otherwise be lost; closing the form hands focus back to Correct.
  useEffect(() => {
    if (correcting) {
      accountRef.current?.focus({ preventScroll: true });
      formRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
    } else if (returnFocus.current) {
      returnFocus.current = false;
      // Correct itself, or "More" when a phone folds the alternatives away
      const bar = barRef.current;
      const target = [bar?.querySelector("[data-correct-toggle]"), bar?.querySelector("[aria-expanded][aria-controls]")].find(
        (el): el is HTMLElement => el instanceof HTMLElement && el.getClientRects().length > 0,
      );
      target?.focus({ preventScroll: true });
    }
  }, [correcting]);

  const closeCorrection = () => {
    returnFocus.current = true;
    setCorrecting(false);
  };

  const saveCorrection = async () => {
    if (!accountCode || unchanged) return;
    const ok = await decision.submitQuiet(
      "correct",
      {
        decision: "correct",
        correction: { account_code: accountCode, memo: memo.trim() || undefined },
        note: note.trim() || undefined,
      },
      subject,
    );
    if (ok) setCorrecting(false);
  };

  const correctionForm =
    correcting && allowed.includes("correct") ? (
      // its actions (Cancel correction, Save correction and approve) take over the action bar while it is open
      <div ref={formRef} className="animate-fade-in scroll-mb-32 scroll-mt-24 rounded-[var(--r-ctl)] border border-line-2 bg-well p-4 sm:p-5">
        <div className="mb-4 min-w-0">
          <p className="text-sm font-semibold leading-5 text-ink">Correct the coding</p>
          <p className="mt-0.5 text-xs leading-5 text-ink-3">
            The amount, vendor and Accounts Payable line stay as proposed. Only the debit account and memo change.
          </p>
        </div>

        {quickOptions.length > 0 ? (
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-ink-3">Suggested:</span>
            {quickOptions.map((option) => {
              const active = option.account_code === accountCode;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  disabled={decision.busy}
                  onClick={() => setAccountChoice(option.account_code)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[var(--r-ctl)] border px-2.5 text-xs font-medium transition-colors disabled:opacity-50",
                    active ? "border-ink-4 bg-raised text-ink" : "border-line-2 text-ink-2 hover:border-ink-4 hover:text-ink",
                  )}
                >
                  {active ? <Check className="size-3" strokeWidth={2.25} aria-hidden="true" /> : null}
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="grid gap-4 @xl:grid-cols-2">
          <Field
            label="Book the debit to"
            required
            hint={
              accounts.loading
                ? "Loading the chart of accounts…"
                : recommended && recommended === accountCode
                  ? "Pre-selected from the Controller Bot's recommendation."
                  : undefined
            }
            error={accounts.error ? "The chart of accounts did not load." : null}
          >
            <Select
              ref={accountRef}
              value={accountCode}
              disabled={decision.busy || accounts.loading || !accounts.data}
              onChange={(event) => setAccountChoice(event.target.value)}
            >
              {!accounts.data ? <option value={accountCode}>{accountCode || "Loading…"}</option> : null}
              {accounts.data && !account ? <option value={accountCode}>Choose an account…</option> : null}
              {groups.map((group) => (
                <optgroup key={group.type} label={group.label}>
                  {group.accounts.map((row) => (
                    <option key={row.code} value={row.code}>
                      {row.code} · {row.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Memo" hint="Optional. Replaces the entry memo.">
            <Input
              value={memo}
              maxLength={200}
              placeholder={entry?.memo ?? "Entry memo"}
              disabled={decision.busy}
              onChange={(event) => setMemo(event.target.value)}
            />
          </Field>
        </div>
        {accounts.error ? (
          <div className="mt-2">
            <Button size="sm" variant="secondary" onClick={() => void accounts.refresh()}>
              Reload accounts
            </Button>
          </div>
        ) : null}
        <Field label="Note for the audit trail" hint="Optional. Why this coding is right. The Learning Bot reads it." className="mt-4">
          <Textarea
            rows={2}
            value={note}
            disabled={decision.busy}
            placeholder="e.g. Over the capitalization threshold and has a multi-year useful life."
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        {preview ? (
          <div className="mt-5">
            <SectionLabel
              aside={
                targetLine && account ? (
                  <span className="tabular-nums">
                    <span className="font-mono">{targetLine.account_code}</span> {targetLine.account_name} <span aria-hidden="true">→</span>
                    <span className="sr-only"> becomes </span>{" "}
                    <span className="font-medium text-ink">
                      <span className="font-mono">{account.code}</span> {account.name}
                    </span>
                  </span>
                ) : null
              }
            >
              Preview after correction
            </SectionLabel>
            <JournalEntryTable entry={preview} highlightAccount={account?.code ?? null} />
          </div>
        ) : null}

        {unchanged ? (
          <p className="mt-4 text-xs leading-5 text-ink-3">Pick a different account or change the memo to record a correction.</p>
        ) : null}
      </div>
    ) : null;

  return (
    <>
      {correctionForm ? <div className="p-5">{correctionForm}</div> : null}
      <div className="px-5 py-3"><Disclosure title="Entry and evidence">
      <div className="grid gap-x-10 gap-y-10 px-5 pb-8 pt-6 @[64rem]:grid-cols-[minmax(0,8fr)_minmax(0,7fr)]">
        {/* the proposal */}
        <div className="min-w-0 space-y-8">
          <div className="min-w-0">
            <SectionLabel>Proposed entry</SectionLabel>
            {entry ? (
              <JournalEntryTable entry={entry} highlightAccount={targetLine?.account_code ?? null} />
            ) : detail.loading ? (
              <div className="rounded-[var(--r-ctl)] border border-line p-4">
                <LoadingBlock rows={4} />
              </div>
            ) : detail.error ? (
              <ErrorState error={detail.error} onRetry={() => void detail.refresh()} title="The proposed entry did not load" />
            ) : (
              <p className="rounded-[var(--r-ctl)] border border-dashed border-line-2 px-3 py-4 text-sm text-ink-3">
                No journal entry is attached to this decision.
              </p>
            )}
            {targetLine ? (
              <p className="mt-2.5 text-xs leading-5 text-ink-3">
                The highlighted line ({targetLine.account_code} {targetLine.account_name}) is the coding under review. Accounts Payable is the control
                account and never changes.
              </p>
            ) : null}
          </div>



          <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2 @[64rem]:grid-cols-1 @[84rem]:grid-cols-2">
            <Reasons approval={approval} />
            <Recommendation approval={approval} />
            <Impact approval={approval} />
            <Policy approval={approval} />
          </div>
        </div>

        {/* the evidence */}
        <div className="min-w-0 space-y-8">
          <DocumentFlags doc={doc} />
          {doc ? (
            <div className="min-w-0">
              <SectionLabel>Source document</SectionLabel>
              <DocumentPreview portal="employee" doc={doc} className="h-[28rem]" />
            </div>
          ) : null}
          {doc?.extracted ? <ExtractionFields extraction={fieldsBesideFlags(doc.extracted)} /> : null}
          <EvidenceList approval={approval} context={context} />
          <ExactAction approval={approval} />
        </div>
      </div>

      </Disclosure></div>
      <div ref={barRef} className="contents">
        {correctionForm ? (
          // while correcting, the bar holds the form's two actions and nothing else
          <DecisionBar
            hint="Your correction is captured as a lesson, and the Learning Bot will propose a rule from it."
            primary={
              <Button
                icon={<Check />}
                loading={decision.busyKey === "correct"}
                disabled={decision.busy || !account || unchanged}
                onClick={() => void saveCorrection()}
              >
                Save correction and approve
              </Button>
            }
          >
            <Button variant="secondary" icon={<X />} disabled={decision.busy} onClick={closeCorrection}>
              Cancel correction
            </Button>
          </DecisionBar>
        ) : (
          <DecisionBar
            hint={allowed.includes("correct") ? "Your correction is captured as a lesson, and the Learning Bot will propose a rule from it." : null}
            primary={
              allowed.includes("approve") ? (
                <Button icon={<Check />} loading={decision.busyKey === "approve"} disabled={decision.busy} onClick={() => setDialog("approve")}>
                  Approve as proposed
                </Button>
              ) : null
            }
          >
            {allowed.includes("reject") ? (
              <Button variant="secondary" icon={<X />} disabled={decision.busy} onClick={() => setDialog("reject")}>
                Reject
              </Button>
            ) : null}
            {allowed.includes("return") ? (
              <Button variant="secondary" icon={<Undo2 />} disabled={decision.busy} onClick={() => setDialog("return")}>
                Return to bot
              </Button>
            ) : null}
            {allowed.includes("correct") ? (
              <Button
                variant="secondary"
                icon={<Pencil />}
                aria-expanded={false}
                data-correct-toggle=""
                disabled={decision.busy}
                onClick={() => setCorrecting(true)}
              >
                Correct
              </Button>
            ) : null}
          </DecisionBar>
        )}
      </div>

      <ConfirmDialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title="Approve this entry as proposed?"
        description={
          entry ? (
            <>
              <span className="font-mono">{entry.id}</span> posts to the ledger as proposed
              {targetLine ? (
                <>
                  , with the debit to <span className="font-mono">{targetLine.account_code}</span> {targetLine.account_name}
                </>
              ) : null}
              . The workflow moves on: Cash Operations Bot prepares the payment and asks the client to authorize it.
            </>
          ) : (
            "The entry posts to the ledger as proposed and the workflow moves on to the payment."
          )
        }
        confirmLabel="Approve as proposed"
        onConfirm={() => decision.submit("approve", { decision: "approve" })}
      />
      <ConfirmDialog
        open={dialog === "return"}
        onClose={() => setDialog(null)}
        title="Return this entry to the bot?"
        description="The Accounting Bot re-runs its proposal with your note. Nothing posts until a new proposal is approved."
        confirmLabel="Return to bot"
        noteLabel="What should the bot reconsider?"
        notePlaceholder="e.g. Check whether installation should be capitalized with the machine."
        noteRequired
        onConfirm={(text) => decision.submit("return", { decision: "return", note: text })}
      />
      <ConfirmDialog
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone="danger"
        title="Reject this entry?"
        description="The entry is not posted, no payment is prepared and the workflow closes as rejected."
        confirmLabel="Reject entry"
        noteLabel="Reason for rejecting"
        noteRequired
        onConfirm={(text) => decision.submit("reject", { decision: "reject", note: text })}
      />
    </>
  );
}
