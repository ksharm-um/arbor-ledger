"use client";

import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui";
import { EmptyLine } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { cn, readableText } from "@/lib/format";
import type { FinancialOverview } from "@/lib/types";

/**
 * True when Grok really answers (an xAI API key is set). Without one the simulation answers, and the client portal
 * says so instead of naming Grok, as the Ask Grok panel labels its answers "Simulation (no API key)".
 */
export function useGrokAnswers(): boolean {
  const { meta } = usePortal();
  return Boolean(meta?.ai?.grok_api);
}

/** The note beside "Ask a follow-up": who answers, from what. */
export function useFollowUpNote(): string {
  return useGrokAnswers() ? "Grok Bot answers from your own books." : "Answers come from your own books (Simulation, no API key).";
}

/** The first amount or percentage in a sentence: "$81,600.00", "-$1,204.50", "57.0%". */
const KEY_FIGURE = /-?\$\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?%/;

/** The sentence with its key figure set in the primary ink, so the eye finds the number first. */
function withKeyFigure(line: string): ReactNode {
  const match = KEY_FIGURE.exec(line);
  if (!match) return line;
  const start = match.index;
  const end = start + match[0].length;
  return (
    <>
      {line.slice(0, start)}
      <span className="font-medium text-ink">{match[0]}</span>
      {line.slice(end)}
    </>
  );
}

/** The plain-English bullets for the period, blank lines dropped and any ISO date written the interface's way. */
export function plainEnglishLines(overview: FinancialOverview): string[] {
  return (overview.plain_english ?? []).filter((line) => line && line.trim()).map((line) => readableText(line));
}

/** The owner-friendly read-out of the numbers as a ruled list, or one quiet line when there is nothing to say yet. */
export function PlainEnglishList({ overview, className }: { overview: FinancialOverview; className?: string }) {
  const lines = plainEnglishLines(overview);
  if (lines.length === 0) {
    return (
      <EmptyLine className={className}>
        There is not enough activity this month to summarize yet. Upload a bill or connect an account and this will fill in.
      </EmptyLine>
    );
  }
  return (
    <ul className={cn("divide-y divide-line", className)}>
      {lines.map((line, i) => (
        <li key={i} className="py-3 text-sm leading-6 text-ink-2 first:pt-0">
          {withKeyFigure(line)}
        </li>
      ))}
    </ul>
  );
}

/** "Ask a follow-up" and the note that the answers come from the client's own books (and who writes them). */
export function PlainEnglishFollowUp({ className }: { className?: string }) {
  const note = useFollowUpNote();
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <AskGrokButton size="sm">Ask a follow-up</AskGrokButton>
      <p className="text-xs text-ink-3">{note}</p>
    </div>
  );
}

/** "In plain English" as a card (Finances > Overview): the read-out with a way to keep the conversation going. */
export function PlainEnglishCard({ overview }: { overview: FinancialOverview }) {
  return (
    <Card>
      <CardHeader title="In plain English" subtitle={`What your numbers say for ${overview.period_label}`} />
      <PlainEnglishList overview={overview} />
      <PlainEnglishFollowUp className="mt-4 border-t border-line pt-4" />
    </Card>
  );
}
