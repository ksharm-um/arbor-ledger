"use client";

import { MessageCircleQuestionMark, RefreshCw } from "lucide-react";
import { Button, Markdown } from "@/components/ui";
import { BotChip, GuardrailBadge, StatusText } from "@/components/domain";
import { useAssistant } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { DRIVERS } from "@/lib/drivers";
import { dateTime, readableText, timeAgo } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import type { Briefing, GuardrailClass } from "@/lib/types";

/** Who wrote the briefing, named as the drivers are named everywhere else. */
const MODE_LABEL: Record<Briefing["mode"], string> = { grok_api: DRIVERS.api.name, simulated: DRIVERS.sim.name };

/** Briefings from the Simulation prefix decision bullets with the guardrail class, e.g. "[B] Client: title". */
const TAGGED = /^\s*\[([ABCD])\]\s*([\s\S]*)$/;

function Separator() {
  return (
    <span aria-hidden="true" className="text-ink-4">
      ·
    </span>
  );
}

/**
 * The morning briefing written by the Chief of Staff bot, as a plain panel: a header line (bot, when it was written,
 * the AI mode), one headline sentence and a few short rows. "Ask what to do first" (asks Grok about the day) and
 * "Refresh briefing" are quiet actions.
 */
export function BriefingPanel({ briefing, onRefreshed }: { briefing: Briefing; onRefreshed: (next: Briefing) => void }) {
  const { busy, run } = useAction();
  const assistant = useAssistant();
  const bullets = briefing.bullets ?? [];
  const live = briefing.mode === "grok_api";

  return (
    <section aria-label="Morning briefing" className="ui-card ui-card-pad">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {/* one line at every width: the label and the word "Generated" only appear where there is room */}
        <p className="flex min-w-0 items-center gap-x-2 whitespace-nowrap text-xs leading-5 text-ink-3">
          <BotChip bot="chief_of_staff" size="sm" className="shrink-0 text-ink-2" />
          <span className="hidden items-center gap-x-2 @3xl:flex">
            <Separator />
            <span>Morning briefing</span>
          </span>
          <Separator />
          <span className="tabular-nums" title={dateTime(briefing.generated_at)}>
            <span className="hidden @3xl:inline">Generated </span>
            {timeAgo(briefing.generated_at)}
          </span>
          <Separator />
          <StatusText tone={live ? "emerald" : "slate"} className="text-xs text-ink-3">
            {MODE_LABEL[briefing.mode] ?? DRIVERS.sim.name}
          </StatusText>
        </p>
        <div className="-ml-2.5 flex shrink-0 items-center gap-1 @xl:-mr-2 @xl:ml-0">
          {/* not a second "Ask Grok" (the top bar has that): it asks Grok this one question about the day */}
          <Button
            size="sm"
            variant="ghost"
            icon={<MessageCircleQuestionMark />}
            onClick={() => assistant.open("What should I focus on first today?")}
          >
            Ask what to do first
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshCw />}
            loading={busy}
            onClick={() =>
              void run(() => employeeApi.refreshBriefing(), {
                success: "Briefing refreshed",
                error: "Could not refresh the briefing",
                onSuccess: onRefreshed,
              })
            }
          >
            Refresh briefing
          </Button>
        </div>
      </div>

      <h2 className="mt-3 text-base font-semibold leading-6 tracking-tight text-ink">{readableText(briefing.headline)}</h2>

      {bullets.length > 0 ? (
        <ul className="mt-3 space-y-2 border-t border-line pt-3">
          {bullets.map((bullet, i) => {
            const tagged = TAGGED.exec(bullet);
            // the API writes dates as 2026-11-24: read them as the rest of the interface does ("Nov 24")
            const text = readableText((tagged ? tagged[2] : bullet).replace(/\s*\n+\s*/g, " "));
            return (
              <li key={i} className="flex items-start gap-3">
                <span className="flex h-5 w-4 shrink-0 items-center justify-center">
                  {tagged ? (
                    <GuardrailBadge klass={tagged[1] as GuardrailClass} compact />
                  ) : (
                    <span aria-hidden="true" className="size-1.5 rounded-[2px] bg-ink-4" />
                  )}
                </span>
                <Markdown text={text} className="min-w-0 flex-1 text-[0.8125rem] leading-5 text-ink-2" />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-3">
          No highlights in this briefing. Refresh it to ask for a new one.
        </p>
      )}
    </section>
  );
}
