"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Building2, CalendarCheck, LayoutGrid, Rows3, Search, SearchX, X } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, IconButton, Input, Select, Skeleton, Spinner, Stat, Tabs } from "@/components/ui";
import { Figure, Masthead, RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { ClientCard } from "@/components/employee/clients/ClientCard";
import { FigureStrip, STRIP_CELL, STRIP_LINK } from "@/components/employee/command/FigureStrip";
import { PortfolioRows } from "@/components/employee/command/PortfolioTable";
import { StartCloseModal } from "@/components/employee/command/StartCloseModal";
import { employeeApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useApi } from "@/lib/hooks";
import type { Health, PortfolioRow } from "@/lib/types";

type HealthFilter = "all" | Health;
type SortKey = "name" | "attention" | "cash" | "revenue";
type ViewMode = "cards" | "table";

const HEALTH_RANK: Record<Health, number> = { at_risk: 0, watch: 1, good: 2 };

const SORTERS: Record<SortKey, (a: PortfolioRow, b: PortfolioRow) => number> = {
  name: (a, b) => a.client.name.localeCompare(b.client.name),
  attention: (a, b) =>
    b.pending_decisions - a.pending_decisions ||
    HEALTH_RANK[a.client.health] - HEALTH_RANK[b.client.health] ||
    a.client.name.localeCompare(b.client.name),
  cash: (a, b) => b.cash - a.cash,
  revenue: (a, b) => b.revenue_mtd - a.revenue_mtd,
};

const VIEWS: { id: ViewMode; label: string; icon: ReactNode }[] = [
  { id: "cards", label: "Card view", icon: <LayoutGrid /> },
  { id: "table", label: "Table view", icon: <Rows3 /> },
];

function matches(row: PortfolioRow, query: string): boolean {
  if (!query) return true;
  const c = row.client;
  return [c.name, c.industry, c.owner_name, c.city].some((value) => (value ?? "").toLowerCase().includes(query));
}

/** Card or table: two icon toggles in one group; the names are read out and shown as tooltips. */
function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (next: ViewMode) => void }) {
  return (
    <div role="group" aria-label="Layout" className="inline-flex shrink-0 items-center gap-0.5 rounded-[var(--r-ctl)] border border-line-2 bg-well p-0.5">
      {VIEWS.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            title={option.label}
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-[calc(var(--r-ctl)-2px)] transition-colors [&>svg]:size-4 [&>svg]:stroke-[1.75]",
              active ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-ink-3 hover:text-ink",
            )}
          >
            {option.icon}
            <span className="sr-only">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ClientsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true">
      <span className="sr-only">Loading clients…</span>
      <Skeleton className="h-10 w-full rounded-[var(--r-ctl)]" />
      <Skeleton className="h-64 w-full rounded-[var(--r-card)]" />
    </div>
  );
}

export default function ClientsPage() {
  const { meta } = usePortal();
  const { data, error, loading, refreshing, refresh } = useApi(() => employeeApi.clients(), {
    topics: ["finance", "workflows", "approvals"],
  });
  const [search, setSearch] = useState("");
  const [health, setHealth] = useState<HealthFilter>("all");
  const [sort, setSort] = useState<SortKey>("attention");
  // the list opens as cards, as it always has; the dense table (a two-line list on a phone) is one click away
  const [view, setView] = useState<ViewMode>("cards");
  // "Start month-end close" in the header and "Start close" on a table row open the same dialog
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeClient, setCloseClient] = useState<string | null>(null);
  const openClose = (clientId: string | null) => {
    setCloseClient(clientId);
    setCloseOpen(true);
  };

  const rows = useMemo(() => data ?? [], [data]);
  const query = search.trim().toLowerCase();

  const searched = useMemo(() => rows.filter((row) => matches(row, query)), [rows, query]);
  const visible = useMemo(
    () => searched.filter((row) => health === "all" || row.client.health === health).sort(SORTERS[sort]),
    [searched, health, sort],
  );

  const countOf = (h: Health) => searched.filter((row) => row.client.health === h).length;
  const totals = useMemo(
    () => ({
      cash: rows.reduce((sum, row) => sum + row.cash, 0),
      revenue: rows.reduce((sum, row) => sum + row.revenue_mtd, 0),
      decisions: rows.reduce((sum, row) => sum + row.pending_decisions, 0),
      attention: rows.filter((row) => row.client.health !== "good").length,
    }),
    [rows],
  );

  const filtered = query !== "" || health !== "all";
  const clearFilters = () => {
    setSearch("");
    setHealth("all");
  };

  return (
    <div className="@container">
      <RevealGroup className="space-y-8">
        <Masthead
          key="head"
          eyebrow={meta.period_label}
          title="Clients"
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-2">
              Every client you look after, with live numbers from each ledger.
              {refreshing ? <Spinner className="h-3.5 w-3.5 text-ink-4" label="Refreshing" /> : null}
            </span>
          }
          actions={
            <Button icon={<CalendarCheck />} disabled={!data} onClick={() => openClose(null)}>
              Start month-end close
            </Button>
          }
        >
          {data ? (
            <FigureStrip columns="grid-cols-2 @2xl:grid-cols-4">
              <Stat
                bare
                className={STRIP_CELL}
                label="Clients"
                value={<Figure value={rows.length} format="int" />}
                sub={totals.attention > 0 ? `${totals.attention} on watch or at risk` : "All healthy"}
              />
              <Stat
                bare
                className={STRIP_CELL}
                label="Combined cash"
                value={<Figure value={totals.cash} format="compact" />}
                sub="Across all operating accounts"
              />
              <Stat
                bare
                className={STRIP_CELL}
                label="Revenue MTD"
                value={<Figure value={totals.revenue} format="compact" />}
                sub={meta.period_label}
              />
              <Stat
                bare
                className={cn(STRIP_CELL, STRIP_LINK)}
                label="Pending decisions"
                value={
                  <Figure value={totals.decisions} format="int" className={totals.decisions > 0 ? "text-warn-fg" : "text-ink-3"} />
                }
                sub={totals.decisions > 0 ? "Needs your decision" : "Nothing waiting"}
                href="/employee"
              />
            </FigureStrip>
          ) : loading ? (
            <Skeleton className="h-[6.75rem] w-full rounded-[var(--r-card)]" />
          ) : null}
        </Masthead>

        {loading && !data ? <ClientsSkeleton key="loading" /> : null}
        {error && !data ? <ErrorState key="error" error={error} onRetry={() => void refresh()} /> : null}

        {data ? (
          <section key="list" aria-label="Client list" className="min-w-0">
            {/* toolbar: health filter on the left, search, sort and layout on the right; one hairline under both */}
            <div className="flex flex-col-reverse @3xl:flex-row @3xl:items-end">
              <Tabs
                label="Filter by health"
                className="min-w-0 @3xl:flex-1"
                value={health}
                onChange={(id) => setHealth(id as HealthFilter)}
                tabs={[
                  { id: "all", label: "All", count: searched.length },
                  { id: "good", label: "Healthy", count: countOf("good") },
                  { id: "watch", label: "Watch", count: countOf("watch") },
                  { id: "at_risk", label: "At risk", count: countOf("at_risk") },
                ]}
              />
              <div className="flex flex-wrap items-center gap-2 pb-3 @3xl:flex-nowrap @3xl:border-b @3xl:border-line @3xl:pb-1 @3xl:pl-4">
                <div className="relative min-w-0 flex-[1_1_100%] @md:flex-[1_1_14rem] @3xl:w-[19.5rem] @3xl:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" aria-hidden="true" />
                  <Input
                    type="search"
                    aria-label="Search clients by name, industry or owner"
                    placeholder="Search by name, industry or owner"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-8 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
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
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-ink-3 @md:flex-none">
                  Sort
                  <Select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortKey)}
                    className="h-8 min-w-0 flex-1 py-0 @md:w-auto @md:flex-none sm:text-[0.8125rem]"
                  >
                    <option value="attention">Needs attention first</option>
                    <option value="name">Name (A to Z)</option>
                    <option value="cash">Cash (high to low)</option>
                    <option value="revenue">Revenue MTD (high to low)</option>
                  </Select>
                </label>
                <ViewToggle value={view} onChange={setView} />
              </div>
            </div>

            <div className="mt-4">
              {visible.length === 0 ? (
                rows.length === 0 ? (
                  <EmptyState icon={<Building2 />} title="No clients yet" description="Clients assigned to you appear here." />
                ) : (
                  <EmptyState
                    icon={<SearchX />}
                    title="No clients match"
                    description={
                      query
                        ? `Nothing matches "${search.trim()}"${health !== "all" ? " with this health filter" : ""}.`
                        : "No clients have this health status right now."
                    }
                    action={
                      filtered ? (
                        <Button size="sm" variant="secondary" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      ) : undefined
                    }
                  />
                )
              ) : view === "table" ? (
                <Card padded={false} className="overflow-hidden">
                  <PortfolioRows rows={visible} onStartClose={(row) => openClose(row.client.id)} />
                </Card>
              ) : (
                <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
                  {visible.map((row) => (
                    <ClientCard key={row.client.id} row={row} />
                  ))}
                </div>
              )}

              {visible.length > 0 ? (
                <p className="mt-3 text-xs leading-5 text-ink-3">
                  Showing {visible.length} of {rows.length} client{rows.length === 1 ? "" : "s"}. Balances are as of the demo
                  date; payments and bank connections in this demo are simulated.
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
      </RevealGroup>

      <StartCloseModal open={closeOpen} onClose={() => setCloseOpen(false)} portfolio={rows} defaultClientId={closeClient} />
    </div>
  );
}
