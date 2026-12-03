"use client";

import { useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { ErrorState, LinkButton, LoadingBlock, PageHeader, Skeleton } from "@/components/ui";
import { DecisionsSection } from "@/components/employee/workflows/DecisionsSection";
import { EvidenceCard } from "@/components/employee/workflows/EvidenceCard";
import { isFinished } from "@/components/employee/workflows/helpers";
import { CloseCard, JournalEntriesCard, RuleCard } from "@/components/employee/workflows/LedgerCards";
import { hasLedger, LedgerSummary } from "@/components/employee/workflows/LedgerSummary";
import { TasksCard } from "@/components/employee/workflows/TasksCard";
import { TimelineCard } from "@/components/employee/workflows/TimelineCard";
import { useBillEntries } from "@/components/employee/workflows/use-bill-entries";
import { WebhooksCard } from "@/components/employee/workflows/WebhooksCard";
import { BackToWorkflows, WorkflowHeader } from "@/components/employee/workflows/WorkflowHeader";
import { employeeApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";

/** Two columns once there is room: the decision and its workpapers, then the trail of what the bots did. */
const COLUMNS = "grid items-start gap-x-10 gap-y-12 @5xl:grid-cols-[minmax(0,1fr)_20rem] @7xl:grid-cols-[minmax(0,1fr)_23rem]";

function DetailSkeleton() {
  return (
    <div className="@container" aria-busy="true">
      <BackToWorkflows />
      <PageHeader title="Workflow" subtitle={<Skeleton className="mt-1 block h-4 w-72 max-w-full" />} />
      <div className="border-y border-line py-5">
        <LoadingBlock rows={2} />
      </div>
      <div className={`mt-8 ${COLUMNS}`}>
        <div className="ui-card ui-card-pad">
          <LoadingBlock rows={8} />
        </div>
        <LoadingBlock rows={8} />
      </div>
    </div>
  );
}

export default function WorkflowDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: payload, error, loading, refreshing, refresh } = useApi(() => employeeApi.workflow(id), {
    deps: [id],
    topics: ["workflows", "approvals", "documents", "finance", "knowledge", "bots"],
    pollMs: 4000,
    keepPrevious: false,
  });
  const accounts = useApi(() => employeeApi.accounts(), { topics: [], pollMs: 0 });
  const onChanged = useCallback(() => refresh(), [refresh]);
  // older bills keep the link to their entries on the bill only: fold those entries in, so the outcome and the
  // journal entries say what was booked
  const billEntries = useBillEntries(payload);
  const data = useMemo(
    () => (payload && billEntries.length > 0 ? { ...payload, journal_entries: [...payload.journal_entries, ...billEntries] } : payload),
    [payload, billEntries],
  );

  if (loading && !data) return <DetailSkeleton />;

  if (error && !data) {
    return (
      <div>
        <BackToWorkflows />
        <PageHeader title="Workflow" subtitle={<span className="font-mono text-[0.8125rem]">{id}</span>} />
        <ErrorState error={error} onRetry={() => void refresh()} />
        <div className="mt-5 flex justify-center">
          <LinkButton href="/employee/workflows" variant="secondary">
            Back to all workflows
          </LinkButton>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { workflow } = data;
  const pendingMine = data.approvals.filter((approval) => approval.status === "pending" && approval.audience === "employee");
  const closeInPackage = pendingMine.some((approval) => approval.kind === "close_signoff");
  const ruleInPackage = pendingMine.some((approval) => approval.kind === "learning_rule");
  // a pending entry review shows the entry, the document and its fields itself, and a close sign-off shows the entries
  // that will post: the same material folds further down
  const reviewInPackage = pendingMine.some((approval) => approval.kind === "journal_entry_review");
  const entryInPackage = reviewInPackage || closeInPackage;
  const docInPackage = reviewInPackage && !!data.document;
  const showLedger = !isFinished(workflow.status) && hasLedger(data);

  return (
    <div className="@container">
      <WorkflowHeader workflow={workflow} tasks={data.tasks} approvals={data.approvals} refreshing={refreshing} onRefresh={refresh} />

      <div className={`mt-8 ${COLUMNS}`}>
        {/* main column: the decision (or what it waits on, or how it ended), then the workpapers */}
        <div className="min-w-0 space-y-12">
          <DecisionsSection data={data} accounts={accounts} onDecided={onChanged} />
          <EvidenceCard
            key={docInPackage ? "evidence-folded" : "evidence-open"}
            doc={data.document}
            bill={data.bill}
            vendor={data.vendor}
            accounts={accounts.data}
            collapsed={docInPackage}
            flagsShown={pendingMine.length > 0}
          />
          <JournalEntriesCard
            key={entryInPackage ? "entries-folded" : "entries-open"}
            entries={data.journal_entries}
            workflow={workflow}
            bill={data.bill}
            collapsed={entryInPackage}
          />
          {data.close ? (
            <CloseCard key={closeInPackage ? "close-folded" : "close-open"} close={data.close} collapsed={closeInPackage} workflow={workflow} />
          ) : null}
          {data.rule ? <RuleCard key={ruleInPackage ? "rule-folded" : "rule-open"} rule={data.rule} collapsed={ruleInPackage} /> : null}
        </div>

        {/* side column: what the bots did */}
        <aside
          aria-label="Audit trail, tasks and webhooks"
          className="min-w-0 space-y-10 @5xl:sticky @5xl:top-6 @5xl:-mr-3 @5xl:max-h-[calc(100dvh-6rem)] @5xl:overflow-y-auto @5xl:overscroll-contain @5xl:pr-3"
        >
          {showLedger ? <LedgerSummary data={data} /> : null}
          <TimelineCard events={data.events} />
          <TasksCard tasks={data.tasks} workflow={workflow} approvals={data.approvals} onChanged={onChanged} />
          <WebhooksCard webhooks={data.webhooks} />
        </aside>
      </div>
    </div>
  );
}
