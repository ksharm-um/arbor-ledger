"use client";

import { Search } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { Marker, resolveBot } from "@/components/domain";
import { EmptyState, Input } from "@/components/ui";
import { demoNow, readableText, toDate } from "@/lib/format";
import type { Message, MessageThread } from "@/lib/types";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

/**
 * When the last message was written, as short as a list allows: the time today, the weekday within the last week,
 * the month and day this year, and the year only for an older year ("2:32 PM", "Fri", "Nov 17", "Nov 17, 2025").
 */
export function listStamp(iso: string, now: Date = demoNow()): string {
  const d = toDate(iso);
  if (!d) return "";
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  // rounded, so a day that is 23 or 25 hours long (daylight saving) still counts as one
  const days = Math.round((midnight(now) - midnight(d)) / DAY_MS);
  if (days === 0) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (days > 0 && days < 7) return d.toLocaleDateString("en-US", { weekday: "short" });
  return d.toLocaleDateString(
    "en-US",
    d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" },
  );
}

/** The full moment, for the tooltip: "Fri, Nov 27, 2026, 2:32 PM". */
function fullStamp(iso: string): string | undefined {
  const d = toDate(iso);
  return d
    ? d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
    : undefined;
}

export function lastMessage(thread: MessageThread): Message | null {
  let latest: Message | null = null;
  let latestTime = -Infinity;
  for (const message of thread.messages) {
    const time = toDate(message.at)?.getTime() ?? 0;
    if (time >= latestTime) {
      latest = message;
      latestTime = time;
    }
  }
  return latest;
}

/** Threads with the most recent message first; threads with no messages go last, by client name. */
export function sortThreads(threads: MessageThread[]): MessageThread[] {
  const stamp = (thread: MessageThread) => {
    const last = lastMessage(thread);
    return last ? (toDate(last.at)?.getTime() ?? 0) : -1;
  };
  return [...threads].sort((a, b) => stamp(b) - stamp(a) || a.client.name.localeCompare(b.client.name));
}

function preview(message: Message, viewerName: string): { who: string; text: string } {
  const text = message.body.replace(/[*_`#>]+/g, "").replace(/\s+/g, " ").trim();
  if (message.from_type === "bot") {
    const bot = resolveBot(message.from_name);
    return { who: bot ? bot.name : message.from_name, text: readableText(text) };
  }
  if (message.from_type === "employee" && message.from_name === viewerName) return { who: "You", text };
  return { who: message.from_name.split(" ")[0] || message.from_name, text };
}

/** The same gentle spring the navigation rail uses for its active bar. */
const GLIDE = { type: "spring", stiffness: 520, damping: 42, mass: 0.7 } as const;

/**
 * The client threads: a search field over a ruled list. Each row is the client, when the last message was written,
 * who wrote it and its first line, and, while client messages are unread, a marker with the count in the warn tone
 * (an unread message waits on the employee).
 */
export function ThreadList({
  threads,
  selectedId,
  onSelect,
  viewerName,
  query,
  onQueryChange,
}: {
  /** already sorted, most recent first */
  threads: MessageThread[];
  /** the thread shown beside the list; null when the list stands alone (phones) */
  selectedId: string | null;
  onSelect: (clientId: string) => void;
  viewerName: string;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? threads.filter((t) =>
        [t.client.name, t.client.industry, t.client.owner_name, t.client.city].some((text) => text?.toLowerCase().includes(needle)),
      )
    : threads;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-line p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Find a client"
            aria-label="Find a client thread"
            className="pl-8"
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No client matches"
          description={`Nothing matches "${query.trim()}". Try the client or owner name.`}
        />
      ) : (
        <MotionConfig reducedMotion="user">
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain" aria-label="Client threads">
            {shown.map((thread) => {
              const { client } = thread;
              const last = lastMessage(thread);
              const selected = client.id === selectedId;
              const snippet = last ? preview(last, viewerName) : null;
              const unread = thread.unread > 0;
              return (
                <li key={client.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(client.id)}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "relative flex w-full flex-col gap-1 px-4 py-3 text-left outline-offset-[-2px] transition-colors",
                      selected ? "bg-hover" : "hover:bg-hover",
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="arbor-thread-active"
                        transition={GLIDE}
                        aria-hidden="true"
                        className="absolute inset-y-2.5 left-0 w-0.5 rounded-full bg-accent"
                      />
                    ) : null}
                    <span className="flex min-w-0 items-baseline gap-3">
                      <span className={cn("min-w-0 flex-1 truncate text-sm leading-5 text-ink", unread ? "font-semibold" : "font-medium")}>
                        {client.name}
                      </span>
                      {last ? (
                        <time dateTime={last.at} title={fullStamp(last.at)} className="shrink-0 text-xs leading-5 tabular-nums text-ink-3">
                          {listStamp(last.at)}
                        </time>
                      ) : null}
                    </span>
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={cn("min-w-0 flex-1 truncate text-[0.8125rem] leading-5", unread ? "text-ink-2" : "text-ink-3")}>
                        {snippet ? (
                          <>
                            <span className={unread ? "text-ink" : "text-ink-2"}>{snippet.who}:</span> {snippet.text}
                          </>
                        ) : (
                          "No messages yet"
                        )}
                      </span>
                      {unread ? (
                        <span
                          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium leading-5 tabular-nums text-warn-fg"
                          title={`${thread.unread} unread`}
                        >
                          <Marker tone="amber" />
                          {thread.unread}
                          <span className="sr-only"> unread</span>
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </MotionConfig>
      )}
    </div>
  );
}
