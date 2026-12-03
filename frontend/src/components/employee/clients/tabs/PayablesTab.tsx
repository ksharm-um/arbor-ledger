"use client";

import { useState } from "react";
import { ArrowUpRight, Check, HandCoins, Receipt, Store } from "lucide-react";
import { Card, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Figure, Section } from "@/components/fx";
import { Money, StatusChip, StatusText } from "@/components/domain";
import { dateShort } from "@/lib/format";
import type { Account, Bill, Client360, Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";
import { workflowHref } from "../../command/helpers";
import { FILTER_IN_CONTENT, FILTER_IN_HEADER, GridStat, LIST_ONLY, ListRow, StatGrid, TABLE_ONLY, TextLink } from "../parts";
import { Segmented } from "../Segmented";

type BillFilter = "open" | "paid" | "all";
type InvoiceFilter = "unpaid" | "paid" | "all";

const BILL_OPEN: Bill["status"][] = ["processing", "in_review", "awaiting_authorization", "approved", "blocked"];

/** A state that needs nobody: a quiet check and words, so only the gaps in the vendor file draw the eye. */
function Settled({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.8125rem] leading-5 text-ink-3">
      <Check className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      {children}
    </span>
  );
}

function dueHint(bill: Bill): { text: string; className: string } | null {
  if (bill.status === "paid" || bill.status === "rejected") return null;
  const d = bill.days_until_due;
  // late is a fact, not a block (red is for blocked work): set in ink, as the client's Bills to pay shows it
  if (d < 0) return { text: `${Math.abs(d)}d overdue`, className: "font-medium text-ink" };
  if (d === 0) return { text: "due today", className: "text-warn-fg" };
  if (d <= 7) return { text: `in ${d}d`, className: "text-warn-fg" };
  // far enough off to need nobody yet: quiet, but still readable
  return { text: `in ${d}d`, className: "text-ink-3" };
}

/** "6100 Rent": the account code in mono and its name, or a quiet "Not coded yet". */
function Category({ code, name }: { code: string | null; name: string | null }) {
  if (!code) return <span className="text-ink-3">Not coded yet</span>;
  return (
    <>
      <span className="font-mono text-ink-3">{code}</span> <span className="text-ink-2">{name ?? ""}</span>
    </>
  );
}

export function PayablesTab({ data, accounts }: { data: Client360; accounts: Account[] | undefined }) {
  const o = data.overview;
  const [billFilter, setBillFilter] = useState<BillFilter>("open");
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("unpaid");

  const accountName = (code: string | null) => (code ? accounts?.find((a) => a.code === code)?.name ?? null : null);

  const openBills = data.bills.filter((b) => BILL_OPEN.includes(b.status));
  const paidBills = data.bills.filter((b) => b.status === "paid");
  const bills = (billFilter === "open" ? openBills : billFilter === "paid" ? paidBills : data.bills)
    .slice()
    .sort((a, b) => (billFilter === "paid" ? b.due_date.localeCompare(a.due_date) : a.due_date.localeCompare(b.due_date)));

  const unpaidInvoices = data.invoices.filter((i) => i.status !== "paid");
  const paidInvoices = data.invoices.filter((i) => i.status === "paid");
  const invoices: Invoice[] = (invoiceFilter === "unpaid" ? unpaidInvoices : invoiceFilter === "paid" ? paidInvoices : data.invoices)
    .slice()
    .sort((a, b) => b.days_overdue - a.days_overdue || a.due_date.localeCompare(b.due_date));

  const unverified = data.vendors.filter((v) => !v.bank_verified).length;

  const billFilterControl = (
    <Segmented<BillFilter>
      label="Filter bills"
      value={billFilter}
      onChange={setBillFilter}
      options={[
        { id: "open", label: "Open", count: openBills.length },
        { id: "paid", label: "Paid", count: paidBills.length },
        { id: "all", label: "All", count: data.bills.length },
      ]}
    />
  );
  const invoiceFilterControl = (
    <Segmented<InvoiceFilter>
      label="Filter invoices"
      value={invoiceFilter}
      onChange={setInvoiceFilter}
      options={[
        { id: "unpaid", label: "Unpaid", count: unpaidInvoices.length },
        { id: "paid", label: "Paid", count: paidInvoices.length },
        { id: "all", label: "All", count: data.invoices.length },
      ]}
    />
  );

  return (
    <div className="space-y-8">
      <StatGrid label="Payables and receivables">
        <GridStat
          label="Payables open"
          value={<Figure value={o.ap_open} format="compact" />}
          sub={`${openBills.length} bill${openBills.length === 1 ? "" : "s"} in progress`}
        />
        <GridStat label="Due in 7 days" value={<Figure value={o.ap_due_7d} format="compact" />} sub="Needs client authorization before any payment" />
        <GridStat
          label="Receivables open"
          value={<Figure value={o.ar_open} format="compact" />}
          sub={`${unpaidInvoices.length} unpaid invoice${unpaidInvoices.length === 1 ? "" : "s"}`}
        />
        <GridStat
          label="Overdue receivables"
          // overdue receivables are the client's to chase: the client's colour, the same on every page of both portals
          value={<Figure value={o.ar_overdue} format="compact" className={o.ar_overdue > 0 ? "text-info-fg" : undefined} />}
          sub={o.ar_overdue > 0 ? "Cash Operations Bot drafts the reminders" : "Nothing overdue"}
        />
      </StatGrid>

      <Section
        title="Bills (payables)"
        description="Vendor bills from upload to payment. Payments in this demo are simulated."
        action={<div className={FILTER_IN_HEADER}>{billFilterControl}</div>}
        contentClassName={bills.length === 0 ? "@2xl:pt-1.5" : undefined}
      >
        <div className={FILTER_IN_CONTENT}>{billFilterControl}</div>
        {bills.length === 0 ? (
          <EmptyLine icon={<Receipt />}>
            {data.bills.length === 0
              ? "No bills yet. Bills appear when the client uploads an invoice."
              : "No bills in this view. Switch the filter to see the other bills."}
          </EmptyLine>
        ) : (
          <Card padded={false}>
            {/* narrow columns: vendor and amount, then invoice, due date and status, then the category */}
            <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
              {bills.map((bill) => {
                const hint = dueHint(bill);
                return (
                  <li key={bill.id} className="px-4 py-3">
                    <ListRow
                      title={<span className="font-medium">{bill.vendor_name}</span>}
                      amount={<Money value={bill.amount} />}
                      meta={
                        <>
                          <span className="font-mono">{bill.invoice_number}</span> · due{" "}
                          <span className="tabular-nums">{dateShort(bill.due_date)}</span>
                          {hint ? <span className={cn("ml-1.5", hint.className)}>{hint.text}</span> : null}
                        </>
                      }
                      status={<StatusChip kind="bill" status={bill.status} viewer="employee" />}
                    >
                      <span className="mt-0.5 flex items-center justify-between gap-4 text-xs leading-5">
                        <span className="min-w-0">
                          <Category code={bill.category_code} name={bill.category_name ?? accountName(bill.category_code)} />
                          {bill.description ? <span className="text-ink-3"> · {bill.description}</span> : null}
                        </span>
                        {bill.workflow_id ? (
                          <TextLink href={workflowHref(bill.workflow_id)} icon={<ArrowUpRight />} className="shrink-0">
                            Workflow
                          </TextLink>
                        ) : null}
                      </span>
                    </ListRow>
                  </li>
                );
              })}
            </ul>

            <div className={TABLE_ONLY}>
              <Table>
                <THead>
                  <Tr>
                    <Th>Vendor</Th>
                    <Th>Invoice</Th>
                    <Th>Due</Th>
                    <Th numeric>Amount</Th>
                    <Th>Category</Th>
                    <Th>Status</Th>
                    <Th>
                      <span className="sr-only">Workflow</span>
                    </Th>
                  </Tr>
                </THead>
                <TBody>
                  {bills.map((bill) => {
                    const hint = dueHint(bill);
                    return (
                      <Tr key={bill.id}>
                        <Td className="min-w-[12rem]">
                          <p className="font-medium text-ink">{bill.vendor_name}</p>
                          {bill.description ? <p className="line-clamp-1 max-w-[20rem] text-xs text-ink-3">{bill.description}</p> : null}
                        </Td>
                        <Td className="whitespace-nowrap font-mono text-xs text-ink-3">{bill.invoice_number}</Td>
                        <Td className="whitespace-nowrap tabular-nums">
                          {dateShort(bill.due_date)}
                          {hint ? <span className={cn("ml-1.5 text-xs", hint.className)}>{hint.text}</span> : null}
                        </Td>
                        <Td numeric>
                          <Money value={bill.amount} className="text-ink" />
                        </Td>
                        <Td className="whitespace-nowrap text-xs">
                          <Category code={bill.category_code} name={bill.category_name ?? accountName(bill.category_code)} />
                        </Td>
                        <Td>
                          <StatusChip kind="bill" status={bill.status} viewer="employee" />
                        </Td>
                        <Td className="text-right">
                          {bill.workflow_id ? (
                            <TextLink href={workflowHref(bill.workflow_id)} icon={<ArrowUpRight />}>
                              Workflow
                            </TextLink>
                          ) : null}
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            </div>
          </Card>
        )}
      </Section>

      <Section
        title="Invoices (receivables)"
        description="What customers owe the client, most overdue first."
        action={<div className={FILTER_IN_HEADER}>{invoiceFilterControl}</div>}
        contentClassName={invoices.length === 0 ? "@2xl:pt-1.5" : undefined}
      >
        <div className={FILTER_IN_CONTENT}>{invoiceFilterControl}</div>
        {invoices.length === 0 ? (
          <EmptyLine icon={<HandCoins />}>
            {data.invoices.length === 0
              ? "No invoices yet. Customer invoices sync from the billing system."
              : "No invoices in this view. Switch the filter to see the other invoices."}
          </EmptyLine>
        ) : (
          <Card padded={false}>
            {/* narrow columns: customer and open balance, then number, due date and status */}
            <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
              {invoices.map((inv) => {
                const partPaid = inv.balance !== inv.amount;
                return (
                  <li key={inv.id} className="px-4 py-3">
                    <ListRow
                      title={<span className="font-medium">{inv.customer_name}</span>}
                      amount={<Money value={inv.balance} />}
                      meta={
                        <>
                          <span className="font-mono">{inv.number}</span> · due <span className="tabular-nums">{dateShort(inv.due_date)}</span>
                          {inv.days_overdue > 0 ? (
                            <span className="text-info-fg">
                              {" "}
                              · {inv.days_overdue} {inv.days_overdue === 1 ? "day" : "days"} overdue
                            </span>
                          ) : null}
                        </>
                      }
                      status={<StatusChip kind="invoice" status={inv.status} />}
                    >
                      {partPaid || inv.last_reminder_at ? (
                        <span className="mt-0.5 block text-xs leading-5 text-ink-3">
                          {partPaid ? (
                            <>
                              Invoiced <Money value={inv.amount} className="font-mono text-ink-2" />
                            </>
                          ) : null}
                          {partPaid && inv.last_reminder_at ? " · " : null}
                          {inv.last_reminder_at ? `Reminded ${dateShort(inv.last_reminder_at)}` : null}
                        </span>
                      ) : null}
                    </ListRow>
                  </li>
                );
              })}
            </ul>

            <div className={TABLE_ONLY}>
              <Table>
                <THead>
                  <Tr>
                    <Th>Customer</Th>
                    <Th>Number</Th>
                    <Th>Due</Th>
                    <Th numeric>Days overdue</Th>
                    <Th numeric>Balance</Th>
                    <Th>Status</Th>
                  </Tr>
                </THead>
                <TBody>
                  {invoices.map((inv) => (
                    <Tr key={inv.id}>
                      <Td className="font-medium text-ink">{inv.customer_name}</Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-ink-3">{inv.number}</Td>
                      <Td className="whitespace-nowrap tabular-nums">{dateShort(inv.due_date)}</Td>
                      <Td numeric className={inv.days_overdue > 0 ? "text-info-fg" : "text-ink-3"}>
                        {inv.days_overdue > 0 ? inv.days_overdue : "—"}
                      </Td>
                      <Td numeric>
                        <Money value={inv.balance} className="text-ink" />
                        {inv.balance !== inv.amount ? (
                          <p className="text-[0.6875rem] text-ink-3">
                            of <Money value={inv.amount} />
                          </p>
                        ) : null}
                      </Td>
                      <Td>
                        <StatusChip kind="invoice" status={inv.status} />
                        {inv.last_reminder_at ? (
                          <p className="mt-0.5 whitespace-nowrap text-[0.6875rem] text-ink-3">Reminded {dateShort(inv.last_reminder_at)}</p>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </Card>
        )}
      </Section>

      <Section
        title="Vendors"
        count={data.vendors.length}
        description="The vendor file the bots check every bill against. A bank-detail mismatch blocks payment (class D)."
        action={
          unverified > 0 ? (
            <StatusText tone="amber">
              {unverified} unverified bank {unverified === 1 ? "account" : "accounts"}
            </StatusText>
          ) : null
        }
        contentClassName={data.vendors.length === 0 ? "pt-1.5" : undefined}
      >
        {data.vendors.length === 0 ? (
          <EmptyLine icon={<Store />}>No vendors on file. Vendors are added when their first bill is processed.</EmptyLine>
        ) : (
          <Card padded={false}>
            {/* narrow columns: the vendor and whether its bank account is verified, then the rest of the file in one line */}
            <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
              {data.vendors.map((vendor) => {
                const name = accountName(vendor.default_account);
                return (
                  <li key={vendor.id} className="px-4 py-3">
                    <ListRow
                      title={<span className="font-medium">{vendor.name}</span>}
                      meta={vendor.category_hint || vendor.notes ? <span className="line-clamp-1">{vendor.category_hint ?? vendor.notes}</span> : null}
                      status={vendor.bank_verified ? <Settled>Bank verified</Settled> : <StatusText tone="amber">Bank unverified</StatusText>}
                    >
                      <span className="mt-0.5 block text-xs leading-5 text-ink-3">
                        {vendor.default_account ? (
                          <>
                            Default <span className="font-mono">{vendor.default_account}</span>
                            {name ? <span className="ml-1 text-ink-2">{name}</span> : null}
                          </>
                        ) : (
                          "No default account"
                        )}
                        {vendor.payment_terms ? <> · {vendor.payment_terms}</> : null}
                        {" · "}
                        {vendor.bank_last4 ? (
                          <>
                            bank <span className="font-mono text-ink-2">••{vendor.bank_last4}</span>
                          </>
                        ) : (
                          "bank not on file"
                        )}
                        {" · "}
                        {vendor.w9_on_file ? "W-9 on file" : <span className="font-medium text-ink-2">W-9 missing</span>}
                      </span>
                    </ListRow>
                  </li>
                );
              })}
            </ul>

            <div className={TABLE_ONLY}>
              <Table>
                <THead>
                  <Tr>
                    <Th>Vendor</Th>
                    <Th>Default account</Th>
                    <Th>Terms</Th>
                    <Th>Bank</Th>
                    <Th>Bank verified</Th>
                    <Th>W-9</Th>
                  </Tr>
                </THead>
                <TBody>
                  {data.vendors.map((vendor) => {
                    const name = accountName(vendor.default_account);
                    return (
                      <Tr key={vendor.id}>
                        <Td className="min-w-[12rem]">
                          <p className="font-medium text-ink">{vendor.name}</p>
                          {vendor.category_hint || vendor.notes ? (
                            <p className="line-clamp-1 max-w-[22rem] text-xs text-ink-3">{vendor.category_hint ?? vendor.notes}</p>
                          ) : null}
                        </Td>
                        <Td className="whitespace-nowrap text-xs">
                          {vendor.default_account ? (
                            <>
                              <span className="font-mono text-ink-3">{vendor.default_account}</span>
                              {name ? <span className="ml-1 text-ink-2">{name}</span> : null}
                            </>
                          ) : (
                            <span className="text-ink-3">None</span>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap text-xs">{vendor.payment_terms ?? <span className="text-ink-3">—</span>}</Td>
                        <Td className="whitespace-nowrap font-mono text-xs text-ink-2">
                          {vendor.bank_last4 ? `••${vendor.bank_last4}` : <span className="font-sans text-ink-3">Not on file</span>}
                        </Td>
                        <Td>{vendor.bank_verified ? <Settled>Verified</Settled> : <StatusText tone="amber">Unverified</StatusText>}</Td>
                        <Td>{vendor.w9_on_file ? <Settled>On file</Settled> : <StatusText tone="slate">Missing</StatusText>}</Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            </div>
          </Card>
        )}
      </Section>
    </div>
  );
}
