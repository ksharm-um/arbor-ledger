"use client";

import { useState } from "react";
import { Check, CreditCard, Download, Receipt } from "lucide-react";
import { Button, Callout, Card, ConfirmDialog, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Figure, Section } from "@/components/fx";
import { Money, StatusChip, StatusText, statusInfo } from "@/components/domain";
import { useToast } from "@/components/providers/portal";
import { clientApi } from "@/lib/api";
import { dateLong, dateShort, downloadCsv, money, periodLabel, readableText, toDate } from "@/lib/format";
import type { Client, FirmInvoice } from "@/lib/types";

/** One status per invoice: overdue, due, or paid together with the day it was paid. */
function InvoiceStatus({ invoice, overdue, className }: { invoice: FirmInvoice; overdue: boolean; className?: string }) {
  if (overdue) {
    return (
      <StatusText tone="rose" className={className}>
        Overdue
      </StatusText>
    );
  }
  if (invoice.status === "paid" && invoice.paid_at) {
    const { tone, label } = statusInfo("firm_invoice", "paid");
    return (
      <StatusText tone={tone} className={className} title={`${label} ${dateLong(invoice.paid_at)}`}>
        {label} {dateShort(invoice.paid_at)}
      </StatusText>
    );
  }
  return <StatusChip kind="firm_invoice" status={invoice.status} className={className} />;
}

export function BillingTab({
  client,
  invoices,
  today,
  firmName,
  onChanged,
}: {
  client: Client;
  invoices: FirmInvoice[];
  /** the demo "today" (YYYY-MM-DD) */
  today: string;
  firmName: string;
  onChanged: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [payTarget, setPayTarget] = useState<FirmInvoice | null>(null);

  const sorted = [...invoices].sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : 0));
  const due = sorted.filter((invoice) => invoice.status === "due");
  const paid = sorted.filter((invoice) => invoice.status === "paid");
  const amountDue = due.reduce((sum, invoice) => sum + invoice.amount, 0);
  const nextDue = [...due].sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0] ?? null;
  const lastPaid = [...paid].sort((a, b) => ((a.paid_at ?? "") < (b.paid_at ?? "") ? 1 : -1))[0] ?? null;
  const todayTime = toDate(today)?.getTime() ?? 0;
  const isOverdue = (invoice: FirmInvoice) => invoice.status === "due" && (toDate(invoice.due_date)?.getTime() ?? Infinity) < todayTime;

  const pay = async (invoice: FirmInvoice) => {
    try {
      await clientApi.payFirmInvoice(invoice.id);
    } catch (err) {
      toast({ title: "Payment did not go through", description: err instanceof Error ? err.message : undefined, tone: "error" });
      throw err; // keeps the dialog open with the message
    }
    toast({
      title: `Paid ${money(invoice.amount)}`,
      description: `${periodLabel(invoice.period)} invoice marked paid. Simulated - no real money moved.`,
      tone: "success",
    });
    await onChanged();
  };

  const exportCsv = () => {
    downloadCsv(`${firmName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-invoices`, [
      ["Invoice", "Period", "Description", "Amount", "Due date", "Status", "Paid on"],
      ...sorted.map((invoice) => [
        invoice.id,
        periodLabel(invoice.period),
        invoice.description,
        invoice.amount.toFixed(2),
        invoice.due_date,
        invoice.status,
        invoice.paid_at ? invoice.paid_at.slice(0, 10) : "",
      ]),
    ]);
    toast({ title: "Invoice list downloaded", tone: "success" });
  };

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* The figure that matters here is what is owed now; the fee and the last payment are reference. */}
      <Card padded={false} className="grid min-w-0 overflow-hidden @2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <p className="ui-label">Amount due</p>
          <Figure value={amountDue} dimCents className="ui-figure mt-3 block text-4xl sm:text-[2.75rem]" />
          <p className="mt-3 text-[0.8125rem] leading-5 text-ink-3">
            {nextDue ? (
              <span className={isOverdue(nextDue) ? "font-medium text-danger-fg" : undefined}>
                {due.length} invoice{due.length === 1 ? "" : "s"} · {isOverdue(nextDue) ? "was due" : "due"} {dateLong(nextDue.due_date)}
              </span>
            ) : (
              "Nothing to pay right now"
            )}
          </p>
        </div>
        <dl className="grid grid-rows-2 divide-y divide-line border-t border-line @2xl:border-l @2xl:border-t-0">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
            <dt className="text-[0.8125rem] leading-5 text-ink-3">Monthly fee</dt>
            <dd className="min-w-0 text-right">
              <span className="ui-num block text-sm leading-5 text-ink">{money(client.monthly_fee)}</span>
              <span className="block text-xs leading-5 text-ink-3">Billed once a month</span>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
            <dt className="text-[0.8125rem] leading-5 text-ink-3">Last payment</dt>
            <dd className="min-w-0 text-right">
              <span className="ui-num block text-sm leading-5 text-ink">{lastPaid ? money(lastPaid.amount) : "—"}</span>
              <span className="block text-xs leading-5 text-ink-3">
                {lastPaid ? `${periodLabel(lastPaid.period)} · paid ${dateLong(lastPaid.paid_at)}` : "No payments yet"}
              </span>
            </dd>
          </div>
        </dl>
      </Card>

      <div className="grid items-start gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_16rem]">
        <Section
          title={`Invoices from ${firmName}`}
          description="Simulated payment - no real money moves"
          rule={sorted.length === 0}
          contentClassName={sorted.length === 0 ? "pt-1.5" : "pt-3"}
          action={
            sorted.length > 0 ? (
              <Button variant="ghost" size="sm" icon={<Download />} onClick={exportCsv} className="-mr-2.5">
                Export CSV
              </Button>
            ) : null
          }
        >
          {sorted.length === 0 ? (
            <EmptyLine icon={<Receipt />}>No invoices yet. Invoices from the firm appear here as soon as they are issued.</EmptyLine>
          ) : (
            <Card padded={false} className="min-w-0 overflow-hidden">
              {/* Narrow: one ruled row per invoice, so the amount, status and Pay now never sit off-screen. */}
              <ul className="divide-y divide-line @2xl:hidden">
                {sorted.map((invoice) => (
                  <li key={invoice.id} className="px-4 py-3.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="min-w-0 truncate text-sm font-medium leading-5 text-ink">{periodLabel(invoice.period)}</p>
                      <Money value={invoice.amount} className="ui-num shrink-0 text-ink" />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-4">
                      <p className="min-w-0 truncate text-xs leading-5 text-ink-3">
                        <span className="ui-mono">{invoice.id}</span> · Due {dateLong(invoice.due_date)}
                      </p>
                      <InvoiceStatus invoice={invoice} overdue={isOverdue(invoice)} className="shrink-0" />
                    </div>
                    {invoice.status === "due" ? (
                      <Button size="sm" icon={<CreditCard />} onClick={() => setPayTarget(invoice)} className="mt-3 w-full">
                        Pay now
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Table wrapperClassName="hidden @2xl:block">
                <THead>
                  <Tr>
                    <Th>Invoice</Th>
                    <Th>Description</Th>
                    <Th numeric>Amount</Th>
                    <Th>Due date</Th>
                    <Th>Status</Th>
                    <Th>
                      <span className="sr-only">Action</span>
                    </Th>
                  </Tr>
                </THead>
                <TBody>
                  {sorted.map((invoice) => (
                    <Tr key={invoice.id}>
                      <Td className="whitespace-nowrap">
                        <span className="block font-medium leading-5 text-ink">{periodLabel(invoice.period)}</span>
                        <span className="ui-mono block text-xs leading-4 text-ink-3">{invoice.id}</span>
                      </Td>
                      <Td className="min-w-[13rem] text-ink-2">{readableText(invoice.description)}</Td>
                      <Td numeric className="text-ink">
                        <Money value={invoice.amount} />
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">{dateLong(invoice.due_date)}</Td>
                      <Td className="whitespace-nowrap">
                        <InvoiceStatus invoice={invoice} overdue={isOverdue(invoice)} />
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        {invoice.status === "due" ? (
                          <Button size="sm" icon={<CreditCard />} onClick={() => setPayTarget(invoice)}>
                            Pay now
                          </Button>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </Card>
          )}
        </Section>

        <Section
          title="What is included"
          description={`Covered by your ${money(client.monthly_fee, { cents: false })} monthly fee`}
          rule={false}
          contentClassName="pt-3"
        >
          <Card padded={false} className="min-w-0">
            {client.engagement.length === 0 ? (
              <p className="px-4 py-3.5 text-[0.8125rem] leading-5 text-ink-3">
                Your service list is being set up. Message your controller if you need it sooner.
              </p>
            ) : (
              // a ruled list in the side column and on phones; one wrapped line when it spans the full width
              <ul className="divide-y divide-line @2xl:flex @2xl:flex-wrap @2xl:gap-x-6 @2xl:gap-y-2 @2xl:divide-y-0 @2xl:px-4 @2xl:py-3.5 @4xl:block @4xl:divide-y @4xl:p-0">
                {client.engagement.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm leading-5 text-ink-2 @2xl:p-0 @4xl:px-4 @4xl:py-2.5"
                  >
                    <Check className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-4 py-3 text-xs leading-5 text-ink-3">
              Client since {dateLong(client.onboarded_at)}. Need something that is not on the list? Message{" "}
              {client.controller_name} and we will scope it together.
            </p>
          </Card>
        </Section>
      </div>

      <ConfirmDialog
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Pay ${money(payTarget.amount)} to ${firmName}?` : "Pay invoice"}
        description="Simulated payment - no real money moves"
        confirmLabel={payTarget ? `Pay ${money(payTarget.amount)}` : "Pay now"}
        onConfirm={async () => {
          if (payTarget) await pay(payTarget);
        }}
      >
        {payTarget ? (
          <div className="space-y-3">
            <dl className="divide-y divide-line rounded-[var(--r-ctl)] border border-line text-sm">
              <div className="flex items-start justify-between gap-4 px-3 py-2">
                <dt className="text-ink-3">Invoice</dt>
                <dd className="text-right font-medium text-ink">{periodLabel(payTarget.period)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 px-3 py-2">
                <dt className="shrink-0 text-ink-3">For</dt>
                <dd className="text-right text-ink-2">{readableText(payTarget.description)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 px-3 py-2">
                <dt className="text-ink-3">Due</dt>
                <dd className="text-right tabular-nums text-ink-2">{dateLong(payTarget.due_date)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 px-3 py-2">
                <dt className="text-ink-3">Amount</dt>
                <dd className="ui-num font-semibold text-ink">{money(payTarget.amount)}</dd>
              </div>
            </dl>
            <Callout tone="info">This is a demo. The invoice is marked paid, and no card or bank account is charged.</Callout>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
