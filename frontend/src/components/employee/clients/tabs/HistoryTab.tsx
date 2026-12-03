"use client";

import { Button } from "@/components/ui";
import { Section } from "@/components/fx";
import { ActivityFeed } from "@/components/domain";
import { useAssistant } from "@/components/providers/portal";
import type { ActivityEvent } from "@/lib/types";

/** The audit trail for one client, newest first. */
export function HistoryTab({ clientName, events }: { clientName: string; events: ActivityEvent[] }) {
  const assistant = useAssistant();
  return (
    <Section
      title="History"
      count={events.length}
      description="The audit trail for this client: every bot handoff, tool call, guardrail verdict and human decision."
      action={
        <Button
          size="sm"
          variant="ghost"
          className="-mx-2.5"
          onClick={() => assistant.open(`Summarize what happened for ${clientName} this week.`)}
        >
          Ask Grok Bot to summarize
        </Button>
      }
    >
      <ActivityFeed events={events} linkWorkflows="employee" emptyText="No activity recorded for this client yet." />
    </Section>
  );
}
