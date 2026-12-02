"use client";

import { useMemo, useState } from "react";
import { Landmark, Search, X } from "lucide-react";
import { Button, Card, IconButton, Input, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { Money, StatusChip } from "@/components/domain";
import { dateShort } from "@/lib/format";
import type { Account, BankTxn } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LIST_ONLY, ListRow, ShowMore, SummaryBar, SummaryFigure, TABLE_ONLY } from "../parts";
import { Segmented } from "../Segmented";

type TxnFilter = "all" | "open" | "categorized" | "matched";

const PAGE = 75;

function inFilter(txn: BankTxn, filter: TxnFilter): boolean {
  if (filter === "all") return true;
  if (filter === "open") return txn.status === "unmatched" || txn.status === "needs_explanation";
  return txn.status === filter;
}

export function BankFeedTab({ txns, accounts }: { txns: BankTxn[]; accounts: Account[] | undefined }) {
  const [filter, setFilter] = useState<TxnFilter>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const sorted = useMemo(() => [...txns].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)), [txns]);
  const query = search.trim().toLowerCase();
  const searched = useMemo(
    () => (query ? sorted.filter((t) => t.description.toLowerCase().includes(query) || (t.explanation ?? "").toLowerCase().includes(query)) : sorted),
    [sorted, query],
  );
  const visible = searched.filter((t) => inFilter(t, filter));
  const shown = visible.slice(0, limit);
  const count = (f: TxnFilter) => searched.filter((t) => inFilter(t, f)).length;

  const moneyIn = visible.filter((t) => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
  const moneyOut = visible.filter((t) => t.amount < 0).reduce((sum, t) => sum + t.amount, 0);
  const accountLabel = (code: string | null) => {
    if (!code) return null;
    const name = accounts?.find((a) => a.code === code)?.name;
    return { code, name: name ?? null };
  };
  const feedAccounts = Array.from(new Set(txns.map((t) => t.account))).filter(Boolean);

  const changeFilter = (next: TxnFilter) => {
    setFilter(next);
    setLimit(PAGE);
  };

  return (
    <Section
      title="Bank feed"
      description={`${feedAccounts.length > 0 ? `${feedAccounts.join(", ")} · ` : ""}simulated feed, matched to the ledger by the Accounting bot.`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="relative w-full min-w-0 @xl:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-4" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search bank transactions"
            placeholder="Search description"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(PAGE);
            }}
            className="h-8 pl-8 pr-8 text-[0.8125rem] [&::-webkit-search-cancel-button]:hidden"
          />
          {search ? (
            <IconButton
              size="sm"
              label="Clear search"
              icon={<X />}
              onClick={() => setSearch("")}
              className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2"
            />
          ) : null}
        </div>
        <Segmented<TxnFilter>
          label="Filter transactions"
          value={filter}
          onChange={changeFilter}
          options={[
            { id: "all", label: "All", count: count("all") },
            { id: "open", label: "Needs attention", count: count("open") },
            { id: "categorized", label: "Auto-categorized", count: count("categorized") },
            { id: "matched", label: "Matched", count: count("matched") },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyLine
          icon={<Landmark />}
          className="mt-3 border-t border-line pt-3"
          action={
            txns.length > 0 && (filter !== "all" || query) ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  changeFilter("all");
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        >
          <span className="font-medium text-ink-2">{txns.length === 0 ? "No bank transactions yet." : "No transactions match."}</span>{" "}
          {txns.length === 0
            ? "Transactions arrive when the client's bank or card feed syncs."
            : filter === "open" && !query
              ? "Every transaction is matched or categorized."
              : "Try another filter or search term."}
        </EmptyLine>
      ) : (
        <Card padded={false} className="mt-4">
          <SummaryBar>
            <SummaryFigure suffix={visible.length === 1 ? "transaction" : "transactions"}>{visible.length}</SummaryFigure>
            <SummaryFigure label="Money in">
              <Money value={moneyIn} />
            </SummaryFigure>
            <SummaryFigure label="Money out">
              <Money value={moneyOut} />
            </SummaryFigure>
            <SummaryFigure label="Net">
              <Money value={moneyIn + moneyOut} />
            </SummaryFigure>
          </SummaryBar>
          {/* narrow columns: the description with the amount beside it, then the date, the match and the status */}
          <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
            {shown.map((txn) => {
              const suggested = accountLabel(txn.suggested_account);
              return (
                <li key={txn.id} className="px-4 py-3">
                  <ListRow
                    title={txn.description}
                    amount={<Money value={txn.amount} className={txn.amount < 0 ? "text-ink-2" : "text-ink"} />}
                    meta={
                      <>
                        <span className="tabular-nums">{dateShort(txn.date)}</span>
                        {txn.matched_entry_id ? (
                          <>
                            {" "}
                            · matched to <span className="font-mono">{txn.matched_entry_id}</span>
                          </>
                        ) : null}
                      </>
                    }
                    status={<StatusChip kind="txn" status={txn.status} />}
                  >
                    {suggested ? (
                      <span className="mt-0.5 block text-xs leading-5 text-ink-3">
                        Suggested account <span className="font-mono">{suggested.code}</span>
                        {suggested.name ? <span className="ml-1 text-ink-2">{suggested.name}</span> : null}
                      </span>
                    ) : null}
                    {txn.explanation ? <span className="mt-1 block text-xs leading-5 text-ink-2">{txn.explanation}</span> : null}
                  </ListRow>
                </li>
              );
            })}
          </ul>

          <div className={TABLE_ONLY}>
            <Table>
              <THead>
                <Tr>
                  <Th>Date</Th>
                  <Th>Description</Th>
                  <Th numeric>Amount</Th>
                  <Th>Status</Th>
                  <Th>Suggested account</Th>
                  <Th>Explanation</Th>
                </Tr>
              </THead>
              <TBody>
                {shown.map((txn) => {
                  const suggested = accountLabel(txn.suggested_account);
                  return (
                    <Tr key={txn.id}>
                      <Td className="whitespace-nowrap tabular-nums">{dateShort(txn.date)}</Td>
                      <Td>
                        <p className="min-w-[14rem] text-ink">{txn.description}</p>
                        {txn.matched_entry_id ? <p className="font-mono text-[0.6875rem] text-ink-3">matched to {txn.matched_entry_id}</p> : null}
                      </Td>
                      <Td numeric>
                        {/* money in reads in ink, money out one step quieter; the sign carries the direction, not a colour */}
                        <Money value={txn.amount} className={txn.amount < 0 ? "text-ink-2" : "text-ink"} />
                      </Td>
                      <Td>
                        <StatusChip kind="txn" status={txn.status} />
                      </Td>
                      <Td className="whitespace-nowrap text-xs">
                        {suggested ? (
                          <>
                            <span className="font-mono text-ink-3">{suggested.code}</span>
                            {suggested.name ? <span className="ml-1 text-ink-2">{suggested.name}</span> : null}
                          </>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </Td>
                      <Td className="min-w-[12rem] max-w-[22rem] text-xs leading-5 text-ink-2">
                        {txn.explanation || <span className="text-ink-3">—</span>}
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </div>
          <ShowMore shown={shown.length} total={visible.length} noun="transactions" page={PAGE} onMore={() => setLimit((n) => n + PAGE)} />
        </Card>
      )}
    </Section>
  );
}
