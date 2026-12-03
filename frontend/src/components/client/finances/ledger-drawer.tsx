"use client";

import { useState } from "react";
import { Download, FileText, ReceiptText, ShieldCheck } from "lucide-react";
import { Button, Drawer, EmptyState, ErrorState, LoadingBlock, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { ActorChip, Money, StatusChip } from "@/components/domain";
import { AskGrokButton } from "@/components/shell";
import { clientApi } from "@/lib/api";
import { cn, dateShort, readableText, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { LedgerRow } from "@/lib/types";
import { DocumentModal } from "./document-modal";
import { exportLedger } from "./export";
import { LIST_ROW, RowHead } from "./parts";

export interface LedgerTarget {
  code: string;
  name: string;
}

const SOURCE_LABEL: Record<string, string> = {
  document: "Vendor bill",
  bank_txn: "From the bank feed",
  adjustment: "Month-end adjustment",
  payment: "Payment",
  payroll: "Payroll",
  invoice: "Customer invoice",
  seed: "Opening / historical",
};

/**
 * The six columns need the drawer at its full desktop width. Narrower (a phone, a tablet, a small window) every entry
 * is a stacked row instead, so the amount, who booked and approved it and its source document stay in view.
 */
const TABLE_FROM = "hidden @min-[55rem]:block";
const LIST_UNTIL = "@min-[55rem]:hidden";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The entry's memo with its dates read the interface's way: "payroll (2026-11-08 to 2026-11-21)" -> "(Nov 8 to Nov 21)". */
function memoOf(row: LedgerRow): string {
  return readableText(row.memo);
}

/** "Policy POL-A1 (RULE-001 v1)" -> "RULE-001 v1": the rule that let the entry through, else the policy. */
function ruleId(value: string): string | null {
  const inner = /\(([^)]+)\)/.exec(value)?.[1]?.trim();
  if (inner) return inner;
  return /\b((?:RULE|POL)-[\w-]+(?:\s+v\d+)?)/i.exec(value)?.[1] ?? null;
}

/**
 * A person's name, or, for an entry let through without a manual review, the owner's standing rule in plain words
 * with its id as a quiet detail (the full policy reference stays in the tooltip and the CSV export).
 */
function ApprovedBy({ value }: { value: string | null }) {
  if (!value) return <span className="text-ink-3">—</span>;
  if (/^(policy|rule)\b/i.test(value)) {
    const id = ruleId(value);
    return (
      <span
        className="inline-flex items-start gap-1.5 text-[0.8125rem] leading-5 text-ink-2"
        title={`Approved automatically under a rule your controller signed off (${value})`}
      >
        <ShieldCheck className="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block whitespace-nowrap">Your approved rule</span>
          {id ? <span className="block whitespace-nowrap font-mono text-xs leading-4 text-ink-3">{id}</span> : null}
        </span>
      </span>
    );
  }
  return <ActorChip actor={value} />;
}

function ViewSource({ row, onViewSource, className }: { row: LedgerRow; onViewSource: (documentId: string) => void; className?: string }) {
  if (!row.document_id) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={<FileText />}
      className={className}
      onClick={() => onViewSource(row.document_id as string)}
      aria-label={`View source document for ${memoOf(row) || row.entry_id}`}
    >
      View source
    </Button>
  );
}

/** Where the entry came from, its id, and its status when it is not simply posted. */
function EntryMeta({ row, date = false }: { row: LedgerRow; date?: boolean }) {
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
      {date ? (
        <>
          <span className="tabular-nums">{dateShort(row.date)}</span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
        </>
      ) : null}
      <span>{SOURCE_LABEL[row.source_type] ?? titleCase(row.source_type)}</span>
      <span aria-hidden="true" className="text-ink-4">
        ·
      </span>
      <span className="font-mono">{row.entry_id}</span>
      {row.status !== "posted" ? <StatusChip kind="entry" status={row.status} /> : null}
    </p>
  );
}

function LedgerTable({ rows, onViewSource }: { rows: LedgerRow[]; onViewSource: (documentId: string) => void }) {
  return (
    <Table wrapperClassName={TABLE_FROM}>
      <THead>
        <Tr>
          <Th>Date</Th>
          <Th>What it was</Th>
          <Th numeric>Amount</Th>
          <Th>Booked by</Th>
          <Th>Approved by</Th>
          <Th>
            <span className="sr-only">Source document</span>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {rows.map((row, i) => (
          <Tr key={`${row.entry_id}-${i}`}>
            <Td className="whitespace-nowrap tabular-nums">{dateShort(row.date)}</Td>
            <Td className="min-w-[12rem]">
              <p className="text-ink">{memoOf(row) || "No description"}</p>
              <EntryMeta row={row} />
            </Td>
            <Td numeric className="text-ink">
              <Money value={row.amount} />
            </Td>
            <Td className="whitespace-nowrap">
              <ActorChip actor={row.created_by} />
            </Td>
            <Td className="whitespace-nowrap">
              <ApprovedBy value={row.approved_by} />
            </Td>
            <Td className="whitespace-nowrap text-right">
              <ViewSource row={row} onViewSource={onViewSource} />
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}

/** The same entries as stacked rows: what it was and the amount, then date and source, who booked and approved it. */
function LedgerList({ rows, onViewSource }: { rows: LedgerRow[]; onViewSource: (documentId: string) => void }) {
  return (
    <ul className={cn(LIST_UNTIL, "divide-y divide-line")} aria-label="Transactions">
      {rows.map((row, i) => (
        <li key={`${row.entry_id}-${i}`} className={LIST_ROW}>
          <RowHead name={<span className="font-normal">{memoOf(row) || "No description"}</span>} amount={<Money value={row.amount} />} />
          <EntryMeta row={row} date />
          <dl className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 text-[0.8125rem] leading-5">
            <dt className="text-xs leading-5 text-ink-3">Booked by</dt>
            <dd className="min-w-0">
              <ActorChip actor={row.created_by} />
            </dd>
            <dt className="text-xs leading-5 text-ink-3">Approved by</dt>
            <dd className="min-w-0">
              <ApprovedBy value={row.approved_by} />
            </dd>
          </dl>
          {row.document_id ? (
            <div className="mt-2">
              <ViewSource row={row} onViewSource={onViewSource} className="-ml-2.5" />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * "Transactions - {account}": every entry booked to one account in a period, who booked it, who approved it,
 * and the source document behind it. Opened from a line of the P&L or the balance sheet.
 */
export function LedgerDrawer({
  target,
  period,
  periodLabel,
  clientName,
  onClose,
}: {
  target: LedgerTarget | null;
  period: string | undefined;
  periodLabel: string;
  clientName: string | null | undefined;
  onClose: () => void;
}) {
  const [sourceId, setSourceId] = useState<string | null>(null);
  const code = target?.code ?? "";
  const { data, error, loading, refresh } = useApi(() => clientApi.accountLedger(code, period), {
    deps: [code, period],
    enabled: !!target,
    topics: ["finance"],
    keepPrevious: false,
  });

  const rows = data ?? [];
  const net = round2(rows.reduce((sum, row) => sum + row.amount, 0));
  const close = () => {
    setSourceId(null);
    onClose();
  };

  return (
    <>
      <Drawer
        open={!!target}
        onClose={close}
        width="xl"
        padded={false}
        title={target ? `Transactions - ${target.name}` : "Transactions"}
        subtitle={
          target ? (
            <>
              Account <span className="font-mono text-ink-2">{target.code}</span> · {periodLabel}
              {data ? (
                <>
                  {" "}
                  · {rows.length} {rows.length === 1 ? "transaction" : "transactions"}
                </>
              ) : null}
            </>
          ) : null
        }
        footer={
          target ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <p className="text-[0.8125rem] text-ink-2">
                Net change in {periodLabel}:{" "}
                <span className="font-mono font-medium tracking-[-0.02em] text-ink">{data ? <Money value={net} /> : "…"}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <AskGrokButton
                  size="sm"
                  before={close}
                  prefill={`Explain the activity in ${target.name} (account ${target.code}) for ${periodLabel}.`}
                >
                  Ask Grok Bot about this
                </AskGrokButton>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Download />}
                  disabled={rows.length === 0}
                  onClick={() => exportLedger(rows, target, period, clientName)}
                >
                  Export CSV
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        <p className="border-b border-line bg-well px-4 py-2.5 text-xs leading-5 text-ink-3 sm:px-5">
          Every entry our team booked to this account in {periodLabel}. A positive amount adds to the account, a negative
          amount reduces it.
        </p>
        {loading && !data ? (
          <div className="px-4 py-4 sm:px-5">
            <LoadingBlock rows={6} />
          </div>
        ) : error && !data ? (
          <div className="px-4 py-4 sm:px-5">
            <ErrorState error={error} onRetry={() => void refresh()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ReceiptText />}
            title="No transactions in this period"
            description={`Nothing was booked to this account in ${periodLabel}. Pick another month to see earlier activity.`}
          />
        ) : (
          <div className="@container">
            <LedgerTable rows={rows} onViewSource={setSourceId} />
            <LedgerList rows={rows} onViewSource={setSourceId} />
          </div>
        )}
      </Drawer>

      <DocumentModal documentId={target ? sourceId : null} onClose={() => setSourceId(null)} />
    </>
  );
}
