"use client";

import { useId, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { ActivityFeed } from "@/components/domain";
import { LiveDot } from "@/components/fx";
import { splitReasons } from "@/components/employee/workflows/helpers";
import { toDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityEvent } from "@/lib/types";

/** How many events the feed lists. */
const LIMIT = 15;

/** The clients of the events the feed lists (the newest LIMIT), so a client shared by all of them is named once. */
function clientsInView(events: ActivityEvent[]): string[] {
  const newest = [...events]
    .sort((a, b) => (toDate(b.ts)?.getTime() ?? 0) - (toDate(a.ts)?.getTime() ?? 0))
    .slice(0, LIMIT);
  return [...new Set(newest.map((e) => e.client_name).filter((name): name is string => Boolean(name)))];
}

/**
 * The live handoff feed: every bot handoff, tool call and guardrail verdict as a timeline, in a panel with its own
 * scroll. Each event reads in full (its sentence wraps rather than being cut). The client is named on every event
 * only when the events come from more than one client; otherwise once, in the header. The list fades out at the
 * bottom edge of the panel, over padding that the last event clears when scrolled to the end.
 * `className` sizes the panel; the list fills what is left under the header.
 */
export function HandoffFeed({ events, className }: { events: ActivityEvent[]; className?: string }) {
  const headingId = useId();
  // the API joins a bot's reasons as "First.; Second."; the feed reads them as sentences, like the decision cards
  const readable = useMemo(
    () => events.map((e) => (e.detail && /\.;\s/.test(e.detail) ? { ...e, detail: splitReasons(e.detail).join(" ") } : e)),
    [events],
  );
  const clients = useMemo(() => clientsInView(readable), [readable]);
  const oneClient = clients.length === 1 ? clients[0] : null;

  return (
    <section aria-labelledby={headingId} className={cn("ui-card flex min-h-0 flex-col overflow-hidden", className)}>
      <div className="shrink-0 border-b border-line px-4 py-3">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 id={headingId} className="truncate text-sm font-semibold leading-5 tracking-tight text-ink">
              Live handoff feed
            </h2>
            <LiveDot label="Live" />
          </div>
          <LinkButton size="sm" variant="ghost" href="/employee/workforce" iconRight={<ArrowRight />} className="-mr-2.5">
            AI Workforce
          </LinkButton>
        </div>
        <p className="text-xs leading-[1.125rem] text-ink-3">
          Every bot handoff, tool call and guardrail verdict as it happens
          {oneClient ? (
            <>
              , all for <span className="text-ink-2">{oneClient}</span>
            </>
          ) : null}
          .
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 pt-3.5 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]">
        <ActivityFeed
          events={readable}
          showClient={clients.length > 1}
          linkWorkflows="employee"
          limit={LIMIT}
          emptyText="No bot activity yet. Upload a bill in the client portal or start a close to see handoffs here."
        />
      </div>
    </section>
  );
}
