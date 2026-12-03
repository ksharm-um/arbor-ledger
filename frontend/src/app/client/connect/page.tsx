"use client";

import type { ReactNode } from "react";
import { CalendarPlus } from "lucide-react";
import { Button, Card, ErrorState, LoadingBlock, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { clientApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { ConnectView } from "@/lib/types";
import { AccountsTab } from "@/components/client/connect/AccountsTab";
import { BillingTab } from "@/components/client/connect/BillingTab";
import { BusinessChangesTab } from "@/components/client/connect/BusinessChangesTab";
import { MeetingsSkeleton, MeetingsTab } from "@/components/client/connect/MeetingsTab";
import { MessagesTab } from "@/components/client/connect/MessagesTab";
import { TeamTab } from "@/components/client/connect/TeamTab";
import { CONNECT_TABS, firstName, useConnectTab, type ConnectTabId } from "@/components/client/connect/tabs";

/** Loading placeholders in the shape of each tab, so nothing jumps when the data lands. */
function TabSkeleton({ tab }: { tab: ConnectTabId }) {
  if (tab === "meetings") return <MeetingsSkeleton />;
  if (tab === "billing") {
    return (
      <div className="space-y-10 sm:space-y-12" role="status" aria-busy="true">
        <span className="sr-only">Loading billing…</span>
        <div className="ui-card grid min-w-0 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="px-4 py-5 sm:px-6 sm:py-6">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-10 w-48" />
            <Skeleton className="mt-4 h-3 w-40" />
          </div>
          <div className="space-y-4 border-t border-line px-4 py-5 sm:px-5 @2xl:border-l @2xl:border-t-0">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
        <Card>
          <LoadingBlock rows={4} />
        </Card>
      </div>
    );
  }
  if (tab === "accounts") {
    return (
      <div className="space-y-4" role="status" aria-busy="true">
        <span className="sr-only">Loading connected accounts…</span>
        <div className="space-y-2">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Card padded={false} className="divide-y divide-line">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-3 px-4 py-4 sm:px-5">
              <Skeleton className="h-4 w-4" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-72 max-w-full" />
              </div>
              <Skeleton className="hidden h-7 w-24 sm:block" />
            </div>
          ))}
        </Card>
      </div>
    );
  }
  return (
    <div className="grid items-start gap-6 @3xl:grid-cols-2">
      <Card>
        <LoadingBlock rows={5} />
      </Card>
      <Card>
        <LoadingBlock rows={4} />
      </Card>
    </div>
  );
}

export default function ConnectPage() {
  const { client, meta } = usePortal();
  const [tab, setTab] = useConnectTab();

  const connect = useApi(() => clientApi.connect(), { topics: ["messages", "meetings", "billing", "connections"] });
  const messages = useApi(() => clientApi.messages(), { topics: ["messages"] });
  const slots = useApi(() => clientApi.meetingSlots(), { topics: ["meetings"], enabled: tab === "meetings" });

  const view = connect.data;
  const controllerName = view?.controller.name ?? client?.controller_name ?? "your controller";
  const controllerTitle = view?.controller.title ?? client?.controller_title ?? "Controller";
  const refreshConnect = connect.refresh;

  const booked = view ? view.meetings.filter((m) => m.status === "booked").length : 0;
  const dueInvoices = view ? view.firm_invoices.filter((i) => i.status === "due").length : 0;
  // counts on the tabs: calls on the calendar, invoices waiting to be paid
  const counts: Partial<Record<ConnectTabId, number>> = { meetings: booked, billing: dueInvoices };

  /** Tabs that read the Connect view share one loading / error treatment. */
  const withView = (render: (data: ConnectView) => ReactNode): ReactNode => {
    if (view) return render(view);
    if (connect.error) return <ErrorState error={connect.error} onRetry={() => void connect.refresh()} />;
    return <TabSkeleton tab={tab} />;
  };

  return (
    <RevealGroup>
      {/* No eyebrow: like Finances and Documents, this page is not about one month (Home and To-do carry the period). */}
      <PageHeader
        title="Connect"
        subtitle={
          <span className="block text-pretty">
            Message your team, book time with {firstName(controllerName)}, tell us what is changing, and manage billing and
            linked accounts.
          </span>
        }
        actions={
          <>
            <AskGrokButton>Ask Grok Bot</AskGrokButton>
            {/* The one way to book from every other tab; on Meetings the booking panel is the page. */}
            {tab !== "meetings" ? (
              <Button variant="secondary" icon={<CalendarPlus />} onClick={() => setTab("meetings")}>
                Book a call
              </Button>
            ) : null}
          </>
        }
      />

      <Tabs
        label="Connect sections"
        value={tab}
        onChange={(id) => setTab(id as ConnectTabId)}
        tabs={CONNECT_TABS.map((item) => ({
          id: item.id,
          label: item.label,
          count: counts[item.id] ? counts[item.id] : null,
        }))}
      />

      {/* A size container, so the tab layouts answer to the width they really get (the Ask Grok panel takes some). */}
      <div className="@container mt-8 sm:mt-10" role="tabpanel" aria-label={CONNECT_TABS.find((item) => item.id === tab)?.label}>
        {tab === "messages" ? (
          <MessagesTab
            messages={messages}
            controllerName={controllerName}
            controllerTitle={controllerTitle}
            firmName={meta.firm_name}
            onNavigate={setTab}
          />
        ) : null}

        {tab === "meetings"
          ? withView((data) => (
              <MeetingsTab
                meetings={data.meetings}
                today={meta.today}
                controllerName={data.controller.name}
                slots={slots}
                onChanged={refreshConnect}
              />
            ))
          : null}

        {tab === "changes"
          ? withView((data) => (
              <BusinessChangesTab changes={data.business_changes} controllerName={data.controller.name} onChanged={refreshConnect} />
            ))
          : null}

        {tab === "billing"
          ? withView((data) => (
              <BillingTab
                client={data.client}
                invoices={data.firm_invoices}
                today={meta.today}
                firmName={meta.firm_name}
                onChanged={refreshConnect}
              />
            ))
          : null}

        {tab === "accounts"
          ? withView((data) => <AccountsTab connections={data.connections} setup={data.client.setup} onChanged={refreshConnect} />)
          : null}

        {tab === "team"
          ? withView((data) => (
              <TeamTab controller={data.controller} client={data.client} onNavigate={setTab} onMessagesChanged={messages.refresh} />
            ))
          : null}
      </div>
    </RevealGroup>
  );
}
