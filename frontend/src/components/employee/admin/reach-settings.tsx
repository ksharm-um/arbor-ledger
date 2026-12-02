"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { StatusText } from "@/components/domain";
import { Panel, Section } from "@/components/fx";
import { Input, LinkButton } from "@/components/ui";
import type { IntegrationStatus } from "@/lib/types";
import { SaveButton, SettingRow, describedBy, isHttpUrl, useIntegrationSave } from "./shared";

function Mono({ children }: { children: ReactNode }) {
  return <code className="font-mono text-xs tracking-[-0.01em] text-ink-2">{children}</code>;
}

/** The address Grok Bot uses to reach this app from the internet. */
export function ReachSettings({ status, onSaved }: { status: IntegrationStatus; onSaved: (next: IntegrationStatus) => void }) {
  const { busy, save } = useIntegrationSave(onSaved);
  const inputId = useId();
  const saved = status.public_base_url ?? "";
  const [draft, setDraft] = useState<string | null>(null);

  const value = (draft ?? saved).trim().replace(/\/+$/, "");
  const error = draft !== null && value.length > 0 && !isHttpUrl(value) ? "Enter a full URL starting with https://" : null;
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
          <StatusText tone="amber">Local only</StatusText>
        )
      }
    >
      <Panel padded={false}>
        <form onSubmit={submit}>
          <SettingRow
            label="Public base URL"
            control={inputId}
            error={error}
            description="Grok Bot calls back over the internet, so the backend needs a public address. The call-back URLs above are built on it."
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
              Expose the backend with a tunnel, e.g. <Mono>cloudflared tunnel --url http://localhost:8000</Mono>, and paste the https URL
              here.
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

/** The five steps to connect Grok Bot, kept beside the settings they refer to. */
export function SetupGuide() {
  return (
    <Section title="Setup guide" description="Connecting Grok Bot takes five steps.">
      <ol>
        <Step n={1} title="Create the bots">
          Create the seven bots in Grok Bot from the templates in <Mono>/bots</Mono> (one markdown file per bot). Paste each file as that
          bot&apos;s instructions.
        </Step>
        <Step n={2} title="Give them the tools">
          Attach the MCP server URL to each bot, or give the bot the tools URL and the bot token to send as a bearer token.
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
