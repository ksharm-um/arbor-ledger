"use client";

import { Upload } from "lucide-react";
import { Disclosure, ErrorState, LinkButton, LoadingBlock } from "@/components/ui";
import { Masthead } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { CashOverview } from "@/components/client/home/cash-overview";
import { ControllerPanel } from "@/components/client/home/controller";
import { homeGreeting } from "@/components/client/home/greeting";
import { MonthlyChart, monthlyTitle } from "@/components/client/home/monthly-chart";
import { NeedsYou } from "@/components/client/home/needs-you";
import { PlainEnglishFollowUp, PlainEnglishList } from "@/components/client/home/plain-english";
import { SetupChecklist } from "@/components/client/home/setup-checklist";
import { WorkCompleted } from "@/components/client/home/work-completed";
import { WorkInProgress } from "@/components/client/home/work-in-progress";
import { clientApi } from "@/lib/api";
import { dateFull } from "@/lib/format";
import { useApi } from "@/lib/hooks";

export default function ClientHomePage() {
  const { user, client, meta } = usePortal();
  const { data: home, error, loading, refresh } = useApi(() => clientApi.home(), {
    topics: ["workflows", "approvals", "finance", "documents", "messages", "activity"],
  });

  const business = home?.client ?? client;
  const asOf = home?.overview.as_of ?? meta.today;

  return (
    <div className="space-y-7">
      <Masthead title={homeGreeting(business?.owner_name || user.name)}
        subtitle={`${business?.name ?? "Your business"} · ${dateFull(asOf)}`}
        actions={<LinkButton href="/client/documents" variant="secondary" icon={<Upload />}>Upload a document</LinkButton>} />
      {loading && !home ? <LoadingBlock rows={4} /> : null}
      {error && !home ? <ErrorState error={error} onRetry={() => void refresh()} /> : null}
      {home ? (
        <>
          <div className="rounded-[var(--r-card)] border border-line bg-surface px-5 py-4 sm:px-7 sm:py-5">
            <NeedsYou todos={home.todos} count={home.todo_count} alerts={home.alerts} today={meta.today} />
          </div>
          <CashOverview overview={home.overview} />
          <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <Disclosure title="Your month in plain English">
                <PlainEnglishList overview={home.overview} />
                <PlainEnglishFollowUp />
              </Disclosure>
              <Disclosure title={monthlyTitle(home.overview)}><MonthlyChart overview={home.overview} /></Disclosure>
              <Disclosure title="Work in progress"><WorkInProgress workflows={home.active_workflows} /></Disclosure>
              <Disclosure title="Completed work"><WorkCompleted events={home.work_completed} stats={home.stats} workflows={home.active_workflows} /></Disclosure>
            </div>
            <div className="space-y-4">
              <ControllerPanel client={home.client} meeting={home.next_meeting} unread={home.unread_messages} />
              <Disclosure title="Account setup"><SetupChecklist steps={home.client.setup ?? []} onChanged={refresh} /></Disclosure>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
