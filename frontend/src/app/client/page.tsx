"use client";

import { Upload } from "lucide-react";
import { Card, ErrorState, LinkButton, LoadingBlock } from "@/components/ui";
import { Masthead, RevealGroup, Section } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { CashOverview, CashOverviewSkeleton } from "@/components/client/home/cash-overview";
import { ControllerPanel } from "@/components/client/home/controller";
import { MonthlyChart, monthlyTitle } from "@/components/client/home/monthly-chart";
import { NeedsYou } from "@/components/client/home/needs-you";
import { PlainEnglishFollowUp, PlainEnglishList } from "@/components/client/home/plain-english";
import { SetupChecklist } from "@/components/client/home/setup-checklist";
import { WorkCompleted } from "@/components/client/home/work-completed";
import { WorkInProgress } from "@/components/client/home/work-in-progress";
import { clientApi } from "@/lib/api";
import { dateFull } from "@/lib/format";
import { useApi } from "@/lib/hooks";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** "Dr. Elena Park" -> "Elena" */
function firstName(name: string | null | undefined): string {
  const parts = (name ?? "").replace(/^(dr|mr|mrs|ms|mx)\.?\s+/i, "").trim().split(/\s+/);
  return parts[0] ?? "";
}

/**
 * Main column and side column. The main column is split in two grid items so that on a narrow screen the side
 * column (the controller and the setup checklist) comes right after "Needs you" instead of after the whole page.
 */
const COLUMNS = "grid items-start gap-x-12 gap-y-10 sm:gap-y-12 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const MAIN_TOP = "min-w-0 @4xl:col-start-1 @4xl:row-start-1";
const MAIN_REST = "min-w-0 space-y-10 sm:space-y-12 @4xl:col-start-1 @4xl:row-start-2";
/**
 * Beside the main column the side column stays in view while the page scrolls. It is capped at the window's height
 * and scrolls inside itself only if a short window cannot show all of it, so nothing in it is ever out of reach.
 * The 8px inset (padding with an equal negative margin) keeps focus rings and hover washes inside that scroll box.
 */
const SIDE =
  "min-w-0 space-y-10 sm:space-y-12 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 " +
  "@4xl:sticky @4xl:top-[calc(var(--shell-top)+1rem)] @4xl:max-h-[calc(100dvh-var(--shell-top)-2rem)] @4xl:overflow-y-auto " +
  "@4xl:-m-2 @4xl:p-2";

/** The page below the header while Home loads: the same two columns, shimmering. */
function HomeSkeleton() {
  return (
    <div className={COLUMNS}>
      <div className={MAIN_TOP}>
        <LoadingBlock rows={4} />
      </div>
      <div className={SIDE}>
        <Card>
          <LoadingBlock rows={4} />
        </Card>
      </div>
      <div className={MAIN_REST}>
        <LoadingBlock rows={5} />
      </div>
    </div>
  );
}

export default function ClientHomePage() {
  const { user, client, meta } = usePortal();
  const { data: home, error, loading, refresh } = useApi(() => clientApi.home(), {
    topics: ["workflows", "approvals", "finance", "documents", "messages", "activity"],
  });

  const business = home?.client ?? client;
  const name = firstName(business?.owner_name || user.name);
  const asOf = home?.overview.as_of ?? meta.today;

  return (
    <RevealGroup className="space-y-10 sm:space-y-12">
      <Masthead
        key="header"
        eyebrow={meta.period_label}
        title={name ? `${greeting()}, ${name}` : greeting()}
        subtitle={
          business
            ? `Here is where ${business.name} stands as of ${dateFull(asOf)}`
            : `Here is where your business stands as of ${dateFull(asOf)}`
        }
        actions={
          <>
            <LinkButton href="/client/documents" icon={<Upload />}>
              Upload a document
            </LinkButton>
            <AskGrokButton>Ask Grok</AskGrokButton>
          </>
        }
      >
        {home ? <CashOverview overview={home.overview} /> : loading ? <CashOverviewSkeleton /> : null}
      </Masthead>

      {loading && !home ? <HomeSkeleton key="loading" /> : null}
      {error && !home ? <ErrorState key="error" error={error} onRetry={() => void refresh()} /> : null}

      {home ? (
        <div key="columns" className={COLUMNS}>
          <div className={MAIN_TOP}>
            <NeedsYou todos={home.todos} count={home.todo_count} alerts={home.alerts} today={meta.today} />
          </div>
          <div className={SIDE}>
            <ControllerPanel client={home.client} meeting={home.next_meeting} unread={home.unread_messages} />
            <SetupChecklist steps={home.client.setup ?? []} onChanged={refresh} />
          </div>
          <div className={MAIN_REST}>
            <Section title="In plain English" description={`What your numbers say for ${home.overview.period_label}`}>
              <PlainEnglishList overview={home.overview} />
              <PlainEnglishFollowUp className="mt-5" />
            </Section>
            <WorkInProgress workflows={home.active_workflows} />
            <Section title={monthlyTitle(home.overview)} description="Revenue, costs and profit for each month">
              <Card>
                <MonthlyChart overview={home.overview} />
              </Card>
            </Section>
            <WorkCompleted events={home.work_completed} stats={home.stats} workflows={home.active_workflows} />
          </div>
        </div>
      ) : null}
    </RevealGroup>
  );
}
