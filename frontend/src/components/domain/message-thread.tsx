"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUpRight, MessagesSquare, Send } from "lucide-react";
import { Button, EmptyState, Markdown } from "@/components/ui";
import { actorLabel } from "@/lib/bots";
import { cn, dateFull, demoNow, readableText, timeOnly, toDate } from "@/lib/format";
import type { Message } from "@/lib/types";
import { BotAvatar, resolveBot } from "./actors";

type Viewer = "client" | "employee";

const HAS_HEIGHT = /(^|\s)(h-|max-h-|min-h-|flex-1|grow|basis-)/;

function dayKey(iso: string): string {
  const d = toDate(iso);
  return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : iso;
}

function dayLabel(iso: string): string {
  const d = toDate(iso);
  if (!d) return "";
  const today = demoNow();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return "Today";
  if (same(d, yesterday)) return "Yesterday";
  return dateFull(iso);
}

function fullTime(iso: string): string {
  return toDate(iso) ? `${dateFull(iso)} ${timeOnly(iso)}` : iso;
}

function workflowHref(viewer: Viewer, id: string): string {
  return viewer === "employee" ? `/employee/workflows/${encodeURIComponent(id)}` : `/client/documents#${encodeURIComponent(id)}`;
}

const stamp = "font-mono text-[0.6875rem] leading-4 tabular-nums tracking-[-0.01em] text-ink-3";

function WorkflowRef({ viewer, id }: { viewer: Viewer; id: string }) {
  return (
    // 28px tall for a finger (like fx RefText): the padding is taken back with negative margins, so the id sits
    // exactly where a plain 16px line would and the lines around it do not move
    <Link
      href={workflowHref(viewer, id)}
      title="Open the related workflow"
      className="-mx-1.5 -mb-1.5 inline-flex items-center gap-0.5 rounded-[7px] px-1.5 py-1.5 font-mono text-xs leading-4 tabular-nums text-ink-3 underline-offset-4 -outline-offset-4 transition-colors hover:text-ink hover:underline"
    >
      {id}
      <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}

/** Grok is named in words: plain quiet text after a bot's name, set like a person's role ("Client"). */
function GrokTag() {
  return <span className="shrink-0 text-ink-3">Grok</span>;
}

/** A request says whose move it is: the client's when the firm asks, the firm's when the client asks. */
function RequestTag({ message }: { message: Message }) {
  const fromClient = message.from_type === "client";
  return (
    <span className={cn("mb-1 flex items-center gap-1.5 text-xs font-medium leading-4", fromClient ? "text-warn-fg" : "text-info-fg")}>
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-[2px]", fromClient ? "bg-warn" : "bg-info")} />
      Request
    </span>
  );
}

/** Status updates and summaries: a quiet ruled line across the transcript, not a message from someone. */
function SystemLine({ message, viewer, fresh }: { message: Message; viewer: Viewer; fresh: boolean }) {
  const isSummary = message.kind === "summary";
  const bot = message.from_type === "bot" ? resolveBot(message.from_name) : null;
  const from = bot ? `${bot.name} bot` : actorLabel(message.from_name);
  return (
    <li className={cn("min-w-0", fresh && "animate-fade-in")}>
      <div className="flex items-center gap-x-2 text-xs leading-4 text-ink-3">
        <span className="shrink-0 font-medium text-ink-2">{isSummary ? "Summary" : "Status update"}</span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <BotAvatar bot={message.from_name} size="xs" actorType={message.from_type} />
          {/* a step above the quiet "Grok" after it, as in a message's header */}
          <span className="truncate text-ink-2">{from}</span>
        </span>
        {message.from_type === "bot" ? <GrokTag /> : null}
        <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-line" />
        <time className={cn(stamp, "shrink-0")} dateTime={message.at} title={fullTime(message.at)}>
          {timeOnly(message.at)}
        </time>
      </div>
      {/* written by the system, not typed by a person: its ISO dates read the way every other date does */}
      {isSummary ? (
        <Markdown text={readableText(message.body)} className="mt-1.5 text-[0.8125rem] leading-[1.55]" />
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[0.8125rem] leading-[1.55] text-ink-2">{readableText(message.body)}</p>
      )}
      {message.workflow_id ? <WorkflowRef viewer={viewer} id={message.workflow_id} /> : null}
    </li>
  );
}

function Entry({
  message,
  viewer,
  viewerName,
  showHeader,
  fresh,
}: {
  message: Message;
  viewer: Viewer;
  viewerName?: string;
  showHeader: boolean;
  fresh: boolean;
}) {
  const sameSide = message.from_type === viewer;
  // Own = written by the reader. With the reader's name only their messages qualify, and a colleague's sit on the
  // left with their name and role. Without it, the reader's side goes right but every run is signed, so a
  // colleague's message never reads as the reader's own.
  const own = sameSide && (viewerName === undefined || message.from_name === viewerName);
  const signed = own && viewerName === undefined;
  const isBot = message.from_type === "bot";
  const bot = isBot ? resolveBot(message.from_name) : null;
  const name = isBot ? (bot ? `${bot.name} bot` : actorLabel(message.from_name)) : message.from_name || actorLabel(message.from_type);
  const role = message.from_type === "client" ? "Client" : message.from_type === "employee" ? "Accountant" : null;
  const request = message.kind === "request";

  if (own) {
    return (
      <li className={cn("flex flex-col items-end", fresh && "animate-fade-in")}>
        {signed && showHeader ? <p className="mb-1 pr-1 text-xs font-medium leading-4 text-ink">{name}</p> : null}
        <div className="max-w-[85%] rounded-[var(--r-card)] border border-line bg-well px-3.5 py-2.5 text-sm leading-[1.55] text-ink sm:max-w-[75%]">
          {request ? <RequestTag message={message} /> : null}
          <p className="whitespace-pre-wrap break-words">{message.body}</p>
          {message.workflow_id ? <WorkflowRef viewer={viewer} id={message.workflow_id} /> : null}
        </div>
        <time className={cn(stamp, "mt-1 pr-1")} dateTime={message.at} title={fullTime(message.at)}>
          <span className="sr-only">{signed ? `${name}, ` : "You, "}</span>
          {timeOnly(message.at)}
        </time>
      </li>
    );
  }

  const avatar = <BotAvatar bot={message.from_name} size="sm" actorType={message.from_type} />;
  return (
    <li className={cn("min-w-0", fresh && "animate-fade-in")}>
      {showHeader ? (
        <div className="mb-1 flex items-center gap-2.5">
          {avatar}
          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-4 text-ink-3">
            <span className="font-medium text-ink">{name}</span>
            {isBot ? <GrokTag /> : role ? <span>{role}</span> : null}
          </p>
        </div>
      ) : null}
      <div className="flex gap-2.5">
        {/* an invisible copy of the avatar keeps the text column aligned under the name, whatever size the avatar is */}
        <span aria-hidden="true" className="invisible flex h-0 shrink-0 overflow-hidden">
          {avatar}
        </span>
        <div className="flex min-w-0 max-w-[85%] flex-col items-start sm:max-w-[80%]">
          <div className="min-w-0 max-w-full text-sm leading-[1.55] text-ink">
            {request ? <RequestTag message={message} /> : null}
            {/* a bot's reply is API prose (its ISO dates made readable); what a person typed is shown as typed */}
            {isBot ? (
              <Markdown text={readableText(message.body)} className="break-words text-sm leading-[1.55] text-ink" />
            ) : (
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
            )}
            {message.workflow_id ? <WorkflowRef viewer={viewer} id={message.workflow_id} /> : null}
          </div>
          <time className={cn(stamp, "mt-1")} dateTime={message.at} title={fullTime(message.at)}>
            {timeOnly(message.at)}
          </time>
        </div>
      </div>
    </li>
  );
}

/**
 * A transcript and its composer. The reader's own messages sit on the right in a quiet block; other people and bots
 * on the left with who they are; status / summary messages are ruled lines. Enter sends, Shift+Enter adds a line.
 * Pass `viewerName` (the signed-in person) so that only their messages are drawn as their own: a colleague on the same
 * side then sits on the left with name and role. Without it the reader's whole side goes right, signed with names.
 */
export function MessageThread({
  messages,
  viewer,
  viewerName,
  onSend,
  sending = false,
  placeholder,
  className,
}: {
  messages: Message[];
  /** the reader's side of the conversation */
  viewer: Viewer;
  /** the signed-in person's name (`usePortal().user.name`), compared with each message's `from_name` */
  viewerName?: string;
  onSend: (body: string) => Promise<void> | void;
  sending?: boolean;
  placeholder?: string;
  /** include a height utility (h-[32rem], h-full, flex-1 ...); defaults to h-[30rem] when none is given */
  className?: string;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  // scrolled away from the top: the first visible line fades out under the edge instead of being cut through
  const [scrolled, setScrolled] = useState(false);
  // messages that were already there when the thread opened; anything that arrives later fades in once
  const [initialIds] = useState(() => new Set((messages ?? []).map((m) => m.id)));
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const busy = sending || pending;
  const composerId = useId();

  const sorted = useMemo(
    () =>
      [...(messages ?? [])].sort((a, b) => {
        const ta = toDate(a.at)?.getTime() ?? 0;
        const tb = toDate(b.at)?.getTime() ?? 0;
        return ta - tb;
      }),
    [messages],
  );
  const lastId = sorted.length > 0 ? sorted[sorted.length - 1].id : null;

  // keep the latest message in view
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId, sorted.length, busy]);

  // grow the composer with its content (up to ~6 lines)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [draft]);

  const submit = useCallback(async () => {
    const body = draft.trim();
    if (!body || busy) return;
    setPending(true);
    try {
      await onSend(body);
      // sent: clear the composer (only if the reader has not started typing something else)
      setDraft((current) => (current.trim() === body ? "" : current));
    } catch {
      // the caller reports the failure (toast); the text stays in the composer so nothing is lost
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }, [draft, busy, onSend]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  const canSend = draft.trim().length > 0 && !busy;
  const hint = placeholder ?? (viewer === "client" ? "Write a message to your accounting team" : "Write a message to the client");

  return (
    <div className={cn("flex min-h-0 flex-col", !HAS_HEIGHT.test(className ?? "") && "h-[30rem]", className)}>
      <div
        ref={scrollRef}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 2)}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-2",
          scrolled && "[mask-image:linear-gradient(to_bottom,transparent,black_2rem)]",
        )}
        aria-live="polite"
      >
        {sorted.length === 0 ? (
          <EmptyState
            className="h-full"
            icon={<MessagesSquare />}
            title="No messages yet"
            description={
              viewer === "client"
                ? "Ask a question or send a note. Your accountant and the firm's assistant both read this thread."
                : "Start the conversation. The client sees this thread in their Connect page."
            }
          />
        ) : (
          <ol className="flex flex-col gap-4">
            {sorted.map((message, i) => {
              const prev = i > 0 ? sorted[i - 1] : null;
              const newDay = !prev || dayKey(prev.at) !== dayKey(message.at);
              const system = message.kind === "status" || message.kind === "summary";
              const showHeader =
                newDay ||
                !prev ||
                prev.from_type !== message.from_type ||
                prev.from_name !== message.from_name ||
                prev.kind === "status" ||
                prev.kind === "summary";
              const fresh = !initialIds.has(message.id);
              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <li className="flex items-center gap-3 pt-1" aria-label={dayLabel(message.at)}>
                      <span className="h-px flex-1 bg-line" aria-hidden="true" />
                      <span className="text-xs font-medium leading-4 text-ink-3">{dayLabel(message.at)}</span>
                      <span className="h-px flex-1 bg-line" aria-hidden="true" />
                    </li>
                  ) : null}
                  {system ? (
                    <SystemLine message={message} viewer={viewer} fresh={fresh} />
                  ) : (
                    <Entry message={message} viewer={viewer} viewerName={viewerName} showHeader={showHeader} fresh={fresh} />
                  )}
                </Fragment>
              );
            })}
            {busy ? (
              <li className="flex justify-end pr-1 text-xs leading-4 text-ink-3" role="status">
                Sending…
              </li>
            ) : null}
          </ol>
        )}
      </div>

      <form
        className="mt-3 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="rounded-[var(--r-card)] border border-line-2 bg-field transition-[border-color,box-shadow] duration-150 focus-within:border-[var(--focus)] focus-within:shadow-[0_0_0_3px_var(--ring)] [&:not(:focus-within)]:hover:border-ink-4">
          <label className="sr-only" htmlFor={composerId}>
            {hint}
          </label>
          <textarea
            id={composerId}
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            readOnly={busy}
            aria-busy={busy}
            placeholder={hint}
            className="block min-h-[2.5rem] w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-base leading-snug text-ink outline-none placeholder:text-ink-3 read-only:text-ink-3 sm:text-sm sm:leading-snug"
          />
          <div className="flex items-center justify-between gap-3 pb-2 pl-3.5 pr-2">
            <p className="hidden text-xs leading-4 text-ink-3 sm:block">Enter to send · Shift+Enter for a new line</p>
            <Button type="submit" variant="primary" size="sm" disabled={!canSend} loading={busy} icon={<Send />} aria-label="Send message" className="ml-auto">
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
