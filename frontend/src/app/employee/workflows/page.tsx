"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bot, CircleCheck, FilterX, Hourglass, Inbox, Play, Search, Workflow as WorkflowIcon } from "lucide-react";
import { Button, Card, ErrorState, Input, LoadingBlock, PageHeader, Select, Spinner, Tabs } from "@/components/ui";
import { usePortal } from "@/components/providers/portal";
import { StartCloseModal } from "@/components/employee/workflows/StartCloseModal";
import { WorkflowTable } from "@/components/employee/workflows/WorkflowTable";
import { inQueueTab, isQueueTab, newestFirst, QUEUE_TABS, type QueueTab } from "@/components/employee/workflows/helpers";
import { employeeApi } from "@/lib/api";
import { cn } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Workflow, WorkflowType } from "@/lib/types";

type TypeFilter = "all" | WorkflowType;

const TYPE_FALLBACK_LABEL: Record<WorkflowType, string> = {
  ap_invoice: "Bill to Pay",
  month_end_close: "Month-end Close",
};

/** The queue named by the URL hash (/employee/workflows#all), or null when the hash names none. */
function hashTab(): QueueTab | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.replace(/^#/, "");
  return isQueueTab(hash) ? hash : null;
}

/** The tab can be deep-linked as /employee/workflows#needs (pages mount client-side, after the portal has booted). */
function initialTab(): QueueTab {
  return hashTab() ?? "needs";
}

function matchesSearch(workflow: Workflow, query: string): boolean {
  if (!query) return true;
  const haystack = `${workflow.id} ${workflow.title} ${workflow.client_name} ${workflow.type_label} ${workflow.stage_label} ${workflow.status_label}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/** What the table area says when there is nothing to list: one quiet line in the same frame, with its action. */
function EmptyRow({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <Card padded={false}>
      <div className="flex flex-col gap-4 px-5 py-4 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-8">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden="true" className="mt-0.5 flex shrink-0 text-ink-3 [&>svg]:size-4 [&>svg]:stroke-[1.75]">
            {icon}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium leading-5 text-ink">{title}</p>
            <p className="mt-0.5 max-w-2xl text-[0.8125rem] leading-5 text-ink-3">{description}</p>
          </div>
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 @2xl:pl-0">{action}</div> : null}
      </div>
    </Card>
  );
}

export default function WorkflowsPage() {
  const { meta } = usePortal();
  const { data, error, loading, refreshing, refresh } = useApi(() => employeeApi.workflows(), {
    topics: ["workflows", "approvals"],
  });

  const [tab, setTabState] = useState<QueueTab>(initialTab);
  const [type, setType] = useState<TypeFilter>("all");
  const [clientId, setClientId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [startOpen, setStartOpen] = useState(false);

  useEffect(() => {
    const onHash = () => {
      const next = hashTab();
      if (next) setTabState(next);
    };
    // A link inside the app (the Command Center's "Active workflows" goes to /employee/workflows#all) renders this page
    // before the router writes the new URL, and pushState fires no hashchange, so the initialiser above still saw the
    // previous page's URL. Effects run after the router has written it: read the hash once more now.
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setTab = (next: QueueTab) => {
    setTabState(next);
    if (typeof window !== "undefined") window.history.replaceState(null, "", `#${next}`);
  };

  const all = useMemo(() => data ?? [], [data]);

  const clients = useMemo(() => {
    const names = new Map<string, string>();
    for (const workflow of all) names.set(workflow.client_id, workflow.client_name);
    return [...names.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [all]);

  const typeLabel = (key: WorkflowType): string => all.find((workflow) => workflow.type === key)?.type_label ?? TYPE_FALLBACK_LABEL[key];

  // Type, client and search narrow every tab, so the tab counts always match what the tab will show.
  const scoped = useMemo(
    () =>
      all.filter(
        (workflow) =>
          (type === "all" || workflow.type === type) &&
          (clientId === "" || workflow.client_id === clientId) &&
          matchesSearch(workflow, query.trim()),
      ),
    [all, type, clientId, query],
  );
  const counts = useMemo(() => {
    const result = {} as Record<QueueTab, number>;
    for (const item of QUEUE_TABS) result[item.id] = scoped.filter((workflow) => inQueueTab(workflow, item.id)).length;
    return result;
  }, [scoped]);
  const rows = useMemo(
    () => newestFirst(scoped.filter((workflow) => inQueueTab(workflow, tab)), (workflow) => workflow.updated_at),
    [scoped, tab],
  );

  const filtered = type !== "all" || clientId !== "" || query.trim() !== "";
  const clearFilters = () => {
    setType("all");
    setClientId("");
    setQuery("");
  };

  const openStart = () => setStartOpen(true);
  const startButton = (
    <Button icon={<Play />} onClick={openStart}>
      Start month-end close
    </Button>
  );
  // the same action inside an empty list; the page header keeps the one primary button
  const startInline = (
    <Button variant="secondary" icon={<Play />} onClick={openStart}>
      Start month-end close
    </Button>
  );

  const EMPTY: Record<QueueTab, { icon: ReactNode; title: string; description: string; action?: ReactNode }> = {
    needs: {
      icon: <CircleCheck />,
      title: "Nothing needs you right now",
      description: "Decision packages land here when a guardrail routes work to a person: class B reviews and class D blocks.",
      action:
        counts.all > 0 ? (
          <Button variant="secondary" onClick={() => setTab("all")}>
            View all workflows
          </Button>
        ) : (
          startInline
        ),
    },
    bots: {
      icon: <Bot />,
      title: "No bots are working right now",
      description: "Start a month-end close, or have a client upload a bill, and the seven bots pick it up here.",
      action: startInline,
    },
    client: {
      icon: <Hourglass />,
      title: "Nothing is waiting on a client",
      description: "Payment authorizations and transaction explanations requested from clients show up here until they answer.",
    },
    done: {
      icon: <Inbox />,
      title: "No finished workflows yet",
      description: "Completed, rejected, cancelled and failed workflows are kept here with their full audit trail.",
    },
    all: {
      icon: <WorkflowIcon />,
      title: "No workflows yet",
      description: "Workflows start when a client uploads a bill or when you start a month-end close.",
      action: startInline,
    },
  };

  return (
    <div className="@container">
      <PageHeader
        eyebrow={meta.period_label}
        title="Workflows"
        subtitle="Every bill and month-end close, from trigger to audit trail. Bots do the work; you decide at the guardrails."
        actions={startButton}
      />

      {loading && !data ? (
        <Card>
          <LoadingBlock rows={8} />
        </Card>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void refresh()} />
      ) : (
        <div>
          <Tabs
            label="Workflow queues"
            value={tab}
            onChange={(id) => {
              if (isQueueTab(id)) setTab(id);
            }}
            tabs={QUEUE_TABS.map((item) => ({ id: item.id, label: item.label, count: counts[item.id] }))}
          />

          {/* filters */}
          <div className="mt-4 flex flex-col gap-3 @4xl:flex-row @4xl:items-center">
            <div
              role="group"
              aria-label="Filter by workflow type"
              className="inline-flex h-9 shrink-0 self-start rounded-[var(--r-ctl)] border border-line bg-well p-0.5"
            >
              {(["all", "ap_invoice", "month_end_close"] as const).map((key) => {
                const selected = type === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setType(key)}
                    className={cn(
                      "inline-flex items-center whitespace-nowrap rounded-[calc(var(--r-ctl)-2px)] px-3 text-[0.8125rem] font-medium transition-colors",
                      selected ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-ink-3 hover:text-ink",
                    )}
                  >
                    {key === "all" ? "All types" : typeLabel(key)}
                  </button>
                );
              })}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3 @xl:flex-row @xl:items-center">
              <Select
                aria-label="Filter by client"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                className="@xl:w-56"
              >
                <option value="">All clients</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </Select>
              <div className="relative min-w-0 flex-1 @xl:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                <Input
                  type="search"
                  aria-label="Search workflows"
                  placeholder="Search by ID, title or client"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="pl-9"
                />
              </div>
              {filtered ? (
                <Button variant="ghost" size="sm" icon={<FilterX />} onClick={clearFilters} className="self-start @xl:self-auto">
                  Clear filters
                </Button>
              ) : null}
              <span className="flex items-center gap-2 text-xs tabular-nums text-ink-3 @xl:ml-auto" aria-live="polite">
                {refreshing ? <Spinner className="h-3.5 w-3.5" /> : null}
                {rows.length} of {all.length} {all.length === 1 ? "workflow" : "workflows"}
              </span>
            </div>
          </div>

          {/* rows */}
          <div className="mt-4">
            {rows.length > 0 ? (
              <WorkflowTable workflows={rows} />
            ) : filtered && all.length > 0 ? (
              <EmptyRow
                icon={<FilterX />}
                title="No workflows match these filters"
                description={`Nothing in "${QUEUE_TABS.find((item) => item.id === tab)?.label}" matches the type, client or search you picked.`}
                action={
                  <>
                    {tab !== "all" && counts.all > 0 ? (
                      <Button variant="ghost" onClick={() => setTab("all")}>
                        Show all {counts.all} matching
                      </Button>
                    ) : null}
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </>
                }
              />
            ) : (
              <EmptyRow icon={EMPTY[tab].icon} title={EMPTY[tab].title} description={EMPTY[tab].description} action={EMPTY[tab].action} />
            )}
          </div>
        </div>
      )}

      <StartCloseModal open={startOpen} onClose={() => setStartOpen(false)} defaultClientId={clientId || null} />
    </div>
  );
}
