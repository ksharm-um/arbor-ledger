"use client";

import { useState } from "react";
import { FileText, Inbox, ListTodo, Pause, Play, Wrench } from "lucide-react";
import {
  Button,
  CopyButton,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Markdown,
  Table,
  Tabs,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@/components/ui";
import { ActivityFeed, BotAvatar } from "@/components/domain";
import { useApi } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import type { Bot, BotDetail, Task } from "@/lib/types";
import { avatarState, BotStateText, type BotLiveState } from "./bot-state";
import { GuardrailText } from "./guardrail-text";
import { CodeText } from "./parts";
import { TaskTable, type PendingDecisions } from "./task-table";

type InspectTab = "template" | "tools" | "queue" | "recent" | "activity";

/** A bordered box for a table inside the drawer (the drawer itself is the surface). */
const TABLE_BOX = "overflow-hidden rounded-[var(--r-card)] border border-line bg-surface";

/**
 * Side panel for one bot: its template (the Grok Bot instruction), its tool scope, its queue, recent tasks
 * and its audit trail.
 */
export function BotInspector({
  bot,
  live,
  taskIndex,
  decisions,
  refreshKey,
  systemPaused,
  toggling,
  onClose,
  onToggle,
  onRedirect,
}: {
  /** the bot to inspect; null closes the panel */
  bot: Bot | null;
  /** what the bot is doing (the same reading as the fleet and the roster) */
  live: BotLiveState | null;
  /** the firm's task records by id, so a step queued behind an unfinished one gets no Redirect */
  taskIndex?: ReadonlyMap<string, Task>;
  /** the workflows a decision is pending on, so a step waiting on that decision gets no Redirect */
  decisions?: PendingDecisions;
  /** bump to refetch the detail after a mutation made elsewhere on the page */
  refreshKey: number;
  /** the emergency pause is on: single bots cannot be resumed until it is lifted */
  systemPaused: boolean;
  toggling: boolean;
  onClose: () => void;
  onToggle: (bot: Bot) => void;
  onRedirect: (task: Task) => void;
}) {
  return (
    <Drawer
      open={!!bot}
      onClose={onClose}
      width="xl"
      title={
        bot ? (
          <span className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="inline-flex shrink-0">
              <BotAvatar bot={bot.id} size="md" state={live ? avatarState(live) : undefined} />
            </span>
            <span className="min-w-0 truncate">
              <span className="sr-only">{bot.number} </span>
              {bot.name}
            </span>
          </span>
        ) : (
          "Bot"
        )
      }
      subtitle={bot ? bot.role : undefined}
      headerAction={bot && live ? <BotStateText live={live} /> : undefined}
      footer={
        bot ? (
          <>
            <Button
              variant="secondary"
              icon={bot.paused ? <Play /> : <Pause />}
              loading={toggling}
              disabled={systemPaused}
              title={systemPaused ? "The emergency pause is on. Use Resume all first." : undefined}
              onClick={() => onToggle(bot)}
              className="mr-auto"
            >
              {bot.paused ? `Resume ${bot.name}` : `Pause ${bot.name}`}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </>
        ) : undefined
      }
    >
      {bot ? (
        <InspectorBody
          key={bot.id}
          bot={bot}
          taskIndex={taskIndex}
          decisions={decisions}
          refreshKey={refreshKey}
          onRedirect={onRedirect}
        />
      ) : null}
    </Drawer>
  );
}

function InspectorBody({
  bot,
  taskIndex,
  decisions,
  refreshKey,
  onRedirect,
}: {
  bot: Bot;
  taskIndex?: ReadonlyMap<string, Task>;
  decisions?: PendingDecisions;
  refreshKey: number;
  onRedirect: (task: Task) => void;
}) {
  const [tab, setTab] = useState<InspectTab>("template");
  const { data, error, loading, refresh } = useApi<BotDetail>(() => employeeApi.bot(bot.id), {
    deps: [bot.id, refreshKey],
    topics: ["bots", "workflows", "activity"],
    pollMs: 5000,
  });

  return (
    <div className="space-y-5">
      {bot.description || bot.tagline ? (
        <div className="max-w-3xl space-y-1">
          {bot.description ? <p className="text-sm leading-6 text-ink-2">{bot.description}</p> : null}
          {bot.tagline ? <p className="text-[0.8125rem] leading-5 text-ink-3">{bot.tagline}</p> : null}
        </div>
      ) : null}

      <div>
        <Tabs
          label={`${bot.name} details`}
          value={tab}
          onChange={(id) => setTab(id as InspectTab)}
          tabs={[
            { id: "template", label: "Template" },
            { id: "tools", label: "Tools", count: data ? data.tools.length : null },
            { id: "queue", label: "Queue", count: data ? data.queue.length : null },
            { id: "recent", label: "Recent", count: data ? data.recent.length : null },
            { id: "activity", label: "Activity", count: data ? data.events.length : null },
          ]}
        />

        <div className="pt-4">
          {loading && !data ? (
            <LoadingBlock rows={8} />
          ) : error && !data ? (
            <ErrorState error={error} onRetry={refresh} />
          ) : data ? (
            <div role="tabpanel" aria-label={tab}>
              {tab === "template" ? <TemplatePanel detail={data} /> : null}
              {tab === "tools" ? <ToolsPanel detail={data} /> : null}
              {tab === "queue" ? <QueuePanel detail={data} index={taskIndex} decisions={decisions} onRedirect={onRedirect} /> : null}
              {tab === "recent" ? <RecentPanel detail={data} index={taskIndex} decisions={decisions} onRedirect={onRedirect} /> : null}
              {tab === "activity" ? (
                <ActivityFeed
                  events={data.events}
                  showClient
                  linkWorkflows="employee"
                  emptyText={`${data.bot.name} has not logged any activity yet.`}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TemplatePanel({ detail }: { detail: BotDetail }) {
  if (!detail.template.trim()) {
    return (
      <EmptyState
        icon={<FileText />}
        title="No template on file"
        description={`The control plane has no template for ${detail.bot.name}. Add its markdown file under bots/ and reload.`}
      />
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 text-[0.8125rem] leading-5 text-ink-3">
          This exact text is the Grok Bot instruction for this role.
        </p>
        <CopyButton value={detail.template} label="Copy template" />
      </div>
      <div
        className="max-h-[62vh] overflow-y-auto overscroll-contain rounded-[var(--r-card)] border border-line bg-surface px-5 py-4"
        tabIndex={0}
        role="region"
        aria-label={`${detail.bot.name} template`}
      >
        <Markdown text={detail.template} />
      </div>
    </div>
  );
}

function ToolsPanel({ detail }: { detail: BotDetail }) {
  if (detail.tools.length === 0) {
    return (
      <EmptyState
        icon={<Wrench />}
        title="No tools in scope"
        description={`${detail.bot.name} cannot call any controlled business function.`}
      />
    );
  }
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-[0.8125rem] leading-5 text-ink-3">
        {detail.bot.name} can call only these controlled functions. Every call is validated and executed by backend
        code; the guardrail column says who has to agree first.
      </p>
      <div className={TABLE_BOX}>
        <Table>
          <THead>
            <Tr>
              <Th>Tool</Th>
              <Th>What it does</Th>
              <Th>Guardrail</Th>
            </Tr>
          </THead>
          <TBody>
            {detail.tools.map((tool) => (
              <Tr key={tool.name}>
                <Td className="align-top">
                  <p className="whitespace-nowrap font-mono text-[0.8125rem] font-medium leading-5 text-ink">{tool.name}</p>
                  <p className="mt-0.5 whitespace-nowrap text-xs leading-4 text-ink-3">{tool.group}</p>
                </Td>
                <Td className="min-w-[14rem] align-top text-[0.8125rem] leading-5 text-ink-2">
                  <CodeText text={tool.description} />
                </Td>
                <Td className="min-w-[10rem] align-top">
                  <GuardrailText text={tool.guardrail} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  );
}

interface TaskPanelProps {
  detail: BotDetail;
  index?: ReadonlyMap<string, Task>;
  decisions?: PendingDecisions;
  onRedirect: (task: Task) => void;
}

function QueuePanel({ detail, index, decisions, onRedirect }: TaskPanelProps) {
  if (detail.queue.length === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="Queue is empty"
        description={`Nothing is queued or running for ${detail.bot.name} right now.`}
      />
    );
  }
  return (
    <div className={TABLE_BOX}>
      <TaskTable tasks={detail.queue} index={index} decisions={decisions} showBot={false} onRedirect={onRedirect} />
    </div>
  );
}

function RecentPanel({ detail, index, decisions, onRedirect }: TaskPanelProps) {
  if (detail.recent.length === 0) {
    return (
      <EmptyState
        icon={<ListTodo />}
        title="No finished tasks yet"
        description={`Tasks ${detail.bot.name} completes will be listed here with their result.`}
      />
    );
  }
  return (
    <div className={TABLE_BOX}>
      <TaskTable tasks={detail.recent} index={index} decisions={decisions} showBot={false} showResult onRedirect={onRedirect} />
    </div>
  );
}
