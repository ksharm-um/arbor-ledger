"use client";

import { useCallback } from "react";
import { Panel } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { DemoModeSwitch } from "@/components/shell/DemoModeSwitch";
import { Disclosure, ErrorState, LoadingBlock, Skeleton } from "@/components/ui";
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

  if (data.hosted_demo) {
    return (
      <div className="max-w-4xl space-y-3">
        <Panel>
          <h2 className="text-sm font-medium text-ink">Demo mode</h2>
          <DemoModeSwitch className="mt-1 max-w-xs px-1" />
        </Panel>
        <Panel>
          <h2 className="text-sm font-medium text-ink">Grok Bot routines</h2>
          <dl className="mt-2 divide-y divide-line text-sm">
            {data.grokbot.routines.map((routine) => (
              <div key={routine.key} className="flex items-center justify-between gap-4 py-2">
                <dt>{routine.label}</dt>
                <dd className="text-ink-2">{routine.webhook_url_set && routine.key_set ? "Connected" : "Live demo link required"}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-3">
      <DriverStatus status={data} />
      <Disclosure title="Workflow driver"><DriverPreference status={data} onSaved={onSaved} /></Disclosure>
      <Disclosure title="Grok Bot routines"><RoutineSettings status={data} onSaved={onSaved} onTested={onTested} /></Disclosure>
      <Disclosure title="Grok API"><GrokApiSettings status={data} onSaved={onSaved} onTested={onTested} /></Disclosure>
      <Disclosure title="Connection address"><ReachSettings status={data} onSaved={onSaved} /></Disclosure>
      <Disclosure title="Setup guide"><SetupGuide status={data} /></Disclosure>
    </div>
  );
}
