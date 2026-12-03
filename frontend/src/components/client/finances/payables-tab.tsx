"use client";

import { useState } from "react";
import { ArrowRight, ChevronRight, CircleCheckBig, Download, FileText, Upload } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, LinkButton, Stat, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { Money, StatusChip } from "@/components/domain";
import { Figure, RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { clientApi } from "@/lib/api";
import { cn, dateLong, dateShort, money, readableText } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Bill } from "@/lib/types";
import { DocumentModal } from "./document-modal";
import { exportPayables } from "./export";
import { AgingSplit, Block, CardTitle, CELL, LIST_ROW, MarkerLine, RULED, RowHead, TabLoading } from "./parts";

/**
 * The bills table needs about 48rem. Below that (a phone, a tablet, or the page beside the docked Ask Grok panel)
 * every bill is a stacked row instead, so the amount, the due date and the Authorize button never scroll out of sight.
 */
const TABLE_FROM = "hidden @min-[50rem]:block";
const LIST_UNTIL = "@min-[50rem]:hidden";

/**
 * When a bill falls due, in words. Plain ink: a due date is a fact, not a whose-move signal (the status column says
 * whose move the bill is); a bill due within the week is set a little heavier.
 */
function dueText(days: number): { text: string; className: string } {
  if (days < 0) return { text: `${-days} ${days === -1 ? "day" : "days"} overdue`, className: "font-medium text-ink" };
  if (days === 0) return { text: "Due today", className: "font-medium text-ink" };
  if (days <= 7) return { text: `In ${days} ${days === 1 ? "day" : "days"}`, className: "font-medium text-ink" };
  return { text: `In ${days} days`, className: "text-ink-3" };
}

/**
 * The To-do item that authorizes this bill's payment: To-do opens the item its hash names, and it knows a bill by its
 * id (and by its workflow), so two payments waiting never land on the wrong one.
 */
function authorizeHref(bill: Bill): string {
  return `/client/todo#${encodeURIComponent(bill.id)}`;
}

/** "View invoice" and "Authorize" for one bill, whichever apply. */
function BillActions({ bill, onView }: { bill: Bill; onView: (bill: Bill) => void }) {
  return (
    <>
      {bill.document_id ? (
        <Button
          size="sm"
          variant="ghost"
          icon={<FileText />}
          onClick={() => onView(bill)}
          aria-label={`View invoice ${bill.invoice_number} from ${bill.vendor_name}`}
        >
          View invoice
        </Button>
      ) : null}
      {bill.status === "awaiting_authorization" ? (
        <LinkButton
          href={authorizeHref(bill)}
          size="sm"
          iconRight={<ArrowRight />}
          aria-label={`Authorize payment of ${money(bill.amount)} to ${bill.vendor_name}`}
        >
          Authorize
        </LinkButton>
      ) : null}
    </>
  );
}

function Category({ bill }: { bill: Bill }) {
  return bill.category_name ? (
    <span className="text-ink-2">
      {bill.category_code ? <span className="mr-1.5 font-mono text-xs text-ink-3">{bill.category_code}</span> : null}
      {bill.category_name}
    </span>
  ) : (
    <span className="text-ink-3">Not categorized yet</span>
  );
}

function BillTable({ bills, onView }: { bills: Bill[]; onView: (bill: Bill) => void }) {
  return (
    <Table wrapperClassName={TABLE_FROM}>
      <THead>
        <Tr>
          <Th>Vendor</Th>
          <Th>Invoice</Th>
          <Th>Due</Th>
          <Th numeric>Amount</Th>
          <Th>Category</Th>
          <Th>Status</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {bills.map((bill) => {
          const due = dueText(bill.days_until_due);
          return (
            <Tr key={bill.id}>
              <Td className="min-w-[12rem]">
                <p className="font-medium text-ink">{bill.vendor_name}</p>
                {bill.description ? (
                  <p className="mt-0.5 max-w-[16rem] truncate text-xs text-ink-3" title={readableText(bill.description)}>
                    {readableText(bill.description)}
                  </p>
                ) : null}
              </Td>
              <Td className="whitespace-nowrap font-mono text-xs text-ink-2">{bill.invoice_number}</Td>
              <Td className="whitespace-nowrap">
                <p className="tabular-nums text-ink-2">{dateShort(bill.due_date)}</p>
                <p className={cn("mt-0.5 text-xs", due.className)}>{due.text}</p>
              </Td>
              <Td numeric className="text-ink">
                <Money value={bill.amount} />
              </Td>
              <Td className="whitespace-nowrap">
                <Category bill={bill} />
              </Td>
              <Td>
                <StatusChip kind="bill" status={bill.status} viewer="client" />
              </Td>
              <Td className="whitespace-nowrap">
                <div className="flex items-center justify-end gap-2">
                  <BillActions bill={bill} onView={onView} />
                </div>
              </Td>
            </Tr>
          );
        })}
      </TBody>
    </Table>
  );
}

/** The same bills as stacked rows: vendor and amount, then status and due date, the details, the actions. */
function BillRows({ bills, onView }: { bills: Bill[]; onView: (bill: Bill) => void }) {
  return (
    <ul className={cn(LIST_UNTIL, "divide-y divide-line")} aria-label="Open bills">
      {bills.map((bill) => {
        const due = dueText(bill.days_until_due);
        const hasActions = Boolean(bill.document_id) || bill.status === "awaiting_authorization";
        return (
          <li key={bill.id} className={LIST_ROW}>
            <RowHead name={bill.vendor_name} amount={<Money value={bill.amount} />} />
            {bill.description ? <p className="mt-0.5 text-xs leading-5 text-ink-3">{readableText(bill.description)}</p> : null}
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[0.8125rem] leading-5 text-ink-2">
              <StatusChip kind="bill" status={bill.status} viewer="client" />
              <span aria-hidden="true" className="text-ink-4">
                ·
              </span>
              <span className="tabular-nums">Due {dateShort(bill.due_date)}</span>
              <span aria-hidden="true" className="text-ink-4">
                ·
              </span>
              <span className={due.className}>{due.text}</span>
            </p>
            <p className="mt-0.5 text-xs leading-5 text-ink-3">
              Invoice <span className="font-mono text-ink-2">{bill.invoice_number}</span> · <Category bill={bill} />
            </p>
            {hasActions ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <BillActions bill={bill} onView={onView} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Finances > Bills to pay: payables totals, aging, every open bill, authorize links and the original invoice. */
export function PayablesTab({ clientName }: { clientName: string | null | undefined }) {
  const { meta } = usePortal();
  const { data: ap, error, loading, refresh } = useApi(() => clientApi.ap(), { topics: ["finance", "workflows", "approvals"] });
  const [viewing, setViewing] = useState<Bill | null>(null);

  if (loading && !ap) return <TabLoading rows={8} />;
  if (error && !ap) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!ap) return null;

  const bills = [...ap.bills].sort((a, b) => a.days_until_due - b.days_until_due || a.due_date.localeCompare(b.due_date));
  // The aging bar runs from calm to urgent, left to right. Payables arrive most urgent first ("Overdue" ...), so flip
  // them: furthest-out bills first, overdue last.
  const aging = /overdue/i.test(ap.aging[0]?.label ?? "") ? [...ap.aging].reverse() : ap.aging;
  const awaiting = bills.filter((bill) => bill.status === "awaiting_authorization");
  const awaitingTotal = Math.round(awaiting.reduce((sum, bill) => sum + bill.amount, 0) * 100) / 100;

  return (
    <>
      <RevealGroup className="space-y-8 sm:space-y-10">
        <div className={cn(RULED, "grid-cols-1 @xl:grid-cols-3")}>
          <Stat
            bare
            className={CELL}
            label="Total to pay"
            value={<Figure value={ap.total} dimCents />}
            sub={`${bills.length} open ${bills.length === 1 ? "bill" : "bills"}`}
          />
          <Stat
            bare
            className={CELL}
            label="Due in the next 7 days"
            value={<Figure value={ap.due_7d} dimCents />}
            sub={ap.due_7d > 0 ? "Make sure this much is in the bank" : "Nothing is due this week"}
          />
          <Stat
            bare
            className={cn(CELL, awaiting.length > 0 && "-outline-offset-2 transition-colors hover:bg-surface-hover")}
            label="Waiting for your OK"
            value={<Figure value={awaitingTotal} dimCents />}
            href={awaiting.length === 1 ? authorizeHref(awaiting[0]) : awaiting.length > 1 ? "/client/todo" : undefined}
            icon={awaiting.length > 0 ? <ChevronRight /> : undefined}
            sub={
              awaiting.length > 0 ? (
                <MarkerLine tone="blue" className="text-xs text-info-fg">
                  {awaiting.length} {awaiting.length === 1 ? "payment needs" : "payments need"} your authorization
                </MarkerLine>
              ) : (
                "No payment is waiting on you"
              )
            }
          />
        </div>

        <Block
          title="When your bills fall due"
          description="Nothing is paid without your authorization. Payments in this demo are simulated; no real money moves."
          action={
            bills.length > 0 ? (
              <AskGrokButton
                size="sm"
                prefill="Which bills should I pay first, and can I afford them with the cash I have?"
              >
                What should I pay first?
              </AskGrokButton>
            ) : null
          }
        >
          <AgingSplit buckets={aging} noun="bill" />
        </Block>

        <Card padded={false}>
          <CardTitle
            inset
            title="Open bills"
            subtitle={`As of ${dateLong(meta.today)}. The soonest due dates are listed first.`}
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={<Download />}
                disabled={bills.length === 0}
                onClick={() => exportPayables({ ...ap, bills }, clientName, meta.today)}
              >
                Export CSV
              </Button>
            }
          />
          {bills.length === 0 ? (
            <EmptyState
              icon={<CircleCheckBig />}
              title="No bills waiting to be paid"
              description="Upload a vendor invoice and it will appear here once our team has read and booked it."
              action={
                <LinkButton href="/client/documents" size="sm" variant="secondary" icon={<Upload />}>
                  Upload a bill
                </LinkButton>
              }
            />
          ) : (
            <div className="@container">
              <BillTable bills={bills} onView={setViewing} />
              <BillRows bills={bills} onView={setViewing} />
            </div>
          )}
        </Card>
      </RevealGroup>

      <DocumentModal
        documentId={viewing?.document_id ?? null}
        onClose={() => setViewing(null)}
        title={viewing ? `Invoice ${viewing.invoice_number} · ${viewing.vendor_name}` : "Invoice"}
        description={viewing ? `${money(viewing.amount)} due ${dateLong(viewing.due_date)}` : undefined}
      />
    </>
  );
}
