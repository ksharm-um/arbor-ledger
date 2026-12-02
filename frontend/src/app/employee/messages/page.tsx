"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MessagesSquare } from "lucide-react";
import { StatusText } from "@/components/domain";
import { useHash } from "@/components/employee/admin/use-hash";
import { ThreadList, lastMessage, sortThreads } from "@/components/employee/messages/thread-list";
import { ThreadPane } from "@/components/employee/messages/thread-pane";
import { BOTH_PANES, useMediaQuery } from "@/components/employee/messages/use-media-query";
import { usePortal } from "@/components/providers/portal";
import { EmptyState, ErrorState, LinkButton, LoadingBlock, PageHeader, Skeleton } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";

/**
 * The page fills the shell's content column: the viewport less the 3rem command bar and the column's 3rem of
 * vertical padding. The header takes what it needs and the two panes share the rest, so only the thread list and
 * the transcript scroll.
 */
const PAGE = "flex h-[calc(100dvh-6rem)] min-h-[34rem] flex-col";
/** one surface, split by a hairline; below lg one pane shows at a time */
const FRAME = "ui-card flex min-h-0 flex-1 overflow-hidden";
const LIST_PANE = "min-h-0 min-w-0 flex-col lg:flex lg:w-[17rem] lg:shrink-0 lg:border-r lg:border-line lg:@4xl:w-[20rem]";
/**
 * On phones the header is the title and the unread status on one line: the subtitle (the element after the h1)
 * is left out so the transcript keeps the height.
 */
const HEADER = "shrink-0 max-sm:mb-4 max-sm:flex-row max-sm:items-center max-sm:justify-between max-sm:[&_h1+*]:hidden";

export default function MessagesPage() {
  const { user } = usePortal();
  // reading the list changes nothing on the server: a thread's unread count stays until the thread is opened here
  const { data, error, loading, refresh } = useApi(() => employeeApi.threads(), { topics: ["messages"] });
  const { busy, run } = useAction();
  /** the open thread lives in the URL fragment (`/employee/messages#CL-001`), so it survives reloads and is linkable */
  const [hash, setHash] = useHash();
  /** phones show one pane at a time; null = not chosen yet (a deep link opens straight into its thread) */
  const [mobileThread, setMobileThread] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const bothPanes = useMediaQuery(BOTH_PANES);

  const sorted = useMemo(() => sortThreads(data ?? []), [data]);
  const linkedId = sorted.some((t) => t.client.id === hash) ? hash : null;
  const showThreadOnMobile = mobileThread ?? Boolean(linkedId);
  /**
   * A thread is opened once the employee picks it (or arrives through its link) and it is on screen. The first
   * thread, shown by default beside the list, keeps its unread count until it is picked or answered.
   */
  const openId = linkedId && (bothPanes || showThreadOnMobile) ? linkedId : null;
  const openThread = openId ? (sorted.find((t) => t.client.id === openId) ?? null) : null;
  /** what the server still counts as unread in the open thread, and its newest message */
  const openUnread = openThread?.unread ?? 0;
  const openLatest = openThread ? (lastMessage(openThread)?.id ?? null) : null;
  // the open thread reads as read at once, while the server is told
  const threads = useMemo(
    () => sorted.map((thread) => (thread.client.id === openId && thread.unread > 0 ? { ...thread, unread: 0 } : thread)),
    [sorted, openId],
  );
  const selected = threads.find((t) => t.client.id === linkedId) ?? threads[0] ?? null;
  const unread = threads.reduce((sum, t) => sum + (t.unread > 0 ? t.unread : 0), 0);

  /** the thread being marked read right now, so one opening sends one request */
  const marking = useRef<string | null>(null);
  useEffect(() => {
    // Opening a thread reads it: tell the server, then read the list again so every count agrees. A message that
    // arrives while the thread is open is unread on the server again (a new newest message), and is marked the same way.
    if (!openId || openUnread <= 0 || marking.current === openId) return;
    const id = openId;
    marking.current = id;
    const done = () => {
      if (marking.current === id) marking.current = null;
    };
    employeeApi.markThreadRead(id).then(
      () => {
        done();
        void refresh();
      },
      // the count stays as the server has it; opening the thread again tries again
      done,
    );
  }, [openId, openUnread, openLatest, refresh]);

  const select = (clientId: string) => {
    setHash(clientId);
    setMobileThread(true);
  };

  return (
    <div className={PAGE}>
      <PageHeader
        className={HEADER}
        title="Messages"
        subtitle="One thread per client, shared with the client portal. People and bots write in the same place."
        actions={
          data ? (
            unread > 0 ? (
              // unread client messages wait on the employee: the warn tone
              <StatusText tone="amber" className="font-medium text-ink">
                {unread} unread
              </StatusText>
            ) : (
              <StatusText>All caught up</StatusText>
            )
          ) : null
        }
      />

      {loading && !data ? (
        <div className={FRAME} aria-busy="true" aria-label="Loading messages">
          <div className={cn(LIST_PANE, "flex w-full")}>
            <div className="shrink-0 border-b border-line p-3">
              <Skeleton className="h-9 w-full rounded-[var(--r-ctl)]" />
            </div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 border-b border-line px-4 py-3.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
          <div className="hidden min-w-0 flex-1 px-5 py-4 lg:block">
            <LoadingBlock rows={7} />
          </div>
        </div>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void refresh()} />
      ) : threads.length === 0 || !selected ? (
        <div className={cn(FRAME, "items-center justify-center")}>
          <EmptyState
            icon={<MessagesSquare />}
            title="No client threads yet"
            description="A thread opens for each client as soon as the firm has one. Messages from clients, staff and the bots all land here."
            action={
              <LinkButton href="/employee/clients" variant="secondary">
                Open clients
              </LinkButton>
            }
          />
        </div>
      ) : (
        <div className={FRAME}>
          <div role="region" aria-label="Client threads" className={cn(LIST_PANE, showThreadOnMobile ? "hidden" : "flex w-full")}>
            <ThreadList
              threads={threads}
              // on a phone the list stands alone, so no thread is open and none is marked as the current one
              selectedId={bothPanes ? selected.client.id : null}
              onSelect={select}
              viewerName={user.name}
              query={query}
              onQueryChange={setQuery}
            />
          </div>

          <div
            role="region"
            aria-label={`Thread with ${selected.client.name}`}
            className={cn("min-h-0 min-w-0 flex-1 flex-col lg:flex", showThreadOnMobile ? "flex" : "hidden")}
          >
            <ThreadPane
              thread={selected}
              sending={busy}
              onBack={() => setMobileThread(false)}
              onSend={async (body) => {
                const sent = await run(() => employeeApi.sendMessage(selected.client.id, body), {
                  success: `Message sent to ${selected.client.name}`,
                  error: "Message not sent",
                });
                // throwing keeps the draft in the composer; run() has already shown the reason
                if (!sent) throw new Error("Message not sent");
                // replying reads the thread: the server marks it read, and the list read again shows it
                await refresh();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
