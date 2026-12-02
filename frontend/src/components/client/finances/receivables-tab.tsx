"use client";

import { CircleCheckBig, Download } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, Stat, Table, TBody, Td, Th, THead, Tr, type Tone } from "@/components/ui";
import { Money, StatusText, statusInfo } from "@/components/domain";
import { Figure, RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { clientApi } from "@/lib/api";
import { cn, dateLong, dateShort, money } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Invoice } from "@/lib/types";
import { exportReceivables } from "./export";
import { AgingSplit, Block, CardTitle, CELL, LIST_ROW, RULED, RowHead, TabLoading } from "./parts";

/**
 * The invoice table needs about 55rem. Below that (a phone, a tablet, or the page beside the docked Ask Grok panel)
 * every invoice is a stacked row instead, so the balance, the status and the reminder never scroll out of sight.
 */
const TABLE_FROM = "hidden @min-[56rem]:block";
const LIST_UNTIL = "@min-[56rem]:hidden";

function isOverdue(invoice: Invoice): boolean {
  return invoice.status === "overdue" || (invoice.status !== "paid" && invoice.days_overdue > 0);
}

function reminderPrompt(invoice: Invoice): string {
  return `Draft a friendly payment reminder to ${invoice.customer_name} for invoice ${invoice.number} (${money(invoice.balance)}), ${invoice.days_overdue} days overdue.`;
}

function days(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** The invoice's status. An overdue invoice is yours to chase, so it is marked in info (the client's move), as on Home. */
function InvoiceStatus({ invoice }: { invoice: Invoice }) {
  const def = statusInfo("invoice", invoice.status);
  const tone: Tone = invoice.status === "overdue" ? "blue" : def.tone;
  return <StatusText tone={tone}>{def.label}</StatusText>;
}

function ReminderButton({ invoice }: { invoice: Invoice }) {
  return (
    <AskGrokButton size="sm" prefill={reminderPrompt(invoice)}>
      Draft a reminder with Grok
    </AskGrokButton>
  );
}

function InvoiceTable({ invoices }: { invoices: Invoice[] }) {
  return (
    <Table wrapperClassName={TABLE_FROM}>
      <THead>
        <Tr>
          <Th>Customer</Th>
          <Th>Invoice</Th>
          <Th>Issued</Th>
          <Th>Due</Th>
          <Th numeric>Days overdue</Th>
          <Th numeric>Balance</Th>
          <Th>Status</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {invoices.map((invoice) => {
          const overdue = isOverdue(invoice);
          return (
            <Tr key={invoice.id}>
              <Td className="min-w-[11rem]">
                <p className="font-medium text-ink">{invoice.customer_name}</p>
                {invoice.last_reminder_at ? (
                  <p className="mt-0.5 text-xs text-ink-3">Last reminder {dateShort(invoice.last_reminder_at)}</p>
                ) : null}
              </Td>
              <Td className="whitespace-nowrap font-mono text-xs text-ink-2">{invoice.number}</Td>
              <Td className="whitespace-nowrap tabular-nums">{dateShort(invoice.issue_date)}</Td>
              <Td className="whitespace-nowrap tabular-nums">{dateShort(invoice.due_date)}</Td>
              <Td numeric>
                {overdue && invoice.days_overdue > 0 ? (
                  <span className="font-medium text-info-fg">{days(invoice.days_overdue)}</span>
                ) : (
                  <span className="text-ink-3">—</span>
                )}
              </Td>
              <Td numeric className="text-ink">
                <Money value={invoice.balance} />
                {Math.abs(invoice.amount - invoice.balance) >= 0.005 ? (
                  <span className="block text-xs text-ink-3">of {money(invoice.amount)}</span>
                ) : null}
              </Td>
              <Td>
                <InvoiceStatus invoice={invoice} />
              </Td>
              <Td className="whitespace-nowrap text-right">{overdue ? <ReminderButton invoice={invoice} /> : null}</Td>
            </Tr>
          );
        })}
      </TBody>
    </Table>
  );
}

/** The same invoices as stacked rows: customer and balance, then status and due date, the details, the reminder. */
function InvoiceRows({ invoices }: { invoices: Invoice[] }) {
  return (
    <ul className={cn(LIST_UNTIL, "divide-y divide-line")} aria-label="Unpaid invoices">
      {invoices.map((invoice) => {
        const overdue = isOverdue(invoice);
        const partial = Math.abs(invoice.amount - invoice.balance) >= 0.005;
        return (
          <li key={invoice.id} className={LIST_ROW}>
            <RowHead name={invoice.customer_name} amount={<Money value={invoice.balance} />} />
            <div className="mt-1 flex items-start justify-between gap-4">
              <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[0.8125rem] leading-5 text-ink-2">
                <InvoiceStatus invoice={invoice} />
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span className="tabular-nums">Due {dateShort(invoice.due_date)}</span>
                {overdue && invoice.days_overdue > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-ink-4">
                      ·
                    </span>
                    <span className="font-medium text-info-fg">{days(invoice.days_overdue)} overdue</span>
                  </>
                ) : null}
              </p>
              {partial ? <span className="shrink-0 text-xs leading-5 text-ink-3">of {money(invoice.amount)}</span> : null}
            </div>
            <p className="mt-0.5 text-xs leading-5 text-ink-3">
              Invoice <span className="font-mono text-ink-2">{invoice.number}</span> · issued {dateShort(invoice.issue_date)}
              {invoice.last_reminder_at ? ` · last reminder ${dateShort(invoice.last_reminder_at)}` : ""}
            </p>
            {overdue ? (
              <div className="mt-3">
                <ReminderButton invoice={invoice} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Finances > Owed to you: receivables totals, aging, every unpaid invoice, and a one-click reminder draft. */
export function ReceivablesTab({ clientName }: { clientName: string | null | undefined }) {
  const { meta } = usePortal();
  const { data: ar, error, loading, refresh } = useApi(() => clientApi.ar(), { topics: ["finance"] });

  if (loading && !ar) return <TabLoading rows={8} />;
  if (error && !ar) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!ar) return null;

  const invoices = [...ar.invoices].sort(
    (a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || b.days_overdue - a.days_overdue || a.due_date.localeCompare(b.due_date),
  );
  const overdueCount = invoices.filter(isOverdue).length;
  const customers = new Set(invoices.map((i) => i.customer_id || i.customer_name)).size;

  return (
    <RevealGroup className="space-y-8 sm:space-y-10">
      <div className={cn(RULED, "grid-cols-1 @xl:grid-cols-3")}>
        <Stat
          bare
          className={CELL}
          label="Total owed to you"
          value={<Figure value={ar.total} dimCents />}
          sub={`${invoices.length} unpaid ${invoices.length === 1 ? "invoice" : "invoices"} from ${customers} ${customers === 1 ? "customer" : "customers"}`}
        />
        <Stat
          bare
          className={CELL}
          label="Overdue"
          value={<Figure value={ar.overdue} dimCents />}
          sub={
            <span className={ar.overdue > 0 ? "font-medium text-info-fg" : undefined}>
              {overdueCount > 0
                ? `${overdueCount} ${overdueCount === 1 ? "invoice is" : "invoices are"} past the due date`
                : "Every invoice is still within its payment terms"}
            </span>
          }
        />
        <Stat
          bare
          className={CELL}
          label="Not due yet"
          value={<Figure value={Math.max(0, Math.round((ar.total - ar.overdue) * 100) / 100)} dimCents />}
          sub="Still within payment terms"
        />
      </div>

      <Block
        title="How long invoices have been waiting"
        description="The older an unpaid invoice gets, the harder it is to collect."
        action={
          overdueCount > 0 ? (
            <AskGrokButton
              size="sm"
              prefill="Which customers owe me money, and who should I follow up with first?"
            >
              Who should I chase first?
            </AskGrokButton>
          ) : null
        }
      >
        <AgingSplit buckets={ar.aging} noun="invoice" />
      </Block>

      <Card padded={false}>
        <CardTitle
          inset
          title="Unpaid invoices"
          subtitle={`As of ${dateLong(meta.today)}. Overdue invoices are listed first.`}
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={<Download />}
              disabled={invoices.length === 0}
              onClick={() => exportReceivables({ ...ar, invoices }, clientName, meta.today)}
            >
              Export CSV
            </Button>
          }
        />
        {invoices.length === 0 ? (
          <EmptyState
            icon={<CircleCheckBig />}
            title="Nobody owes you money"
            description="Every invoice you have sent has been paid. New unpaid invoices will show up here."
          />
        ) : (
          <div className="@container">
            <InvoiceTable invoices={invoices} />
            <InvoiceRows invoices={invoices} />
          </div>
        )}
      </Card>
    </RevealGroup>
  );
}
