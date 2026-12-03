"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, RotateCcw } from "lucide-react";
import { StatusText } from "@/components/domain";
import { PauseAllButton, PausedBanner } from "@/components/employee/workforce/emergency-control";
import { Panel, Section } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { Button, ConfirmDialog, CopyButton, ErrorState, LinkButton, LoadingBlock } from "@/components/ui";
import { employeeApi, workbookUrl } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { MonoValue, SettingRow, useConfirmedAction } from "./shared";

function ResetRow() {
  const confirmed = useConfirmedAction();
  const { user, refreshMeta, switchUser } = usePortal();
  const [open, setOpen] = useState(false);

  return (
    <SettingRow label="Reset demo data" description="Start the walkthrough again from a clean, known state.">
      <p className="max-w-xl text-[0.8125rem] leading-5 text-ink-2">
        Restores the fictional dataset and writes a fresh workbook. Workflows, approvals and learned rules created in this session
        are removed, in both portals.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="secondary" icon={<RotateCcw />} onClick={() => setOpen(true)}>
          Reset demo data
        </Button>
      </div>

      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        title="Reset demo data?"
        description="Restores the fictional dataset. All workflows, approvals and learned rules from this session are removed."
        confirmLabel="Reset demo data"
        onConfirm={async () => {
          await confirmed(() => employeeApi.resetDemo(), "Demo data restored");
          // No reload (the toast stays): the shell re-reads the AI mode and the pause, and signing in again as the same
          // person tells every data view on the page to read the restored dataset, as the live update does.
          refreshMeta();
          void switchUser(user.id).catch(() => {
            /* the views still refresh on the live update the reset sends */
          });
        }}
      />
    </SettingRow>
  );
}

/**
 * The workbook by its file name, with the download. Where it sits on the server is developer detail: it stays one
 * click away, behind "Show server path", with its copy button.
 */
function Workbook({ path }: { path: string }) {
  const [showPath, setShowPath] = useState(false);
  const pathId = useId();
  const fileName = path.split(/[\\/]/).filter(Boolean).pop() ?? path;

  return (
    <div>
      <p className="flex min-w-0 items-center gap-2 text-[0.8125rem] leading-5 text-ink">
        <FileSpreadsheet className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 truncate font-mono text-xs tracking-[-0.01em]">{fileName}</span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <LinkButton href={workbookUrl()} download variant="secondary" icon={<Download />}>
          Download the Excel workbook
        </LinkButton>
        <Button
          variant="ghost"
          aria-expanded={showPath}
          aria-controls={pathId}
          iconRight={<ChevronDown className={cn("transition-transform", showPath && "rotate-180")} />}
          onClick={() => setShowPath((shown) => !shown)}
        >
          {showPath ? "Hide server path" : "Show server path"}
        </Button>
      </div>
      <div id={pathId} hidden={!showPath} className="mt-3">
        <p className="ui-label mb-1.5">Workbook path on the server</p>
        <MonoValue value={path} actions={<CopyButton value={path} aria-label="Copy workbook path" />} />
      </div>
    </div>
  );
}

/** Demo data (reset and the workbook behind it) and the emergency pause, the same control AI Workforce offers. */
export function DemoControlsTab() {
  const { refreshMeta } = usePortal();
  const { data, error, loading, refresh } = useApi(() => employeeApi.integrations(), { topics: ["admin", "bots"] });
  const pauseRef = useRef<HTMLDivElement>(null);
  /** set by our own pause / resume, so focus follows only an action taken here (not a change made elsewhere) */
  const moveFocus = useRef(false);
  const paused = data?.system_paused;

  /** after a pause or a resume: the shell bar and page header read meta, this tab reads the integration status */
  const onPauseChanged = async () => {
    moveFocus.current = true;
    refreshMeta();
    await refresh();
  };

  // The button that was used is replaced (Pause all bots by the paused panel, Resume all by the button again), so
  // keyboard focus moves to the control that took its place instead of falling back to the page.
  useEffect(() => {
    if (!moveFocus.current || paused === undefined) return;
    moveFocus.current = false;
    pauseRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [paused]);

  return (
    <div className="space-y-8">
      <Section title="Demo data" description="The walkthrough runs on a fictional dataset. Nothing here moves real money.">
        <Panel padded={false} className="divide-y divide-line">
          <ResetRow />
          <SettingRow
            label="Excel workbook"
            description="The workbook is the single source of truth - open it in Excel to see every sheet, including the general ledger."
          >
            {loading && !data ? (
              <LoadingBlock rows={2} />
            ) : error && !data ? (
              <ErrorState error={error} onRetry={() => void refresh()} />
            ) : data ? (
              <Workbook path={data.workbook_path} />
            ) : null}
          </SettingRow>
        </Panel>
      </Section>

      <Section
        title="Emergency pause"
        description="Stops every bot from starting new work, across all clients. Work already waiting on a person is not affected."
      >
        {loading && !data ? (
          <Panel>
            <LoadingBlock rows={1} />
          </Panel>
        ) : error && !data ? (
          <ErrorState error={error} onRetry={() => void refresh()} />
        ) : data ? (
          <div ref={pauseRef}>
            {data.system_paused ? (
              // while the pause is on: the danger panel with Resume all, as on AI Workforce
              <PausedBanner onChanged={onPauseChanged} />
            ) : (
              <Panel className="@container">
                <div className="flex flex-col gap-x-8 gap-y-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
                  <div className="min-w-0 max-w-3xl">
                    <StatusText tone="emerald" className="font-medium text-ink">
                      Bots running
                    </StatusText>
                    <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
                      They pick up new tasks as they arrive. Pausing stops all seven at once: nothing new starts until you resume,
                      and work in flight stops at the next tool call. You confirm first.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <PauseAllButton onChanged={onPauseChanged} />
                  </div>
                </div>
              </Panel>
            )}
          </div>
        ) : null}
      </Section>
    </div>
  );
}
