"use client";

import { useState, type ReactNode } from "react";
import { CreditCard, FileText, Info, Landmark, Plug, PlugZap, RefreshCw, Store, Unplug, Users } from "lucide-react";
import { Button, Card, ConfirmDialog, EmptyState, type Tone } from "@/components/ui";
import { DotMeter, Section, type MeterTone } from "@/components/fx";
import { StatusChip, StatusText, statusInfo } from "@/components/domain";
import { usePortal, useToast } from "@/components/providers/portal";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { dateTime, timeAgo } from "@/lib/format";
import type { Connection, SetupStep } from "@/lib/types";

const KIND: Record<Connection["kind"], { label: string; icon: ReactNode; feeds: string }> = {
  bank: { label: "Bank account", icon: <Landmark />, feeds: "Deposits and payments flow into your books every day." },
  card: { label: "Credit card", icon: <CreditCard />, feeds: "Card purchases are categorized as they post." },
  payroll: { label: "Payroll", icon: <Users />, feeds: "Each pay run is recorded with wages and taxes split out." },
  pos: { label: "Point of sale", icon: <Store />, feeds: "Daily sales totals are matched to your bank deposits." },
  billing: { label: "Invoicing", icon: <FileText />, feeds: "Customer invoices and payments keep what you are owed current." },
};

const FALLBACK_KIND = { label: "Account", icon: <Plug />, feeds: "Activity flows into your books." };

/** The shared status tones as meter tones, so the summary dots never disagree with the words in the rows. */
const METER_TONE: Partial<Record<Tone, MeterTone>> = { emerald: "ok", blue: "info", amber: "warn", rose: "danger", teal: "accent" };

/**
 * A connection's status as the rest of the product shows it (StatusChip): flowing is ok, a broken connection is the
 * client's move (info), switched off is neutral.
 */
function connectionStatus(status: Connection["status"]): { tone: Tone; meter: MeterTone; word: string } {
  const { tone, label } = statusInfo("connection", status, "client");
  return { tone, meter: METER_TONE[tone] ?? "muted", word: label.toLowerCase() };
}

export function AccountsTab({
  connections,
  setup,
  onChanged,
}: {
  connections: Connection[];
  setup: SetupStep[];
  onChanged: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { refreshSession } = usePortal();
  const { busy, run, isBusy } = useAction();
  const [disconnectTarget, setDisconnectTarget] = useState<Connection | null>(null);

  const connected = connections.filter((c) => c.status === "connected").length;
  const attention = connections.filter((c) => c.status === "needs_attention");

  const sync = async (connection: Connection) => {
    const result = await run(() => clientApi.syncAccount(connection.id), {
      key: `${connection.id}:sync`,
      error: `Could not sync ${connection.provider}`,
    });
    if (!result) return;
    const count = result.new_transactions;
    toast(
      count > 0
        ? {
            title: `Pulled ${count} new transaction${count === 1 ? "" : "s"}`,
            description: `From ${connection.provider}. They are on their way into your books.`,
            tone: "success",
          }
        : { title: "Already up to date", description: `Nothing new from ${connection.provider}.`, tone: "info" },
    );
    await onChanged();
  };

  const connect = async (connection: Connection) => {
    const wasAttention = connection.status === "needs_attention";
    const result = await run(() => clientApi.connectAccount(connection.id), {
      key: `${connection.id}:connect`,
      success: `${connection.provider} ${wasAttention ? "reconnected" : "connected"}`,
      error: `Could not connect ${connection.provider}`,
    });
    if (!result) return;
    // Tick the matching onboarding step ("Connect billing system") if it is still open.
    const step = setup.find((s) => !s.done && /connect/i.test(s.key) && s.key.toLowerCase().includes(connection.kind));
    if (step) {
      try {
        await clientApi.completeSetupStep(step.key);
      } catch {
        // the connection itself succeeded; the checklist catches up on the next refresh
      }
    }
    await Promise.all([onChanged(), refreshSession().catch(() => undefined)]);
  };

  const disconnect = async (connection: Connection) => {
    try {
      await clientApi.disconnectAccount(connection.id);
    } catch (err) {
      toast({
        title: `Could not disconnect ${connection.provider}`,
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
      throw err; // keeps the dialog open with the message
    }
    toast({ title: `${connection.provider} disconnected`, description: "You can reconnect it at any time.", tone: "success" });
    await onChanged();
  };

  if (connections.length === 0) {
    return (
      <EmptyState
        icon={<Plug />}
        title="No accounts linked yet"
        description="Your controller sets up the first connections during onboarding. Send a message if you would like to add one."
        className="rounded-[var(--r-card)] border border-dashed border-line-2"
      />
    );
  }

  const summary =
    attention.length > 0
      ? `${attention.map((c) => c.provider).join(", ")} ${attention.length === 1 ? "needs" : "need"} a quick reconnect.`
      : connected === connections.length
        ? "Everything is flowing into your books."
        : "Connect the rest so nothing has to be typed in by hand.";

  return (
    <div className="space-y-5">
      <Section
        title={`${connected} of ${connections.length} accounts connected`}
        description={summary}
        rule={false}
        contentClassName="pt-3"
        action={
          <DotMeter
            size="md"
            label={`${connected} of ${connections.length} accounts connected${attention.length > 0 ? `, ${attention.length} need${attention.length === 1 ? "s" : ""} attention` : ""}`}
            items={connections.map((c) => {
              const status = connectionStatus(c.status);
              return { tone: status.meter, label: `${c.provider}: ${status.word}` };
            })}
          />
        }
      >
        <Card padded={false} className="min-w-0 overflow-hidden">
          <ul className="divide-y divide-line">
            {connections.map((connection) => {
              const kind = KIND[connection.kind] ?? FALLBACK_KIND;
              const isConnected = connection.status === "connected";
              const needsAttention = connection.status === "needs_attention";
              // Every row sits on the plain surface. A broken connection is the client's move: the info marker says so
              // in words, and the one primary button in the list (Reconnect) carries the emphasis.
              return (
                <li
                  key={connection.id}
                  // phone: stacked · @2xl: details left, actions right · @4xl: one row of columns
                  className="grid gap-x-6 gap-y-3 px-4 py-4 sm:px-5 @2xl:grid-cols-[minmax(0,1fr)_auto] @4xl:grid-cols-[minmax(0,1fr)_9rem_8.5rem_15rem] @4xl:items-center"
                >
                  <div className="flex min-w-0 gap-3">
                    <span className="mt-0.5 flex shrink-0 text-ink-3 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]" aria-hidden="true">
                      {kind.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm leading-5">
                        <span className="truncate font-medium text-ink" title={connection.provider}>
                          {connection.provider}
                        </span>
                        <span className="text-[0.8125rem] text-ink-3">{kind.label}</span>
                      </p>
                      <p className="text-[0.8125rem] leading-5 text-ink-2">{connection.label}</p>
                      <p className="mt-0.5 text-xs leading-4 text-ink-3">{kind.feeds}</p>
                      {needsAttention ? (
                        <p className="mt-1 text-xs leading-4 text-ink-2">
                          New activity is not coming in until you reconnect.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Below the wide layout these two share one line; from @4xl they are columns of the row. */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-7 @2xl:col-start-1 @4xl:contents">
                    <div className="min-w-0">
                      {needsAttention ? (
                        <StatusText tone={connectionStatus(connection.status).tone}>Needs you: reconnect</StatusText>
                      ) : (
                        <StatusChip kind="connection" status={connection.status} />
                      )}
                    </div>
                    <p
                      className="text-xs leading-5 tabular-nums text-ink-3"
                      title={connection.last_sync ? dateTime(connection.last_sync) : undefined}
                    >
                      {connection.last_sync ? `Last synced ${timeAgo(connection.last_sync)}` : "Never synced"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pl-7 @2xl:col-start-2 @2xl:row-span-2 @2xl:row-start-1 @2xl:flex-nowrap @2xl:justify-end @2xl:self-center @2xl:pl-0 @4xl:col-start-auto @4xl:row-span-1 @4xl:row-start-auto">
                    {isConnected ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<RefreshCw />}
                        loading={isBusy(`${connection.id}:sync`)}
                        disabled={busy}
                        onClick={() => void sync(connection)}
                      >
                        Sync now
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        icon={<PlugZap />}
                        loading={isBusy(`${connection.id}:connect`)}
                        disabled={busy}
                        onClick={() => void connect(connection)}
                      >
                        {needsAttention ? "Reconnect" : "Connect"}
                      </Button>
                    )}
                    {connection.status !== "disconnected" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Unplug />}
                        disabled={busy}
                        onClick={() => setDisconnectTarget(connection)}
                      >
                        Disconnect
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </Section>

      <p className="flex items-start gap-2 text-xs leading-5 text-ink-3">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
        <span>
          <span className="font-medium text-ink-2">Connections are simulated in this demo.</span> No real bank, card, payroll or
          sales system is contacted and no sign-in details are collected. &quot;Sync now&quot; pulls sample activity so you can
          watch it move through your books.
        </span>
      </p>

      <ConfirmDialog
        open={disconnectTarget !== null}
        onClose={() => setDisconnectTarget(null)}
        tone="danger"
        title={disconnectTarget ? `Disconnect ${disconnectTarget.provider}?` : "Disconnect account"}
        description={
          disconnectTarget
            ? `New activity from ${disconnectTarget.label} stops coming in until you reconnect. Everything already in your books stays where it is.`
            : undefined
        }
        confirmLabel="Disconnect"
        cancelLabel="Keep connected"
        onConfirm={async () => {
          if (disconnectTarget) await disconnect(disconnectTarget);
        }}
      />
    </div>
  );
}
