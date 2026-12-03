"use client";

import type { ReactNode } from "react";
import { Eye } from "lucide-react";
import { Badge, Card, ErrorState, Modal, Skeleton } from "@/components/ui";
import { SegmentBar, Section } from "@/components/fx";
import { StatusMark } from "@/components/vendor/reactbits/StatusMark";
import { CashOverview, CashOverviewSkeleton } from "@/components/client/home/cash-overview";
import { ControllerPanel } from "@/components/client/home/controller";
import { homeGreeting } from "@/components/client/home/greeting";
import { MonthlyChart, monthlyTitle } from "@/components/client/home/monthly-chart";
import { NeedsYou } from "@/components/client/home/needs-you";
import { PlainEnglishList } from "@/components/client/home/plain-english";
import { WorkCompleted } from "@/components/client/home/work-completed";
import { WorkInProgress } from "@/components/client/home/work-in-progress";
import { usePortal } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { cn, dateFull } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { ThemeScope } from "@/lib/theme";
import type { ActivityEvent, ClientHome, SetupStep } from "@/lib/types";

/**
 * The client Home's layout (app/client/page.tsx): the main column and the side column, side by side once the preview
 * is 56rem wide, one column below that, as the client sees it on a narrower screen.
 */
const COLUMNS = "grid items-start gap-x-12 gap-y-10 sm:gap-y-12 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const MAIN_TOP = "min-w-0 @4xl:col-start-1 @4xl:row-start-1";
const MAIN_REST = "min-w-0 space-y-10 sm:space-y-12 @4xl:col-start-1 @4xl:row-start-2";
const SIDE = "min-w-0 space-y-10 sm:space-y-12 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1";

/** What the client reads for each event: the client's wording where the event has one ("You authorized …"). */
function inClientVoice(events: ActivityEvent[]): ActivityEvent[] {
  return events.map((event) => (event.client_title ? { ...event, title: event.client_title } : event));
}

/** "Finish setting up" as the client sees it, without its Start and Mark done buttons. Gone once every step is done. */
function SetupSteps({ steps }: { steps: SetupStep[] }) {
  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  if (total === 0 || done === total) return null;
  return (
    <Section title="Finish setting up" description={`${done} of ${total} steps done`}>
      <SegmentBar total={total} value={done} label="Setup steps done" />
      <ul className="mt-3 divide-y divide-line">
        {steps.map((step) => (
          <li key={step.key} className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className={cn("mt-0.5 flex shrink-0", step.done ? null : "text-ink-4")}>
              <StatusMark status={step.done ? "done" : "pending"} size={16} />
            </span>
            <p
              className={cn(
                "min-w-0 flex-1 text-sm leading-5",
                step.done ? "text-ink-3 line-through decoration-ink-4" : "font-medium text-ink",
              )}
            >
              {step.label}
              <span className="sr-only">{step.done ? " (done)" : " (not done yet)"}</span>
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The frame around the preview: the client portal's light theme, with a line saying whose page it is. */
function PreviewFrame({ clientName, children }: { clientName: string; children: ReactNode }) {
  return (
    <ThemeScope theme="workspace" audience="client" className="@container overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-canvas">
      <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
        <p className="min-w-0 truncate text-xs font-medium text-ink-2">
          {clientName}
          <span aria-hidden="true" className="text-ink-4"> · </span>Client portal<span aria-hidden="true" className="text-ink-4"> · </span>Home
        </p>
        <Badge tone="slate" className="ml-auto shrink-0">
          Read-only
        </Badge>
      </div>
      <div className="px-4 py-6 @xl:px-6 @xl:py-8">{children}</div>
    </ThemeScope>
  );
}

/**
 * The client's Home page as the client sees it: the client portal's own building blocks, fed by the same client-safe
 * data, in the light theme. Read-only: nothing in it is a link or a button (no Upload, Ask Grok, Review or View).
 */
function HomePreview({ home, today }: { home: ClientHome; today: string }) {
  const o = home.overview;
  return (
    <PreviewFrame clientName={home.client.name}>
      <div className="space-y-10 sm:space-y-12">
        {/* the Home header: the greeting, where the business stands, then cash in the bank and the five numbers */}
        <div>
          <p className="ui-label mb-2.5">{o.period_label}</p>
          <p className="ui-title text-[calc(1.375rem*var(--title-scale))] sm:text-[calc(1.75rem*var(--title-scale))]">
            {homeGreeting(home.client.owner_name)}
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-3">
            Here is where {home.client.name} stands as of {dateFull(o.as_of || today)}
          </p>
          <div className="mt-6 sm:mt-8">
            <CashOverview overview={o} readOnly />
          </div>
        </div>

        <div className={COLUMNS}>
          <div className={MAIN_TOP}>
            <NeedsYou todos={home.todos} count={home.todo_count} alerts={home.alerts} today={today} readOnly />
          </div>
          <div className={SIDE}>
            <ControllerPanel client={home.client} meeting={home.next_meeting} unread={home.unread_messages} readOnly />
            <SetupSteps steps={home.client.setup ?? []} />
          </div>
          <div className={MAIN_REST}>
            <Section title="In plain English" description={`What your numbers say for ${o.period_label}`}>
              <PlainEnglishList overview={o} />
            </Section>
            <WorkInProgress workflows={home.active_workflows} readOnly />
            <Section title={monthlyTitle(o)} description="Revenue, costs and profit for each month">
              <Card>
                <MonthlyChart overview={o} />
              </Card>
            </Section>
            <WorkCompleted events={inClientVoice(home.work_completed)} stats={home.stats} workflows={home.active_workflows} readOnly />
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}

function PreviewSkeleton({ clientName }: { clientName: string }) {
  return (
    <PreviewFrame clientName={clientName}>
      <div aria-busy="true">
        <div className="space-y-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="mt-6 sm:mt-8">
          <CashOverviewSkeleton />
        </div>
      </div>
    </PreviewFrame>
  );
}

function PreviewBody({ clientId, ownerName, clientName }: { clientId: string; ownerName: string; clientName: string }) {
  const { meta } = usePortal();
  const { data, error, loading, refresh } = useApi(() => employeeApi.clientView(clientId), { deps: [clientId] });
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2.5 text-[0.8125rem] leading-5 text-ink-3">
        <Eye className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span>
          <span className="font-medium text-ink">This is what {ownerName} sees.</span> A read-only preview of their Home page, built
          from the same client-safe data their portal loads. Internal notes, bot handoffs and other clients never appear here.
        </span>
      </p>
      {loading && !data ? (
        <div role="status">
          <span className="sr-only">Loading the client view…</span>
          <PreviewSkeleton clientName={clientName} />
        </div>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void refresh()} />
      ) : data ? (
        <HomePreview home={data} today={meta.today} />
      ) : null}
    </div>
  );
}

/** "Preview client view": the client's Home page, read-only, in the light theme inside the dark portal. */
export function ClientViewModal({
  open,
  onClose,
  clientId,
  ownerName,
  clientName,
}: {
  open: boolean;
  onClose: () => void;
  clientId: string;
  ownerName: string;
  clientName: string;
}) {
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Preview client view" description={`${clientName} · client portal Home`}>
      <PreviewBody clientId={clientId} ownerName={ownerName} clientName={clientName} />
    </Modal>
  );
}
