"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { StatusText } from "@/components/domain";
import { Panel, Section } from "@/components/fx";
import { Input, LinkButton } from "@/components/ui";
import { API_BASE } from "@/lib/api";
import type { IntegrationStatus } from "@/lib/types";
import { SaveButton, SettingRow, describedBy, isHttpUrl, useIntegrationSave } from "./shared";

function Mono({ children }: { children: ReactNode }) {
  return <code className="font-mono text-xs tracking-[-0.01em] text-ink-2">{children}</code>;
}

/**
 * The backend's own address on this Mac ("http://127.0.0.1:8000"): the origin of the local runner URL the backend
 * reports, which is built on the port it really listens on. Falls back to the address this browser calls.
 */
function localBase(status: IntegrationStatus): string {
  try {
    return new URL(status.local_runner_url).origin;
  } catch {
    return API_BASE;
  }
}

/** "http://127.0.0.1:8000" -> "127.0.0.1" */
function hostOf(base: string): string {
  try {
    return new URL(base).hostname;
  } catch {
    return base;
  }
}

/**
 * The address Grok Bot calls back on. Grok Bot runs the routines on this Mac and calls the backend at its local
 * address, so nothing has to be set; a public URL (a tunnel) is only for a bot that calls from another machine.
 */
export function ReachSettings({ status, onSaved }: { status: IntegrationStatus; onSaved: (next: IntegrationStatus) => void }) {
  const { busy, save } = useIntegrationSave(onSaved);
  const inputId = useId();
  const saved = status.public_base_url ?? "";
  const [draft, setDraft] = useState<string | null>(null);
  const local = localBase(status);

  const value = (draft ?? saved).trim().replace(/\/+$/, "");
  const error = draft !== null && value.length > 0 && !isHttpUrl(value) ? "Enter a full http:// or https:// URL" : null;
  const changed = draft !== null && value !== saved.replace(/\/+$/, "");
  const canSave = changed && !error;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || busy) return;
    const next = await save({ public_base_url: value }, value ? "Public base URL saved" : "Public base URL cleared");
    if (next) setDraft(null);
  };

  return (
    <Section
      title="How Grok Bot reaches Arbor Ledger"
      description="Grok Bot calls back into the control plane for its brief and for every tool. Bots only propose; the backend validates and executes."
      action={
        status.public_base_url ? (
          <StatusText tone="emerald">Public URL set</StatusText>
        ) : (
          // the supported local setup, not a warning: nobody has anything to do
          <StatusText tone="slate">Local ({hostOf(local)})</StatusText>
        )
      }
    >
      <Panel padded={false}>
        <form onSubmit={submit}>
          <SettingRow
            label="Public base URL"
            control={inputId}
            error={error}
            description={
              <>
                Optional. Leave it empty when Grok Bot runs the routines on this Mac: it calls the URLs above (<Mono>{local}</Mono>)
                directly. Set a public https URL (a tunnel) only when a bot has to call from another machine.
              </>
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={inputId}
                type="url"
                inputMode="url"
                value={draft ?? saved}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="https://your-tunnel.example.com"
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${describedBy(inputId, true, error)} ${inputId}-hint`}
                className="min-w-0 flex-[1_1_16rem] font-mono text-[0.8125rem] tracking-[-0.01em] @2xl:max-w-md"
              />
              <SaveButton dirty={canSave} loading={busy} />
            </div>
            <p id={`${inputId}-hint`} className="mt-2 text-xs leading-5 text-ink-3">
              Only for a bot on another machine: expose the backend with a tunnel, e.g. <Mono>cloudflared tunnel --url {local}</Mono>, and
              paste the https URL here.
            </p>
          </SettingRow>
        </form>
      </Panel>
    </Section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="group relative flex gap-3 pb-5 last:pb-0">
      {/* the rail between the numbers */}
      <span aria-hidden="true" className="absolute bottom-0 left-[0.6875rem] top-7 w-px bg-line group-last:hidden" />
      <span
        aria-hidden="true"
        className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface font-mono text-[0.6875rem] font-medium text-ink-2"
      >
        {n}
      </span>
      <div className="min-w-0 pt-0.5 text-[0.8125rem] leading-5 text-ink-3">
        <p className="font-medium text-ink">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </li>
  );
}

/**
 * The five steps to connect Grok Bot, kept beside the settings they refer to. Arbor Chief of Staff runs every stage on
 * this Mac (it is the one Bot that can reach the backend), acting as the bot each brief names.
 */
export function SetupGuide({ status }: { status?: IntegrationStatus }) {
  const local = status ? localBase(status) : API_BASE;
  return (
    <Section title="Setup guide" description="Connecting Grok Bot takes five steps.">
      <ol>
        <Step n={1} title="Create the bots">
          Create the seven bots in Grok Bot from the templates in <Mono>/bots</Mono> (one markdown file per bot). Paste each file as that
          bot&apos;s instructions.
        </Step>
        <Step n={2} title="Give Chief of Staff the tools">
          Arbor Chief of Staff runs every stage on this Mac, acting as the bot each brief names. In <Mono>~/.arbor/env</Mono>, save the
          bot token and <Mono>ARBOR_BASE_URL</Mono> set to <Mono>{local}</Mono>. The other six bots keep the role instructions; they run
          elsewhere and cannot reach this Mac.
        </Step>
        <Step n={3} title="Create the two webhook routines">
          One for Bill to Pay and one for Month-end Close, using the routine prompts in <Mono>/bots</Mono>.
        </Step>
        <Step n={4} title="Connect the routines">
          Paste each routine&apos;s &quot;POST to&quot; URL and key into Grok Bot routines, then save.
        </Step>
        <Step n={5} title="Send a test webhook">
          Use &quot;Send test webhook&quot; on each routine and confirm Grok Bot accepts it.
        </Step>
      </ol>
      <div className="mt-5">
        <LinkButton href="/employee/workforce" variant="secondary" size="sm" iconRight={<ArrowRight />}>
          View bot templates in AI Workforce
        </LinkButton>
      </div>
    </Section>
  );
}
