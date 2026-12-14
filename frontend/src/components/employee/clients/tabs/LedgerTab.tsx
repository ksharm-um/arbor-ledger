"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { ArrowUpRight, BookOpen, ChevronDown, ChevronRight, Download, FilterX } from "lucide-react";
import { Button, Card, ErrorState, LoadingBlock, Select, Spinner, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { JournalEntryTable, Money, StatusChip } from "@/components/domain";
import { employeeApi } from "@/lib/api";
import { actorLabel } from "@/lib/bots";
import { dateShort, downloadCsv, money, periodLabel, readableText, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Account, JournalEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { workflowHref } from "../../command/helpers";
import { FilterField, LIST_ONLY, ListRow, ShowMore, SummaryBar, SummaryFigure, TABLE_ONLY, TextLink } from "../parts";
import { Segmented } from "../Segmented";

type StatusFilter = "all" | "posted" | "proposed" | "rejected";

const PAGE = 75;

function statusMatches(entry: JournalEntry, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "rejected") return entry.status === "rejected" || entry.status === "superseded";
  return entry.status === filter;
}

function exportEntries(entries: JournalEntry[], filename: string) {
  const rows: (string | number | null)[][] = [
    ["Entry", "Date", "Period", "Status", "Memo", "Source", "Created by", "Approved by", "Account", "Account name", "Debit", "Credit", "Line memo"],
  ];
  for (const entry of entries) {
    for (const line of entry.lines) {
      rows.push([
        entry.id,
        entry.date,
        entry.period,
        entry.status,
        entry.memo,
        entry.source_type,
        actorLabel(entry.created_by),
        entry.approved_by,
        line.account_code,
        line.account_name,
        line.debit,
        line.credit,
        line.memo,
      ]);
    }
  }
  downloadCsv(filename, rows);
}

function EntriesTable({ entries, highlightAccount }: { entries: JournalEntry[]; highlightAccount: string | null }) {
  const listId = useId();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [limit, setLimit] = useState(PAGE);
  const shown = entries.slice(0, limit);
  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <>
      {/* narrow columns: one row per entry, the total beside the memo; the row opens the debits and credits */}
      <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
        {shown.map((entry) => {
          const open = !!expanded[entry.id];
          const detailId = `${listId}-${entry.id}`;
          return (
            <li key={entry.id} className={open ? "bg-accent-soft" : undefined}>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? detailId : undefined}
                  onClick={() => toggle(entry.id)}
                  className="flex w-full items-start gap-2 px-4 py-3 text-left transition-colors -outline-offset-2 hover:bg-hover"
                >
                  <span aria-hidden="true" className="mt-0.5 flex shrink-0 text-ink-3 [&>svg]:size-4">
                    {open ? <ChevronDown /> : <ChevronRight />}
                  </span>
                  <ListRow
                    className="flex-1"
                    title={<span className="line-clamp-2">{readableText(entry.memo)}</span>}
                    amount={<Money value={entry.total} />}
                    meta={
                      <>
                        <span className="tabular-nums">{dateShort(entry.date)}</span> · <span className="font-mono">{entry.id}</span> ·{" "}
                        {titleCase(entry.source_type)}
                      </>
                    }
                    status={<StatusChip kind="entry" status={entry.status} />}
                  >
                    <span className={cn("mt-0.5 block text-xs leading-5 text-ink-3", entry.workflow_id && "pr-24")}>
                      Created by <span className="text-ink-2">{actorLabel(entry.created_by)}</span>
                      {entry.approved_by ? (
                        <>
                          {" "}
                          · approved by <span className="text-ink-2">{actorLabel(entry.approved_by)}</span>
                        </>
                      ) : null}
                    </span>
                  </ListRow>
                </button>
                {/* a link cannot sit inside the row's button: it is laid over the end of the row's last line */}
                {entry.workflow_id ? (
                  <TextLink href={workflowHref(entry.workflow_id)} icon={<ArrowUpRight />} className="absolute bottom-3 right-4 max-sm:bottom-2">
                    Workflow
                  </TextLink>
                ) : null}
              </div>
              {open ? (
                <div id={detailId} className="border-t border-line bg-well px-4 py-4">
                  <JournalEntryTable entry={entry} highlightAccount={highlightAccount} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className={TABLE_ONLY}>
        <Table>
          <THead>
            <Tr>
              <Th className="w-9 pr-0">
                <span className="sr-only">Expand</span>
              </Th>
              <Th>Date</Th>
              <Th>Entry</Th>
              <Th>Memo</Th>
              <Th>Source</Th>
              <Th>Created by</Th>
              <Th>Approved by</Th>
              <Th numeric>Total</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Workflow</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {shown.map((entry) => {
              const open = !!expanded[entry.id];
              return (
                <Fragment key={entry.id}>
                  <Tr onClick={() => toggle(entry.id)} aria-expanded={open} selected={open}>
                    <Td className="w-9 pr-0 text-ink-3">
                      {open ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{dateShort(entry.date)}</Td>
                    <Td className="whitespace-nowrap font-mono text-xs text-ink-3">{entry.id}</Td>
                    <Td className="min-w-[16rem]">
                      <span className="line-clamp-2 text-ink">{readableText(entry.memo)}</span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">{titleCase(entry.source_type)}</Td>
                    <Td className="whitespace-nowrap text-xs">{actorLabel(entry.created_by)}</Td>
                    <Td className="whitespace-nowrap text-xs">
                      {entry.approved_by ? actorLabel(entry.approved_by) : <span className="text-ink-3">—</span>}
                    </Td>
                    <Td numeric>
                      <Money value={entry.total} className="text-ink" />
                    </Td>
                    <Td>
                      <StatusChip kind="entry" status={entry.status} />
                    </Td>
                    <Td className="text-right">
                      {entry.workflow_id ? (
                        <TextLink href={workflowHref(entry.workflow_id)} icon={<ArrowUpRight />}>
                          Workflow
                        </TextLink>
                      ) : null}
                    </Td>
                  </Tr>
                  {open ? (
                    <tr>
                      <td colSpan={10} className="border-b border-line bg-well px-4 py-4 sm:px-5">
                        <JournalEntryTable entry={entry} highlightAccount={highlightAccount} className="max-w-5xl" />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </TBody>
        </Table>
      </div>
      <ShowMore shown={shown.length} total={entries.length} noun="entries" page={PAGE} onMore={() => setLimit((n) => n + PAGE)} />
    </>
  );
}

export function LedgerTab({
  clientId,
  periods,
  accounts,
  accountsLoading,
  period,
  account,
  onFilter,
}: {
  clientId: string;
  /** newest first */
  periods: { period: string; label: string }[];
  accounts: Account[] | undefined;
  accountsLoading: boolean;
  /** "" = all periods */
  period: string;
  /** "" = all accounts */
  account: string;
  onFilter: (next: { period: string; account: string }) => void;
}) {
  const ids = useId();
  const [status, setStatus] = useState<StatusFilter>("all");
  const { data, error, loading, refreshing, refresh } = useApi(
    () => employeeApi.ledger(clientId, { period: period || undefined, account: account || undefined }),
    { deps: [clientId, period, account], topics: ["finance", "workflows", "approvals"], keepPrevious: false },
  );

  const entries = useMemo(() => data ?? [], [data]);
  const visible = useMemo(() => entries.filter((entry) => statusMatches(entry, status)), [entries, status]);
  const count = (filter: StatusFilter) => entries.filter((entry) => statusMatches(entry, filter)).length;
  const postedTotal = useMemo(
    () => visible.filter((entry) => entry.status === "posted").reduce((sum, entry) => sum + entry.total, 0),
    [visible],
  );
  const accountName = account ? accounts?.find((a) => a.code === account)?.name : null;
  const filtered = period !== "" || account !== "" || status !== "all";
  // the selected account may be missing from the list while it loads (drill-down from a report)
  const accountKnown = !account || !!accounts?.some((a) => a.code === account);

  return (
    <Section
      title="Journal entries"
      count={data ? visible.length : null}
      description="Every entry booked for this client, with who proposed it and who approved it."
    >
      <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
        <FilterField id={`${ids}-period`} label="Period" className="w-full @md:w-44">
          <Select
            id={`${ids}-period`}
            value={period}
            onChange={(event) => onFilter({ period: event.target.value, account })}
            className="h-8 py-0 text-[0.8125rem]"
          >
            <option value="">All periods</option>
            {periods.map((p) => (
              <option key={p.period} value={p.period}>
                {periodLabel(p.period)}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField id={`${ids}-account`} label="Account" className="w-full @md:w-72">
          <Select
            id={`${ids}-account`}
            value={account}
            onChange={(event) => onFilter({ period, account: event.target.value })}
            disabled={accountsLoading && !accounts}
            className="h-8 py-0 text-[0.8125rem]"
          >
            <option value="">All accounts</option>
            {!accountKnown ? <option value={account}>{account}</option> : null}
            {(accounts ?? []).map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} {a.name}
              </option>
            ))}
          </Select>
        </FilterField>
        <div className="flex min-w-0 max-w-full flex-col gap-1.5">
          <span className="ui-label" aria-hidden="true">
            Status
          </span>
          <Segmented<StatusFilter>
            label="Filter entries by status"
            value={status}
            onChange={setStatus}
            options={[
              { id: "all", label: "All", count: data ? count("all") : null },
              { id: "posted", label: "Posted", count: data ? count("posted") : null },
              { id: "proposed", label: "Proposed", count: data ? count("proposed") : null },
              { id: "rejected", label: "Rejected", count: data ? count("rejected") : null },
            ]}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          {refreshing ? <Spinner className="size-4 text-ink-4" label="Refreshing" /> : null}
          <Button
            size="sm"
            variant="secondary"
            icon={<Download />}
            disabled={visible.length === 0}
            onClick={() => exportEntries(visible, `ledger-${clientId}-${period || "all-periods"}${account ? `-${account}` : ""}`)}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <Card className="mt-4">
          <LoadingBlock rows={8} />
        </Card>
      ) : error && !data ? (
        <ErrorState className="mt-4" error={error} onRetry={() => void refresh()} />
      ) : visible.length === 0 ? (
        <EmptyLine
          icon={<BookOpen />}
          className="mt-3 border-t border-line pt-3"
          action={
            filtered ? (
              <Button
                size="sm"
                variant="secondary"
                icon={<FilterX />}
                onClick={() => {
                  setStatus("all");
                  onFilter({ period: "", account: "" });
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        >
          <span className="font-medium text-ink-2">
            {entries.length === 0 ? "No journal entries for this filter." : "No entries with this status."}
          </span>{" "}
          {entries.length === 0
            ? `Nothing is booked${account ? ` to ${account}${accountName ? ` ${accountName}` : ""}` : ""}${period ? ` in ${periodLabel(period)}` : ""}.`
            : "Try another status, or clear the filters."}
        </EmptyLine>
      ) : (
        <Card padded={false} className="mt-4">
          <SummaryBar>
            <SummaryFigure suffix={visible.length === 1 ? "entry" : "entries"}>{visible.length}</SummaryFigure>
            <SummaryFigure label="Posted debits">{money(postedTotal)}</SummaryFigure>
            {account ? (
              <span>
                Lines on{" "}
                <span className="text-ink-2">
                  <span className="font-mono">{account}</span>
                  {accountName ? ` ${accountName}` : ""}
                </span>{" "}
                are highlighted when you expand an entry.
              </span>
            ) : (
              <span>Select a row to see the debits and credits.</span>
            )}
          </SummaryBar>
          <EntriesTable key={`${period}|${account}|${status}`} entries={visible} highlightAccount={account || null} />
        </Card>
      )}
    </Section>
  );
}
