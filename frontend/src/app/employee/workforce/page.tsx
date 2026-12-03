"use client";

import { useMemo, useState } from "react";
import { Masthead, RevealGroup } from "@/components/fx";
import { ErrorState, Tabs } from "@/components/ui";
import { usePortal } from "@/components/providers/portal";
import { useAction, useApi } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import { isBotId } from "@/lib/bots";
import type { Bot, BotId, Task } from "@/lib/types";
import { BotInspector } from "@/components/employee/workforce/bot-inspector";
import { BotRoster } from "@/components/employee/workforce/bot-roster";
import { botLiveState, parkedTasks } from "@/components/employee/workforce/bot-state";
import { DriverStrip } from "@/components/employee/workforce/driver-strip";
import { PauseAllButton, PausedBanner } from "@/components/employee/workforce/emergency-control";
import { FleetSection } from "@/components/employee/workforce/fleet";
import { HandoffPanel } from "@/components/employee/workforce/handoff-panel";
import { RedirectModal } from "@/components/employee/workforce/redirect-modal";
import { TaskQueue } from "@/components/employee/workforce/task-queue";
import { pendingDecisionSet, taskIndex, type PendingDecisions } from "@/components/employee/workforce/task-table";
import { ToolRegistry } from "@/components/employee/workforce/tool-registry";
import { WebhookTable } from "@/components/employee/workforce/webhook-table";
import { sortBots, useHashTarget, writeHash } from "@/components/employee/workforce/util";

type WorkforceTab = "handoffs" | "tasks" | "webhooks" | "tools";
const TABS: WorkforceTab[] = ["handoffs", "tasks", "webhooks", "tools"];
const TAB_LABEL: Record<WorkforceTab, string> = {
  handoffs: "Handoff feed",
  tasks: "Task queue",
  webhooks: "Webhooks",
  tools: "Tool registry",
};

export default function WorkforcePage() {
  const { refreshMeta } = usePortal();

  const workforce = useApi(() => employeeApi.workforce(), { topics: ["bots", "workflows", "activity", "admin"], pollMs: 4000 });
  const handoffs = useApi(() => employeeApi.handoffs(60), { topics: ["activity", "workflows"] });
  const tasks = useApi(() => employeeApi.tasks(), { topics: ["workflows", "bots", "activity"] });
  const webhooks = useApi(() => employeeApi.webhooks(), { topics: ["workflows", "activity"] });
  const tools = useApi(() => employeeApi.tools(), { topics: ["admin"], pollMs: 0 });
  // the firm's pending decisions (the same list as the navigation's count): a step waiting on one is decided in its
  // workflow, and the control plane refuses to redirect it, so it gets no Redirect here
  const approvals = useApi(() => employeeApi.approvals("pending"), { topics: ["approvals", "workflows"] });

  const [tab, setTab] = useState<WorkforceTab>("handoffs");
  const [inspectId, setInspectId] = useState<BotId | null>(null);
  const [redirecting, setRedirecting] = useState<Task | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const toggle = useAction();

  // deep links: /employee/workforce#accounting opens that bot, #tasks / #webhooks / #tools select a tab
  useHashTarget((hash) => {
    if (isBotId(hash)) setInspectId(hash);
    else if ((TABS as string[]).includes(hash)) setTab(hash as WorkforceTab);
  });

  const view = workforce.data;
  const bots = view ? sortBots(view.bots) : [];
  const inspected = inspectId ? (bots.find((b) => b.id === inspectId) ?? null) : null;
  const parked = useMemo(() => parkedTasks(tasks.data), [tasks.data]);
  const tasksById = useMemo(() => taskIndex(tasks.data), [tasks.data]);
  // null while loading (a blocked step waits for it); left out if it failed (the control plane has the final say)
  const decisions = useMemo<PendingDecisions | undefined>(
    () => (approvals.data ? pendingDecisionSet(approvals.data) : approvals.error ? undefined : null),
    [approvals.data, approvals.error],
  );
  const systemPaused = view?.system_paused ?? false;
  const failed = Boolean(workforce.error && !view);

  const refreshBots = async () => {
    refreshMeta();
    setDetailVersion((n) => n + 1);
    await Promise.all([workforce.refresh(), tasks.refresh()]);
  };

  const toggleBot = (bot: Bot) => {
    void toggle.run(() => (bot.paused ? employeeApi.resumeBot(bot.id) : employeeApi.pauseBot(bot.id)), {
      key: bot.id,
      success: bot.paused ? `${bot.name} resumed` : `${bot.name} paused`,
      error: bot.paused ? `${bot.name} was not resumed` : `${bot.name} was not paused`,
      onSuccess: () => void refreshBots(),
    });
  };

  const selectTab = (id: string) => {
    setTab(id as WorkforceTab);
    writeHash(id === "handoffs" ? null : id);
  };

  const openInspector = (bot: Bot) => {
    setInspectId(bot.id);
    writeHash(bot.id);
  };

  const openById = (id: BotId) => {
    const bot = bots.find((b) => b.id === id);
    if (bot) openInspector(bot);
  };

  const closeInspector = () => {
    setInspectId(null);
    writeHash(tab === "handoffs" ? null : tab);
  };

  return (
    <div className="@container">
      <RevealGroup className="space-y-7 @3xl:space-y-8">
        <Masthead
          key="masthead"
          title="AI Workforce"
          subtitle="Seven Grok bots do the routine work and hand it on, stopping wherever a person has to decide."
          // the emergency pause: while it is on, the banner below takes its place with Resume all
          actions={view && !view.system_paused ? <PauseAllButton onChanged={refreshBots} /> : undefined}
        />

        {/* first thing under the header, so the pause is the first thing anyone sees, on a phone too */}
        {view?.system_paused ? <PausedBanner key="paused" onChanged={refreshBots} /> : null}

        {failed ? <ErrorState key="error" error={workforce.error} onRetry={workforce.refresh} /> : null}

        {failed ? null : (
          <FleetSection
            key="fleet"
            bots={bots}
            loaded={!!view}
            systemPaused={systemPaused}
            tasks={tasks.data}
            approvals={approvals.data}
            handoffs={handoffs.data}
            onOpen={openById}
            footer={view ? <DriverStrip ai={view.ai} /> : null}
          />
        )}

        {failed ? null : (
          <BotRoster
            key="roster"
            bots={bots}
            loaded={!!view}
            systemPaused={systemPaused}
            tasks={tasks.data}
            handoffs={handoffs.data}
            decisions={decisions}
            isToggling={(id) => toggle.isBusy(id)}
            anyToggling={toggle.busy}
            onToggle={toggleBot}
            onInspect={openInspector}
            onRedirect={setRedirecting}
          />
        )}

        <section key="coordination" aria-label="Coordination" className="space-y-4">
          <Tabs
            label="Coordination views"
            value={tab}
            onChange={selectTab}
            tabs={[
              { id: "handoffs", label: TAB_LABEL.handoffs },
              { id: "tasks", label: TAB_LABEL.tasks, count: tasks.data ? tasks.data.length : null },
              { id: "webhooks", label: TAB_LABEL.webhooks, count: webhooks.data ? webhooks.data.length : null },
              { id: "tools", label: TAB_LABEL.tools, count: tools.data ? tools.data.length : null },
            ]}
          />

          <div role="tabpanel" aria-label={TAB_LABEL[tab]}>
            {tab === "handoffs" ? (
              <HandoffPanel
                events={handoffs.data}
                loading={handoffs.loading}
                error={handoffs.error}
                refreshing={handoffs.refreshing}
                onRefresh={() => void handoffs.refresh()}
              />
            ) : null}
            {tab === "tasks" ? (
              <TaskQueue
                tasks={tasks.data}
                decisions={decisions}
                loading={tasks.loading}
                error={tasks.error}
                refreshing={tasks.refreshing}
                onRetry={() => void tasks.refresh()}
                onRedirect={setRedirecting}
              />
            ) : null}
            {tab === "webhooks" ? (
              <WebhookTable
                deliveries={webhooks.data}
                loading={webhooks.loading}
                error={webhooks.error}
                refreshing={webhooks.refreshing}
                onRetry={() => void webhooks.refresh()}
              />
            ) : null}
            {tab === "tools" ? (
              <ToolRegistry tools={tools.data} loading={tools.loading} error={tools.error} onRetry={() => void tools.refresh()} />
            ) : null}
          </div>
        </section>
      </RevealGroup>

      <BotInspector
        bot={inspected}
        live={inspected ? botLiveState(inspected, parked) : null}
        taskIndex={tasksById}
        decisions={decisions}
        refreshKey={detailVersion}
        systemPaused={systemPaused}
        toggling={inspected ? toggle.isBusy(inspected.id) : false}
        onClose={closeInspector}
        onToggle={toggleBot}
        onRedirect={setRedirecting}
      />

      <RedirectModal
        task={redirecting}
        bots={bots}
        tools={tools.data}
        onClose={() => setRedirecting(null)}
        onDone={() => {
          setDetailVersion((n) => n + 1);
          void Promise.all([tasks.refresh(), workforce.refresh(), handoffs.refresh(), approvals.refresh()]);
        }}
      />
    </div>
  );
}
