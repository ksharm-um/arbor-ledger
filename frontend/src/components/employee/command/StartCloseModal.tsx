"use client";

import { useMemo, useState } from "react";
import { CalendarCheck } from "lucide-react";
import { Button, Callout, ErrorState, Field, KeyValue, LinkButton, LoadingBlock, Modal, Select } from "@/components/ui";
import { StatusChip, statusInfo } from "@/components/domain";
import { usePortal } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { periodLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Driver, PortfolioRow } from "@/lib/types";
import { clientHref, useStartClose } from "./helpers";

/**
 * Who runs the close, in the words of the AI mode that is on: the portal never says a Grok Bot routine does work the
 * in-app runner or the Simulation does.
 */
const CLOSE_RUNNER: Record<Driver, string> = {
  native: "Arbor Ledger sends the month-end close webhook to the Grok Bot routine.",
  api: "Arbor Ledger starts the close in the app, and each bot runs as a Grok Bot agent on the Grok API.",
  sim: "Arbor Ledger starts the close in the app, and the Simulation plays the bots.",
};

/**
 * "Start month-end close": pick a client, confirm the period, fire the close routine. Every way of starting a close
 * opens this dialog, so a close never starts on a single click: the page header (the first client whose period is
 * open is picked) and a client's own "Start close" (`defaultClientId`).
 * The period always comes from the selected portfolio row (`close_period`). A page without portfolio rows leaves
 * `portfolio` out and the dialog loads the client list itself.
 */
export function StartCloseModal({
  open,
  onClose,
  portfolio,
  defaultClientId = null,
}: {
  open: boolean;
  onClose: () => void;
  portfolio?: PortfolioRow[];
  /** the client to pick when the dialog opens */
  defaultClientId?: string | null;
}) {
  // The dialog mounts when it opens, so the picked client resets every time.
  if (!open) return null;
  return <StartCloseDialog onClose={onClose} portfolio={portfolio} defaultClientId={defaultClientId} />;
}

function StartCloseDialog({
  onClose,
  portfolio,
  defaultClientId,
}: {
  onClose: () => void;
  portfolio?: PortfolioRow[];
  defaultClientId: string | null;
}) {
  const { start, busy } = useStartClose();
  const { meta } = usePortal();
  const runner = CLOSE_RUNNER[meta.ai.driver] ?? CLOSE_RUNNER.sim;
  const clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0, enabled: !portfolio });
  const rows = useMemo(() => portfolio ?? clients.data ?? [], [portfolio, clients.data]);
  const [picked, setPicked] = useState<string | null>(defaultClientId);

  // default to the first client whose period is still open
  const fallback = useMemo(
    () => rows.find((row) => row.close_status === "open")?.client.id ?? rows[0]?.client.id ?? "",
    [rows],
  );
  const selectedId = picked && rows.some((row) => row.client.id === picked) ? picked : fallback;
  const row = rows.find((r) => r.client.id === selectedId) ?? null;
  const canStart = !!row && row.close_status === "open";
  const loading = !portfolio && clients.loading && !clients.data;
  const failed = !portfolio && !!clients.error && !clients.data;

  const confirm = async () => {
    if (!row || !canStart) return;
    const workflow = await start(row.client.id, row.close_period, row.client.name);
    if (workflow) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title="Start month-end close"
      description="Kicks off the close routine. The bots reconcile, propose adjustments and prepare the package; you sign off."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button icon={<CalendarCheck />} loading={busy} disabled={!canStart} onClick={() => void confirm()}>
            {row ? `Start ${periodLabel(row.close_period)} close` : "Start close"}
          </Button>
        </>
      }
    >
      {loading ? (
        <LoadingBlock rows={3} />
      ) : failed ? (
        <ErrorState error={clients.error} onRetry={() => void clients.refresh()} title="Clients did not load" />
      ) : rows.length === 0 ? (
        <Callout tone="info" title="No clients yet">
          There are no clients in the portfolio to close.
        </Callout>
      ) : (
        <div className="space-y-5">
          <Field label="Client" hint="The close runs for one client and one period at a time.">
            <Select value={selectedId} onChange={(event) => setPicked(event.target.value)} disabled={busy} data-autofocus="">
              {rows.map((r) => (
                <option key={r.client.id} value={r.client.id}>
                  {r.client.name} · {periodLabel(r.close_period)} · {statusInfo("close", r.close_status).label}
                </option>
              ))}
            </Select>
          </Field>

          {row ? (
            <div className="rounded-[var(--r-ctl)] border border-line bg-well px-4 py-3.5">
              <KeyValue
                columns={2}
                items={[
                  { label: "Period to close", value: <span className="font-medium">{periodLabel(row.close_period)}</span> },
                  { label: "Close status", value: <StatusChip kind="close" status={row.close_status} /> },
                  { label: "Open workflows", value: <span className="font-mono tabular-nums">{row.open_workflows}</span> },
                  { label: "Waiting on client", value: <span className="font-mono tabular-nums">{row.waiting_on_client}</span> },
                ]}
              />
            </div>
          ) : null}

          {row && canStart ? (
            <div>
              <p className="ui-label">What happens next</p>
              <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-ink-2">
                {runner} Chief of Staff Bot plans the work, Accounting Bot reconciles the bank feed and proposes adjusting
                entries, and the Controller Bot prepares a decision package. Nothing posts and the period does not lock
                until you sign off.
              </p>
            </div>
          ) : null}

          {row && !canStart ? (
            <Callout
              tone="warning"
              title={`${periodLabel(row.close_period)} is ${statusInfo("close", row.close_status).label.toLowerCase()} for this client`}
              action={
                <LinkButton size="sm" variant="secondary" href={`${clientHref(row.client.id)}#workflows`} onClick={onClose}>
                  View client workflows
                </LinkButton>
              }
            >
              A close can only be started while the period is open. Pick another client, or open this client to follow
              the close that already exists.
            </Callout>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
