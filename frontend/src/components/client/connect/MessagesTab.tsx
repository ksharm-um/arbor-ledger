"use client";

import { PhoneCall, Send } from "lucide-react";
import { Button, Card, ErrorState, Skeleton } from "@/components/ui";
import { Section } from "@/components/fx";
import { BotAvatar, MessageThread } from "@/components/domain";
import { useToast } from "@/components/providers/portal";
import { clientApi } from "@/lib/api";
import { useAction, type UseApiResult } from "@/lib/hooks";
import { cn, initials, timeAgo } from "@/lib/format";
import type { Message } from "@/lib/types";
import { useGrokAnswers } from "@/components/client/home/plain-english";
import { firstName, type ConnectTabId } from "./tabs";

/** One-tap questions the Client Relations bot answers on the spot. They are sent as ordinary messages. */
const QUICK_QUESTIONS = [
  "What do you still need from me this month?",
  "How much cash do we have right now?",
  "Which bills are due this week?",
];

/** Tall enough to read a conversation, short enough that the composer stays in view on a laptop screen. */
const THREAD_HEIGHT = "h-[min(38rem,calc(100dvh_-_28rem))] min-h-[22rem]";

function ThreadSkeleton() {
  return (
    <div className={`flex flex-col gap-6 py-3 ${THREAD_HEIGHT}`} role="status" aria-busy="true">
      <span className="sr-only">Loading messages…</span>
      <div className="flex items-start gap-2.5">
        <Skeleton className="h-5 w-5 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-4 w-2/5" />
        </div>
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-14 w-2/5 rounded-[var(--r-card)]" />
      </div>
      <div className="flex items-start gap-2.5">
        <Skeleton className="h-5 w-5 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <Skeleton className="mt-auto h-[5.25rem] w-full rounded-[var(--r-card)]" />
    </div>
  );
}

export function MessagesTab({
  messages,
  controllerName,
  controllerTitle,
  firmName,
  onNavigate,
}: {
  messages: UseApiResult<Message[]>;
  controllerName: string;
  controllerTitle: string;
  firmName: string;
  onNavigate: (tab: ConnectTabId) => void;
}) {
  const { toast } = useToast();
  const { busy, run } = useAction();
  const { data, error, loading, refresh, setData } = messages;
  const first = firstName(controllerName);
  // Grok answers only when an API key is set; otherwise the simulation does, and the copy says so
  const grok = useGrokAnswers();

  const send = async (body: string): Promise<boolean> => {
    const sent = await run(() => clientApi.sendMessage(body), { error: "Message not sent" });
    if (!sent) return false;
    // show the message (and Grok's instant answer, if any) straight away, then reconcile with the server
    const known = new Set((data ?? []).map((m) => m.id));
    const fresh = [sent.message, ...(sent.reply ? [sent.reply] : [])].filter((m) => !known.has(m.id));
    setData([...(data ?? []), ...fresh]);
    if (!sent.reply) {
      toast({ title: "Message sent", description: `${first} will reply in this thread.`, tone: "success" });
    }
    void refresh();
    return true;
  };

  const last = data && data.length > 0 ? data.reduce((a, b) => (a.at > b.at ? a : b)) : null;
  const quickDisabled = busy || (loading && !data) || Boolean(error && !data);
  const showThread = !(loading && !data) && !(error && !data);

  return (
    <div className="grid items-start gap-x-10 gap-y-10 @3xl:grid-cols-[minmax(0,1fr)_17rem]">
      <Card padded={false} className="min-w-0">
        <div className="border-b border-line px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">Your thread with {firmName}</h2>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">
            {last ? `Last message ${timeAgo(last.at)}` : loading ? "Loading the conversation" : "One place for questions, requests and updates"}
          </p>
        </div>
        <div
          className={cn(
            "px-3 pb-3 pt-1 sm:px-4 sm:pb-4",
            // Older messages fade out as they scroll up under the header instead of being cut off at its rule. The fade
            // fits in the transcript's own top padding, so the first message is never dimmed when scrolled to the top.
            showThread && "[mask-image:linear-gradient(to_bottom,transparent_0.25rem,black_1.25rem)]",
          )}
        >
          {loading && !data ? (
            <ThreadSkeleton />
          ) : error && !data ? (
            <ErrorState error={error} onRetry={() => void refresh()} className="my-3" />
          ) : (
            <MessageThread
              className={THREAD_HEIGHT}
              viewer="client"
              messages={data ?? []}
              sending={busy}
              placeholder={`Ask a question or leave a note for ${first}`}
              onSend={async (body) => {
                const ok = await send(body);
                if (!ok) throw new Error("not sent"); // keeps the draft in the composer
              }}
            />
          )}
        </div>
      </Card>

      {/* pt lines the first title up with the thread's title across the gutter */}
      <div className="min-w-0 space-y-10 @3xl:pt-2.5">
        <Section
          title="On this thread"
          description={
            <>
              {grok ? "Routine questions are answered right away by Grok Bot." : "Routine questions are answered right away (Simulation, no API key)."}{" "}
              Advice, approvals and anything sensitive go to <span className="font-medium text-ink-2">{controllerName}</span>.
            </>
          }
        >
          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface text-xs font-medium text-ink-2"
                aria-hidden="true"
              >
                {initials(controllerName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-5 text-ink">{controllerName}</p>
                <p className="text-xs leading-4 text-ink-3">{controllerTitle} · advice, approvals, anything sensitive</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                <BotAvatar bot="client_relations" size="md" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-5 text-ink">{grok ? "Grok Bot · Client Relations Bot" : "Client Relations Bot"}</p>
                <p className="text-xs leading-4 text-ink-3">
                  {grok ? "Answers routine questions right away" : "Answers routine questions right away (simulated)"}
                </p>
              </div>
            </li>
          </ul>
          {/* Booking a call is the page header's action; this is the other way to reach a person. */}
          <Button
            variant="secondary"
            size="sm"
            icon={<PhoneCall />}
            onClick={() => onNavigate("team")}
            className="mt-5 w-full @md:w-auto @3xl:w-full"
          >
            Request a call back
          </Button>
        </Section>

        <Section
          title="Quick questions"
          description={grok ? "Tap one to send it. Grok Bot answers in seconds." : "Tap one to send it. The answer comes in seconds (Simulation, no API key)."}
          contentClassName="pt-0"
        >
          <ul className="divide-y divide-line border-b border-line">
            {QUICK_QUESTIONS.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  disabled={quickDisabled}
                  onClick={() => void send(question)}
                  className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-[var(--r-ctl)] px-2 py-2.5 text-left text-sm leading-5 text-ink-2 outline-offset-[-2px] transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-ink-2"
                >
                  <span className="min-w-0 flex-1">{question}</span>
                  <Send
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-4 transition-colors group-hover:text-ink-2 group-disabled:text-ink-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
