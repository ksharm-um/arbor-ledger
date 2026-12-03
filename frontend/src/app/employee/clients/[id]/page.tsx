"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarCheck, Eye, MessageSquare } from "lucide-react";
import { Button, ErrorState, Skeleton, Spinner, Tabs } from "@/components/ui";
import { Masthead, RevealGroup } from "@/components/fx";
import { HealthChip, StatusChip } from "@/components/domain";
import { ClientIdentity } from "@/components/employee/clients/ClientIdentity";
import { ClientViewModal } from "@/components/employee/clients/ClientViewModal";
import { MessageClientModal } from "@/components/employee/clients/MessageClientModal";
import { BankFeedTab } from "@/components/employee/clients/tabs/BankFeedTab";
import { DocumentsTab } from "@/components/employee/clients/tabs/DocumentsTab";
import { FinancialsTab, type FinancialView } from "@/components/employee/clients/tabs/FinancialsTab";
import { HistoryTab } from "@/components/employee/clients/tabs/HistoryTab";
import { LedgerTab } from "@/components/employee/clients/tabs/LedgerTab";
import { MemoryTab } from "@/components/employee/clients/tabs/MemoryTab";
import { MessagesTab } from "@/components/employee/clients/tabs/MessagesTab";
import { OverviewTab } from "@/components/employee/clients/tabs/OverviewTab";
import { PayablesTab } from "@/components/employee/clients/tabs/PayablesTab";
import { WorkflowsTab } from "@/components/employee/clients/tabs/WorkflowsTab";
import { isOpenWorkflow } from "@/components/employee/command/helpers";
import { StartCloseModal } from "@/components/employee/workflows/StartCloseModal";
import { employeeApi } from "@/lib/api";
import { periodLabel } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import type { Client360 } from "@/lib/types";

/** Client 360 with the client's unread message count, which a newer control plane reports (left out by an older one). */
type Client360WithUnread = Client360 & { unread_messages?: number | null };

const TAB_IDS = [
  "overview",
  "ledger",
  "financials",
  "payables",
  "documents",
  "bank",
  "workflows",
  "memory",
  "history",
  "messages",
] as const;
type TabId = (typeof TAB_IDS)[number];

/** Header buttons: below 28rem of page width they grow to share each row they wrap onto; from there on, natural width. */
const PHONE_FILL = "flex-auto @md:flex-none";

function tabFromHash(): TabId | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.replace(/^#/, "");
  return (TAB_IDS as readonly string[]).includes(hash) ? (hash as TabId) : null;
}

/** Active tab, mirrored in the URL hash so a tab can be linked to and survives a reload. */
function useHashTab(): [TabId, (tab: TabId) => void] {
  const [tab, setTabState] = useState<TabId>(() => tabFromHash() ?? "overview");

  useEffect(() => {
    const onHash = () => {
      const next = tabFromHash();
      if (next) setTabState(next);
    };
    // A link inside the app (router.push to /employee/clients/CL-002#workflows) renders this page before the router
    // writes the new URL, and pushState fires no hashchange, so the initialiser above still saw the previous page's
    // URL. Effects run after the router has written it: read the hash once more now.
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setTab = useCallback((next: TabId) => {
    setTabState(next);
    try {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${next}`);
    } catch {
      /* the hash is a convenience; the tab still switches */
    }
  }, []);

  return [tab, setTab];
}

/** The shape of the loaded page, so nothing jumps when the client arrives. */
function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-8">
      <span className="sr-only">Loading the client…</span>
      <div className="grid grid-cols-2 border-y border-line @xl:grid-cols-3 @5xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-2.5 py-3 pr-8">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <div className="flex gap-6 border-b border-line pb-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-16" />
        ))}
      </div>
      <div className="ui-card grid grid-cols-2 gap-px overflow-hidden bg-line @2xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="space-y-3 bg-surface p-4 sm:p-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Client360Page() {
  const { id } = useParams<{ id: string }>();
  // keyed by client so filters, drafts and open dialogs never leak from one client to the next
  return <Client360 key={id} id={id} />;
}

function Client360({ id }: { id: string }) {
  const { data, error, loading, refreshing, refresh } = useApi(() => employeeApi.client(id), { deps: [id], keepPrevious: false });
  // the chart of accounts is static reference data: load it once, no polling
  const accountsQuery = useApi(() => employeeApi.accounts(), { topics: [], pollMs: 0 });
  const sendAction = useAction();

  const [tab, setTab] = useHashTab();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  // "Start month-end close" asks first, in the same dialog as every other way of starting a close
  const [closeOpen, setCloseOpen] = useState(false);
  // undefined = "use the client's current period" (resolved once the overview has loaded)
  const [ledgerFilter, setLedgerFilter] = useState<{ period: string; account: string } | undefined>(undefined);
  const [financials, setFinancials] = useState<{ view: FinancialView; period: string } | undefined>(undefined);

  const overview = data?.overview;
  const currentPeriod = overview?.period ?? "";
  // newest first; the current period is always selectable even if it has no activity yet
  const periods = useMemo(() => {
    const list = (overview?.monthly ?? []).map((m) => ({ period: m.period, label: m.label }));
    if (currentPeriod && !list.some((p) => p.period === currentPeriod)) list.push({ period: currentPeriod, label: periodLabel(currentPeriod) });
    return list.sort((a, b) => b.period.localeCompare(a.period));
  }, [overview?.monthly, currentPeriod]);
  const ledger = ledgerFilter ?? { period: currentPeriod, account: "" };
  const fin = financials ?? { view: "pnl" as FinancialView, period: currentPeriod };

  const lastMessage = useMemo(() => {
    const list = data?.messages ?? [];
    return list.length > 0 ? [...list].sort((a, b) => a.at.localeCompare(b.at))[list.length - 1] : null;
  }, [data?.messages]);

  const client = data?.client;
  const openWorkflows = data ? data.workflows.filter(isOpenWorkflow).length : 0;

  // Reading this page changes nothing on the server: the client's messages stay unread until the Messages tab is open,
  // as on the Messages page. Opening it reads the thread (tell the server, then read the client again so every count
  // agrees); a message that arrives while it is open is marked the same way.
  const unread = (data as Client360WithUnread | undefined)?.unread_messages;
  const clientId = client?.id ?? null;
  const latestMessage = lastMessage?.id ?? null;
  const messagesOpen = tab === "messages" && clientId !== null;
  /** the thread state being marked read right now, so one opening sends one request */
  const marking = useRef<string | null>(null);
  useEffect(() => {
    // an older control plane leaves the count out: mark once per newest message while the tab is open
    if (!messagesOpen || !clientId || (typeof unread === "number" && unread <= 0)) return;
    const key = `${clientId}:${latestMessage ?? ""}`;
    if (marking.current === key) return;
    marking.current = key;
    employeeApi.markThreadRead(clientId).then(
      () => void refresh(),
      // the count stays as the server has it; opening the tab again tries again
      () => {
        if (marking.current === key) marking.current = null;
      },
    );
  }, [messagesOpen, clientId, unread, latestMessage, refresh]);
  // the open thread reads as read at once, while the server is told
  const unreadCount = !messagesOpen && typeof unread === "number" && unread > 0 ? unread : null;

  return (
    <div className="@container">
      <RevealGroup className="space-y-6 sm:space-y-8">
        <div>
          {/* the way back sits above the page title, as on a workflow's page; 28px tall on a phone so it is easy to hit */}
          <Link
            href="/employee/clients"
            className="mb-5 flex w-fit items-center gap-1.5 rounded-[var(--r-ctl)] text-[0.8125rem] font-medium leading-5 text-ink-3 transition-colors hover:text-ink max-sm:-mt-1 max-sm:mb-4 max-sm:py-1"
          >
            <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
            All clients
          </Link>
          <Masthead
            eyebrow="Client 360"
            title={client?.name ?? (error && !data ? "Client not available" : "Loading client…")}
            subtitle={
              client && overview ? (
                <span className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                  <span>
                    {client.industry} · {client.city}
                  </span>
                  <HealthChip health={client.health} />
                  {client.status === "onboarding" ? <StatusChip kind="client" status={client.status} /> : null}
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {overview.period_label} close
                    <StatusChip kind="close" status={overview.close_status} />
                  </span>
                  {refreshing ? <Spinner className="size-3.5 text-ink-4" label="Refreshing" /> : null}
                </span>
              ) : undefined
            }
            actions={
              client && overview ? (
                <>
                  {/* on a phone each button grows to fill the row it lands on, so the group never ends in a ragged line */}
                  <Button variant="secondary" icon={<Eye />} className={PHONE_FILL} onClick={() => setPreviewOpen(true)}>
                    Preview client view
                  </Button>
                  <Button variant="secondary" icon={<MessageSquare />} className={PHONE_FILL} onClick={() => setMessageOpen(true)}>
                    Message client
                  </Button>
                  {overview.close_status === "open" ? (
                    <Button
                      icon={<CalendarCheck />}
                      title={`Start the ${periodLabel(overview.period)} close`}
                      className={PHONE_FILL}
                      onClick={() => setCloseOpen(true)}
                    >
                      Start month-end close
                    </Button>
                  ) : null}
                </>
              ) : undefined
            }
          >
            {client && overview ? <ClientIdentity client={client} /> : null}
          </Masthead>
        </div>

        {loading && !data ? <PageSkeleton key="loading" /> : null}
        {error && !data ? <ErrorState key="error" error={error} onRetry={() => void refresh()} /> : null}

        {data && client && overview ? (
          <div key="client">
            <Tabs
              label="Client sections"
              value={tab}
              onChange={(next) => setTab(next as TabId)}
              tabs={[
                { id: "overview", label: "Overview" },
                { id: "ledger", label: "Ledger" },
                { id: "financials", label: "Financials" },
                { id: "payables", label: "Payables & receivables" },
                { id: "documents", label: "Documents", count: data.documents.length || null },
                { id: "bank", label: "Bank feed" },
                { id: "workflows", label: "Workflows", count: openWorkflows || null },
                { id: "memory", label: "Memory", count: data.memory.length || null },
                { id: "history", label: "History" },
                // unread client messages wait on the firm: the warn tone, as on the Messages page
                { id: "messages", label: "Messages", count: unreadCount, countTone: "amber" },
              ]}
            />

            <div className="pt-6 sm:pt-8">
              {tab === "overview" ? <OverviewTab data={data} onOpenTab={(next) => setTab(next as TabId)} /> : null}

              {tab === "ledger" ? (
                <LedgerTab
                  clientId={client.id}
                  periods={periods}
                  accounts={accountsQuery.data}
                  accountsLoading={accountsQuery.loading}
                  period={ledger.period}
                  account={ledger.account}
                  onFilter={setLedgerFilter}
                />
              ) : null}

              {tab === "financials" ? (
                <FinancialsTab
                  clientId={client.id}
                  periods={periods}
                  view={fin.view}
                  period={fin.period}
                  onChange={setFinancials}
                  onDrill={(account, period) => {
                    setLedgerFilter({ period, account });
                    setTab("ledger");
                  }}
                />
              ) : null}

              {tab === "payables" ? <PayablesTab data={data} accounts={accountsQuery.data} /> : null}

              {tab === "documents" ? <DocumentsTab documents={data.documents} /> : null}

              {tab === "bank" ? <BankFeedTab txns={data.bank_txns} accounts={accountsQuery.data} /> : null}

              {tab === "workflows" ? <WorkflowsTab workflows={data.workflows} /> : null}

              {tab === "memory" ? (
                <MemoryTab clientId={client.id} clientName={client.name} memory={data.memory} rules={data.rules} onChanged={refresh} />
              ) : null}

              {tab === "history" ? <HistoryTab clientName={client.name} events={data.activity} /> : null}

              {tab === "messages" ? (
                <MessagesTab
                  ownerName={client.owner_name}
                  messages={data.messages}
                  sending={sendAction.busy}
                  onSend={async (body) => {
                    const sent = await sendAction.run(() => employeeApi.sendMessage(client.id, body), {
                      success: `Message sent to ${client.owner_name}`,
                      error: "Message not sent",
                    });
                    // throwing keeps the draft in the composer
                    if (!sent) throw new Error("not sent");
                    await refresh();
                  }}
                />
              ) : null}
            </div>

            <ClientViewModal
              open={previewOpen}
              onClose={() => setPreviewOpen(false)}
              clientId={client.id}
              ownerName={client.owner_name}
              clientName={client.name}
            />
            <MessageClientModal
              open={messageOpen}
              onClose={() => setMessageOpen(false)}
              client={client}
              lastMessage={lastMessage}
              onSent={refresh}
              onOpenThread={() => setTab("messages")}
            />
            {/* this client is picked when it opens; confirming starts the close and opens its workflow */}
            <StartCloseModal open={closeOpen} onClose={() => setCloseOpen(false)} defaultClientId={client.id} />
          </div>
        ) : null}
      </RevealGroup>
    </div>
  );
}
