"use client";

import { useId, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Send, Unplug, Webhook } from "lucide-react";
import { StatusText } from "@/components/domain";
import { EmptyLine, Panel, Section } from "@/components/fx";
import { useToast } from "@/components/providers/portal";
import { Button, ConfirmDialog, CopyButton, IconButton, Input } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { dateTime, timeAgo } from "@/lib/format";
import type { IntegrationStatus, RoutineConfig, TestResult } from "@/lib/types";
import {
  MonoValue,
  PanelSubhead,
  SaveButton,
  SecretInput,
  SettingRow,
  TestResultLine,
  describedBy,
  isHttpsUrl,
  routineName,
  useConfirmedAction,
  useIntegrationSave,
} from "./shared";

/** the range the server accepts for the Grok Bot timeout (`native_timeout_seconds`) */
const TIMEOUT_MIN = 5;
const TIMEOUT_MAX = 3600;

/** A failed test webhook in plain words: nothing answered, the key was refused, or the routine said no. */
function explainFailure(result: TestResult, routine: RoutineConfig): string | undefined {
  if (result.ok) return undefined;
  const host = routine.webhook_url_set ? (routine.webhook_host ?? "the saved URL") : null;
  if (result.status_code === null || result.status_code === undefined) {
    return host
      ? `Nothing answered at ${host}. Check the address, and that this server can reach it.`
      : "The in-app runner did not answer. Check that the backend is running on its local port.";
  }
  if (result.status_code === 401 || result.status_code === 403) {
    return host ? `The routine at ${host} refused the request. Check the routine key.` : "The in-app runner refused the request.";
  }
  return `${host ? `The routine at ${host}` : "The in-app runner"} answered with HTTP ${result.status_code}, so no run was started.`;
}

/** Where the last webhook to this routine went, in words. */
function DeliveryLine({ routine }: { routine: RoutineConfig }) {
  const delivered = routine.last_status !== null && routine.last_status !== undefined;
  const deliveredOk = delivered && (routine.last_status as number) >= 200 && (routine.last_status as number) < 300;
  if (delivered) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-xs leading-5 text-ink-3">
        <span>Last delivery</span>
        <StatusText tone={deliveredOk ? "emerald" : "rose"} className="text-xs font-medium">
          HTTP {routine.last_status}
        </StatusText>
        {routine.last_at ? (
          <time dateTime={routine.last_at} title={dateTime(routine.last_at)}>
            {timeAgo(routine.last_at)}
          </time>
        ) : null}
      </p>
    );
  }
  if (routine.last_at) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-xs leading-5 text-ink-3">
        <span>Last attempt</span>
        <StatusText tone="rose" className="text-xs font-medium">
          No response
        </StatusText>
        <time dateTime={routine.last_at} title={dateTime(routine.last_at)}>
          {timeAgo(routine.last_at)}
        </time>
      </p>
    );
  }
  return <p className="text-xs leading-5 text-ink-3">No webhook has been delivered to this routine yet.</p>;
}

function RoutineBlock({
  routine,
  onSaved,
  onTested,
}: {
  routine: RoutineConfig;
  onSaved: (next: IntegrationStatus) => void;
  onTested: () => void;
}) {
  const { toast } = useToast();
  const { busy, isBusy, save, run } = useIntegrationSave(onSaved);
  const confirmed = useConfirmedAction();
  const urlId = useId();
  const keyId = useId();
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [disconnecting, setDisconnecting] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);

  const { name, flow } = routineName(routine);
  const nextUrl = url.trim();
  const nextKey = secret.trim();
  // the server only takes https, so http:// is caught here, before Save, with the same words
  const urlError = nextUrl && !isHttpsUrl(nextUrl) ? "Paste the full https:// address shown as \"POST to\" on the routine." : null;
  const canSave = (nextUrl.length > 0 || nextKey.length > 0) && !urlError;
  const connected = routine.webhook_url_set;
  /** who answers a test: the routine in Grok Bot once its URL is saved, the in-app runner until then */
  const tester = connected ? "Grok Bot" : "the in-app runner";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || busy) return;
    // only the fields that were typed: an empty string means "clear" on the server (see Disconnect)
    const patch: { key: RoutineConfig["key"]; webhook_url?: string; webhook_key?: string } = { key: routine.key };
    if (nextUrl) patch.webhook_url = nextUrl;
    if (nextKey) patch.webhook_key = nextKey;
    const next = await save({ routines: [patch] }, `${name} routine saved`, "save");
    if (next) {
      setUrl("");
      setSecret("");
      setTest(null);
    }
  };

  const sendTest = () =>
    run(() => employeeApi.testWebhook(routine.key), {
      key: "test",
      error: "The test webhook could not be sent",
      onSuccess: (result) => {
        setTest(result);
        // the toast says what the inline result says: the same routine name and the same actor
        toast(
          result.ok
            ? { title: `${name}: ${tester} accepted the test webhook`, tone: "success" }
            : { title: `${name}: the test webhook failed`, description: result.detail, tone: "error" },
        );
        onTested();
      },
    });

  return (
    // named by the routine alone ("Bill to Pay routine"): the flow in the label is written with ASCII arrows
    <section aria-label={`${name} routine`} className="border-t border-line first:border-t-0">
      <PanelSubhead
        title={
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span>{name}</span>
            <span className="font-mono text-[0.6875rem] font-normal tracking-[-0.01em] text-ink-3">{routine.key}</span>
          </span>
        }
        meta={flow}
        aside={
          <>
            <StatusText
              tone={connected ? "emerald" : "slate"}
              title={connected ? "Host of the saved routine webhook URL" : undefined}
              className="text-xs"
            >
              {connected ? (routine.webhook_host ?? "Connected") : "Not connected"}
            </StatusText>
            <span className="inline-flex items-center gap-1.5 text-xs leading-5 text-ink-3">
              <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {routine.key_set ? "Key set" : "No key"}
            </span>
          </>
        }
      />

      <form onSubmit={submit} autoComplete="off">
        <SettingRow
          className="border-t border-line"
          label="Webhook"
          description={"Paste the “POST to” URL and the key shown on the routine in Grok Bot. The key goes out as the bearer token with every webhook."}
        >
          <div className="grid gap-3">
            <div className="min-w-0">
              <label htmlFor={urlId} className="ui-label mb-1.5 block">
                POST to<span className="sr-only"> (routine webhook URL)</span>
              </label>
              <Input
                id={urlId}
                type="url"
                inputMode="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={connected ? `Saved (${routine.webhook_host ?? "hidden"}). Paste a new URL to replace it` : "https://..."}
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                aria-invalid={urlError ? true : undefined}
                aria-describedby={urlError ? `${urlId}-error` : undefined}
                className="font-mono text-[0.8125rem] tracking-[-0.01em]"
              />
              {urlError ? (
                <p id={`${urlId}-error`} role="alert" className="mt-1.5 text-xs leading-4 text-danger-fg">
                  {urlError}
                </p>
              ) : null}
            </div>
            <div className="min-w-0">
              <label htmlFor={keyId} className="ui-label mb-1.5 block">
                Key
              </label>
              <SecretInput
                id={keyId}
                what="routine key"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={routine.key_set ? "Saved. Enter to replace" : "Routine key"}
                autoComplete="new-password"
                spellCheck={false}
                disabled={busy}
                className="max-w-xs"
              />
            </div>
          </div>
        </SettingRow>

        <div className="border-t border-line px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <SaveButton dirty={canSave} loading={isBusy("save")} disabled={busy} />
            <Button variant="secondary" icon={<Send />} loading={isBusy("test")} disabled={busy} onClick={() => void sendTest()}>
              Send test webhook
            </Button>
            {connected || routine.key_set ? (
              <Button variant="ghost" icon={<Unplug />} disabled={busy} onClick={() => setDisconnecting(true)}>
                Disconnect
              </Button>
            ) : null}
            <div className="min-w-0 sm:ml-auto">
              <DeliveryLine routine={routine} />
            </div>
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-3">
            {connected ? (
              <>
                The test posts a ping to the routine at{" "}
                <span className="font-mono tracking-[-0.01em] text-ink-2">{routine.webhook_host ?? "its saved URL"}</span>; no work
                is started.
              </>
            ) : (
              "With no URL saved, the test pings the in-app runner instead, so you can check the loop before Grok Bot is connected."
            )}
          </p>
          {test ? (
            <TestResultLine
              className="mt-3 border-t border-line pt-3"
              result={test}
              okTitle={connected ? "Grok Bot accepted the test webhook" : "The in-app runner accepted the test webhook"}
              failTitle="The test webhook failed"
              explanation={explainFailure(test, routine)}
              onDismiss={() => setTest(null)}
            />
          ) : null}
        </div>
      </form>

      <ConfirmDialog
        open={disconnecting}
        onClose={() => setDisconnecting(false)}
        tone="danger"
        title={`Disconnect the ${name} routine?`}
        description="The saved webhook URL and key are removed. New work for this routine is picked up by the Grok API or the Simulation instead."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          const next = await confirmed(
            () => employeeApi.updateIntegrations({ routines: [{ key: routine.key, webhook_url: "", webhook_key: "" }] }),
            `${name} routine disconnected`,
          );
          setTest(null);
          onSaved(next);
        }}
      />
    </section>
  );
}

/** The URLs this app exposes for the bots to call back, the same for both routines. */
function CallbackUrls({ status }: { status: IntegrationStatus }) {
  const [revealed, setRevealed] = useState(false);
  // the brief lives next to the tool endpoint: {base}/api/bot/workflows/{workflow_id}/brief
  const base = status.tools_url.replace(/\/api\/bot\/tools\/?$/, "");
  const briefUrl = `${base}/api/bot/workflows/{workflow_id}/brief`;
  // each copy button says what it copies: several sit in one list, and "Copy to clipboard" would not tell them apart
  const url = (href: string, name: string) => <MonoValue value={href} actions={<CopyButton value={href} aria-label={`Copy ${name}`} />} />;

  return (
    <section aria-label="What Grok Bot calls back" className="border-t border-line">
      <PanelSubhead
        title="What Grok Bot calls back"
        meta="Both routines get these in every webhook. Each call back carries the bot token."
      />
      <div className="divide-y divide-line border-t border-line">
        <SettingRow label="Brief URL" description="The bot reads the next step of a workflow here.">
          {url(briefUrl, "brief URL")}
        </SettingRow>
        <SettingRow label="Tools URL (HTTP)" description="The bot calls one controlled tool per request, at this URL plus the tool name.">
          {url(status.tools_url, "tools URL")}
        </SettingRow>
        <SettingRow label="MCP server URL" description="The same tools for bots that speak MCP.">
          {url(status.mcp_url, "MCP server URL")}
        </SettingRow>
        <SettingRow label="Bot token (Authorization: Bearer)" description="Sent with every call back. Bots without it are refused.">
          <MonoValue
            value={status.bot_token ? (revealed ? status.bot_token : status.bot_token_preview) : "Configured on Vercel"}
            actions={status.bot_token ? (
              <>
                <IconButton
                  size="sm"
                  label={revealed ? "Hide bot token" : "Reveal bot token"}
                  icon={revealed ? <EyeOff /> : <Eye />}
                  aria-pressed={revealed}
                  onClick={() => setRevealed((v) => !v)}
                />
                <CopyButton value={status.bot_token} aria-label="Copy bot token" />
              </>
            ) : undefined}
          />
        </SettingRow>
        <SettingRow label="Local runner URL" description="The in-app runner takes the same webhook when no routine is connected.">
          {url(status.local_runner_url, "local runner URL")}
        </SettingRow>
      </div>
    </section>
  );
}

function TimeoutForm({ status, onSaved }: { status: IntegrationStatus; onSaved: (next: IntegrationStatus) => void }) {
  const { busy, save } = useIntegrationSave(onSaved);
  const inputId = useId();
  const saved = status.grokbot.native_timeout_seconds;
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(saved);
  const seconds = Number(text);
  const valid = text.trim() !== "" && Number.isInteger(seconds) && seconds >= TIMEOUT_MIN && seconds <= TIMEOUT_MAX;
  const changed = valid && seconds !== saved;
  const error = draft !== null && !valid ? `Enter a whole number of seconds between ${TIMEOUT_MIN} and ${TIMEOUT_MAX.toLocaleString("en-US")}.` : null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!changed || busy) return;
    const next = await save({ native_timeout_seconds: seconds }, `Grok Bot timeout set to ${seconds} seconds`);
    if (next) setDraft(null);
  };

  return (
    <form onSubmit={submit} className="border-t border-line">
      <SettingRow
        label={
          <>
            Grok Bot timeout<span className="sr-only"> (seconds)</span>
          </>
        }
        control={inputId}
        description="If Grok Bot does not act within this window, the Grok API (or the Simulation) takes the step over, so work never stalls."
        error={error}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <Input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={TIMEOUT_MIN}
              max={TIMEOUT_MAX}
              step={1}
              value={text}
              onChange={(e) => setDraft(e.target.value)}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(inputId, true, error)}
              className="w-28 font-mono tabular-nums"
            />
            <span className="text-[0.8125rem] text-ink-3">seconds</span>
          </div>
          <SaveButton dirty={changed} loading={busy} />
        </div>
      </SettingRow>
    </form>
  );
}

/** Both Grok Bot routines with their webhook, key and test; the call-back URLs they share; the Grok Bot timeout. */
export function RoutineSettings({
  status,
  onSaved,
  onTested,
}: {
  status: IntegrationStatus;
  onSaved: (next: IntegrationStatus) => void;
  onTested: () => void;
}) {
  const routines = status.grokbot.routines;
  const connected = routines.filter((r) => r.webhook_url_set).length;
  return (
    <Section
      title="Grok Bot routines"
      description="Arbor Ledger POSTs to a routine's webhook when a workflow starts or a human decides. The bot then works the brief with the tools below."
      action={
        <StatusText tone={connected > 0 ? "emerald" : "slate"}>
          {connected} of {routines.length} connected
        </StatusText>
      }
    >
      <Panel padded={false} className="overflow-hidden">
        {routines.length === 0 ? (
          <div className="px-4 py-3 sm:px-5">
            <EmptyLine icon={<Webhook />}>
              <span className="font-medium text-ink-2">No routines defined.</span> The backend did not report any webhook routines.
            </EmptyLine>
          </div>
        ) : (
          routines.map((routine) => <RoutineBlock key={routine.key} routine={routine} onSaved={onSaved} onTested={onTested} />)
        )}
        <CallbackUrls status={status} />
        <TimeoutForm status={status} onSaved={onSaved} />
      </Panel>
    </Section>
  );
}
