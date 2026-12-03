"use client";

import { useState } from "react";
import { BellRing, Send } from "lucide-react";
import { BotChip, GuardrailBadge } from "@/components/domain";
import { Figure, Panel, PaymentCard, type PaymentRow } from "@/components/fx";
import { Button, Field, Modal, Textarea } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { dateLong, dateTime, money, readableText, timeAgo } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import type { Approval, WorkflowDetail } from "@/lib/types";
import { paymentMethod, payloadText } from "./helpers";
import { EvidenceList, Impact, Policy, Recommendation } from "./package-parts";
import { BankEnding, SectionLabel } from "./parts";

function ReminderModal({ approval, onClose }: { approval: Approval; onClose: () => void }) {
  const { busy, run } = useAction();
  const [body, setBody] = useState(
    `Quick reminder: "${readableText(approval.title)}" is waiting for you in your Arbor Ledger To-do. It takes about a minute, and we pick the work back up as soon as you decide.`,
  );
  const send = () =>
    run(() => employeeApi.sendMessage(approval.client_id, body.trim()), {
      success: `Reminder sent to ${approval.client_name}`,
      onSuccess: onClose,
    });
  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title="Send the client a reminder"
      description={`Posts to the message thread with ${approval.client_name}. They see it in their portal right away.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button icon={<Send />} loading={busy} disabled={body.trim().length === 0} onClick={() => void send()}>
            Send reminder
          </Button>
        </>
      }
    >
      <Field label="Message">
        <Textarea rows={4} value={body} disabled={busy} data-autofocus="" onChange={(event) => setBody(event.target.value)} />
      </Field>
    </Modal>
  );
}

const READ_ONLY = "Read-only for you: only the client can make this decision, in their To-do. The bots resume the moment they do.";

/** Guardrail and policy: the same strip a decision package carries. `waiting` adds whose move it is on the right. */
function AskStrip({ approval, waiting = false }: { approval: Approval; waiting?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 text-[0.8125rem] leading-5">
        <GuardrailBadge klass={approval.guardrail_class} kind={approval.kind} className="shrink-0" />
        {approval.policy ? (
          <>
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <span className={waiting ? "min-w-0 truncate text-ink-3" : "min-w-0 text-ink-3"} title={approval.policy}>
              {approval.policy}
            </span>
          </>
        ) : null}
      </div>
      {waiting ? <p className="shrink-0 text-[0.8125rem] font-medium leading-5 text-info-fg">Waiting on client</p> : null}
    </div>
  );
}

/** What the client was asked, and who asked it. */
function AskTitle({ approval, headingId }: { approval: Approval; headingId: string }) {
  return (
    <>
      <h2 id={headingId} className="text-balance text-lg font-semibold leading-7 tracking-[-0.015em] text-ink">
        {readableText(approval.title)}
      </h2>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
        <span>Requested by</span>
        <BotChip bot={approval.requested_by} />
        <span className="tabular-nums" title={dateTime(approval.requested_at)}>
          {timeAgo(approval.requested_at)}
        </span>
        <span aria-hidden="true" className="text-ink-4">
          ·
        </span>
        <span>Sent to {approval.client_name}</span>
        <span aria-hidden="true" className="text-ink-4">
          ·
        </span>
        <span className="font-mono">{approval.id}</span>
      </p>
    </>
  );
}

/**
 * Work that waits on the client: shown as the client sees it, read-only. A payment authorization is the payment card
 * the client authorizes; anything else is the question they were asked. The firm's one action is a reminder.
 */
export function ClientWaiting({ approval, context }: { approval: Approval; context: WorkflowDetail }) {
  const [reminding, setReminding] = useState(false);
  const headingId = `waiting-${approval.id}`;
  const payload = approval.action.payload ?? {};
  const bill = context.bill;
  const remind = (
    <Button variant="secondary" icon={<BellRing />} onClick={() => setReminding(true)}>
      Send reminder
    </Button>
  );
  const modal = reminding ? <ReminderModal approval={approval} onClose={() => setReminding(false)} /> : null;

  if (approval.kind === "payment_authorization") {
    const payee = payloadText(payload, "payee", "vendor_name") ?? bill?.vendor_name ?? "the vendor";
    const method = payloadText(payload, "method");
    const last4 = payloadText(payload, "bank_last4");
    const rows: PaymentRow[] = [
      { label: "Invoice", value: bill?.invoice_number ?? null, mono: true },
      { label: "Due", value: approval.due_date ? dateLong(approval.due_date) : bill?.due_date ? dateLong(bill.due_date) : null },
      {
        label: "Pay to",
        value: last4 ? (
          <>
            {method ? `${paymentMethod(method)} to ` : null}
            <BankEnding last4={last4} />
          </>
        ) : null,
      },
      { label: "Paid from", value: payloadText(payload, "from_account") },
      {
        label: "Booked as",
        value: bill?.category_code ? (
          <>
            <span className="font-mono text-xs text-ink-3">{bill.category_code}</span> {bill.category_name}
          </>
        ) : null,
      },
    ];
    const amount = approval.amount ?? (typeof payload.amount === "number" ? payload.amount : null) ?? bill?.amount ?? 0;
    return (
      <section aria-labelledby={headingId} className="grid items-start gap-x-10 gap-y-8 @3xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <PaymentCard payee={payee} amount={amount} memo={bill?.description || undefined} status="awaiting" statusLabel="Waiting on client" rows={rows} />
        <div className="min-w-0 space-y-7">
          <div className="space-y-3">
            <AskStrip approval={approval} />
            <AskTitle approval={approval} headingId={headingId} />
          </div>
          <p className="text-sm leading-6 text-ink-2">{READ_ONLY}</p>
          <Impact approval={approval} />
          <div className="border-t border-line pt-5">{remind}</div>
        </div>
        {modal}
      </section>
    );
  }

  const options = approval.options ?? [];
  const txnDescription = payloadText(payload, "description");
  const txnDate = payloadText(payload, "date");
  const txnAmount = typeof payload.amount === "number" ? payload.amount : null;
  return (
    <Panel padded={false} tone="info" role="region" aria-labelledby={headingId} className="@container overflow-clip">
      <header className="px-5 pb-6 pt-5">
        <AskStrip approval={approval} waiting />
        <div className="mt-3 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 flex-[1_1_22rem]">
            <AskTitle approval={approval} headingId={headingId} />
          </div>
          {approval.amount !== null || approval.due_date ? (
            <div className="shrink-0 @lg:text-right">
              {approval.amount !== null ? <Figure value={approval.amount} className="ui-figure block text-[1.75rem]" /> : null}
              {approval.due_date ? <p className="mt-1.5 text-xs leading-4 text-ink-3">Due {dateLong(approval.due_date)}</p> : null}
            </div>
          ) : null}
        </div>
      </header>
      <div className="space-y-9 border-t border-line px-5 pb-8 pt-6">
        {txnDescription ? (
          <div className="min-w-0">
            <SectionLabel>The bank line</SectionLabel>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-y border-line py-3">
              <span className="min-w-0 font-mono text-[0.8125rem] text-ink">{txnDescription}</span>
              <span className="flex shrink-0 items-baseline gap-4 font-mono text-[0.8125rem] tabular-nums">
                {txnDate ? <span className="text-ink-3">{dateLong(txnDate)}</span> : null}
                {txnAmount !== null ? <span className="text-ink">{money(txnAmount)}</span> : null}
              </span>
            </div>
          </div>
        ) : null}
        {approval.summary && !txnDescription ? <p className="max-w-3xl text-[0.9375rem] leading-relaxed text-ink">{readableText(approval.summary)}</p> : null}
        {options.length > 0 ? (
          <div className="min-w-0">
            <SectionLabel>The answers the client can pick</SectionLabel>
            <ul className="divide-y divide-line border-y border-line">
              {options.map((option) => (
                <li key={option.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm leading-5 text-ink-2">
                  <span className="min-w-0">{option.label}</span>
                  {option.account_code ? <span className="shrink-0 font-mono text-xs text-ink-3">{option.account_code}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="grid gap-x-8 gap-y-7 @xl:grid-cols-2">
          <Recommendation approval={approval} />
          <Impact approval={approval} />
          <Policy approval={approval} />
        </div>
        <EvidenceList approval={approval} context={context} />
      </div>
      <div className="flex flex-col gap-3 border-t border-line px-5 py-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <p className="text-xs leading-5 text-ink-3 @2xl:max-w-lg">{READ_ONLY}</p>
        <div className="flex shrink-0">{remind}</div>
      </div>
      {modal}
    </Panel>
  );
}
