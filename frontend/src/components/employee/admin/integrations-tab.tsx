"use client";

import { useCallback } from "react";
import { Panel } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { ErrorState, LoadingBlock, Skeleton } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { IntegrationStatus } from "@/lib/types";
import { DriverPreference } from "./driver-preference";
import { DriverStatus } from "./driver-status";
import { GrokApiSettings } from "./grok-api-settings";
import { ReachSettings, SetupGuide } from "./reach-settings";
import { RoutineSettings } from "./routine-settings";

function IntegrationsSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading integrations">
      <Panel padded={false}>
        <div className="space-y-2.5 px-5 py-5">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div className="grid gap-px border-t border-line sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 px-5 py-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </Panel>
      {[5, 6].map((rows) => (
        <div key={rows} className="space-y-3">
          <Skeleton className="h-4 w-40" />
          <Panel>
            <LoadingBlock rows={rows} />
          </Panel>
        </div>
      ))}
    </div>
  );
}

/**
 * Integrations reads top-down: what is running the bots right now and why, the preference that decides it (right
 * under the read-out it controls), then the setup of the two drivers it can use (Grok API, Grok Bot routines) and
 * the address Grok Bot calls back on. The setup guide sits beside it on wide screens.
 */
export function IntegrationsTab() {
  const { refreshMeta } = usePortal();
  const { data, error, loading, refresh, setData } = useApi(() => employeeApi.integrations(), { topics: ["admin"] });

  /** after every save: show the returned status at once, then re-read it and the app-wide AI mode chip */
  const onSaved = useCallback(
    (next: IntegrationStatus) => {
      setData(next);
      refreshMeta();
      void refresh();
    },
    [setData, refreshMeta, refresh],
  );

  const onTested = useCallback(() => {
    refreshMeta();
    void refresh();
  }, [refreshMeta, refresh]);

  if (loading && !data) return <IntegrationsSkeleton />;
  if (error && !data) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!data) return null;

  return (
    <div className="grid items-start gap-x-10 gap-y-10 @5xl:grid-cols-[minmax(0,1fr)_17rem] @7xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="@container min-w-0 space-y-8">
        <DriverStatus status={data} />
        <DriverPreference status={data} onSaved={onSaved} />
        <GrokApiSettings status={data} onSaved={onSaved} onTested={onTested} />
        <RoutineSettings status={data} onSaved={onSaved} onTested={onTested} />
        <ReachSettings status={data} onSaved={onSaved} />
      </div>
      <aside aria-label="Setup guide" className="min-w-0 @5xl:sticky @5xl:top-6">
        <SetupGuide status={data} />
      </aside>
    </div>
  );
}
