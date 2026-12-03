"use client";

/**
 * "Ask Grok" - the assistant panel both shells render. It docks beside the page on wide screens
 * (xl and up) and slides over it on smaller ones. The conversation lives here, so it survives
 * navigation between pages of the same portal until "New chat" is pressed.
 */
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, ArrowUpRight, CornerDownRight, RotateCcw, Search, SquarePen, X } from "lucide-react";
import { BotAvatar } from "@/components/domain";
import { useAssistant, usePortal } from "@/components/providers/portal";
import { Button, IconButton, Markdown, Spinner } from "@/components/ui";
import { ThoughtLine } from "@/components/vendor/reactbits/ThoughtLine";
import { PromptInput, PromptInputActions, PromptInputTextarea } from "@/components/vendor/registry/prompt-input";
import { clientApi, employeeApi } from "@/lib/api";
import { DRIVERS } from "@/lib/drivers";
import { readableText } from "@/lib/format";
import type { BotId, ChatReply, ChatTurn, Portal } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Marker, useFocusTrap, useMediaQuery, useReturnFocus } from "./parts";

type ChatMessage =
  | { id: number; role: "user"; content: string }
  | { id: number; role: "assistant"; content: string; reply: ChatReply };

const PERSONA: Record<
  Portal,
  {
    bot: BotId;
    name: string;
    subtitle: string;
    heading: string;
    /** with a Grok API key */
    blurb: string;
    /** without one: the simulation answers, so the copy does not say Grok does */
    blurbOffline: string;
    placeholder: string;
    starters: string[];
  }
> = {
  client: {
    bot: "client_relations",
    name: "Client Relations",
    subtitle: "Client Relations · answers from your books",
    heading: "Ask anything about your business",
    blurb: "Grok reads your live books, bills and to-dos and answers in plain English.",
    blurbOffline: "Answers come from your live books, bills and to-dos, in plain English.",
    placeholder: "Ask about cash, bills, margin, to-dos…",
    starters: [
      "How much cash do we have?",
      "Why is margin down this month?",
      "What do I need to do?",
      "Which bills are due?",
    ],
  },
  employee: {
    bot: "chief_of_staff",
    name: "Chief of Staff",
    subtitle: "Chief of Staff · your firm at a glance",
    heading: "What do you want to know?",
    blurb: "Grok reads every client's books, the workflow queue and the bot activity log.",
    blurbOffline: "Answers come from every client's books, the workflow queue and the bot activity log.",
    placeholder: "Ask about clients, workflows, decisions, bots…",
    starters: [
      "What needs me right now?",
      "Give me the portfolio overview",
      "Which workflows are blocked?",
      "What are the bots working on?",
    ],
  },
};

/** Starters for an employee looking at one client (/employee/clients/[id]); the chat call carries that client's id. */
const CLIENT_PAGE_STARTERS = [
  "Summarize this client",
  "Why is margin down this month?",
  "What's open on the close?",
  "Draft a status update for this client",
];

/** The composer grows with its text up to this height, then scrolls. */
const COMPOSER_MAX_HEIGHT = 168;

/**
 * How the chat answers, in the drivers' own names (`@/lib/drivers`). It calls the Grok API whenever a key is configured,
 * whatever drives the bots, so this follows `meta.ai.grok_api`, not the bot driver. Without a key the simulation
 * answers: "Simulation (no API key)" is the same words the API's AI-mode label (`meta.ai.label`) uses for that case,
 * so the panel, its answers and the AI mode rows of both shells agree.
 */
const MODE_LIVE = DRIVERS.api.name;
const MODE_NO_KEY = `${DRIVERS.sim.name} (no API key)`;
/** a key is configured, but Grok did not answer this one and the simulation stood in */
const MODE_FALLBACK = `${DRIVERS.sim.name} (Grok API unavailable)`;

/** Wide screens dock the panel beside the page; below xl it overlays the page as a modal panel. */
const DOCKED_QUERY = "(min-width: 80rem)";

/** The [id] segment when the employee is looking at /employee/clients/[id]. */
function clientIdFromPath(pathname: string): string | undefined {
  const match = /^\/employee\/clients\/([^/]+)/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function firstName(name: string): string {
  return name.replace(/^Dr\.?\s+/i, "").trim().split(/\s+/)[0] ?? name;
}

export function GrokAssistant({
  portal,
  className,
}: {
  portal: Portal;
  /** positions the docked panel (xl and up); the client shell pins it under its top bar */
  className?: string;
}) {
  const { isOpen, close, prefill } = useAssistant();
  const { client, meta } = usePortal();
  const pathname = usePathname() ?? "";
  const persona = PERSONA[portal];
  const starters = portal === "employee" && clientIdFromPath(pathname) ? CLIENT_PAGE_STARTERS : persona.starters;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** bumped by "New chat" so a reply to an abandoned conversation is dropped */
  const generation = useRef(0);
  const nextId = useRef(1);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLFormElement | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  // Below xl the panel covers the page (scrim and all), so it acts as a modal dialog: Tab stays inside it and Escape
  // closes it wherever focus is. Docked beside the page from xl, it is an ordinary side panel.
  const docked = useMediaQuery(DOCKED_QUERY);
  const overlay = isOpen && !docked;
  useFocusTrap(panelRef, overlay, close);
  // Closing hands focus back to whatever opened the panel (the "Ask Grok" toggle, or a page's "Ask Grok why").
  useReturnFocus(isOpen, { fallback: () => document.querySelector<HTMLElement>("[data-ask-grok-toggle]") });

  /** The composer's textarea (rendered by the vendored PromptInput, which owns its ref). */
  const field = (): HTMLTextAreaElement | null => composerRef.current?.querySelector("textarea") ?? null;

  // A prefilled question arrives with open(prefill): put it in the box once per open, never auto-send.
  const openKey = isOpen ? `open:${prefill ?? ""}` : "closed";
  const [handledKey, setHandledKey] = useState("closed");
  if (openKey !== handledKey) {
    setHandledKey(openKey);
    if (isOpen && prefill) setInput(prefill);
  }

  // Autofocus on open (and when a new prefill lands), caret at the end.
  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const el = composerRef.current?.querySelector("textarea");
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, prefill]);

  // Keep the newest message in view. Only the transcript scrolls: the page behind the panel stays where it is.
  useEffect(() => {
    if (!isOpen) return;
    const el = transcriptRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 0 ? "smooth" : "auto" });
  }, [isOpen, messages.length, pending, error]);

  const request = useCallback(
    async (history: ChatMessage[]) => {
      const mine = generation.current;
      setPending(true);
      setError(null);
      const turns: ChatTurn[] = history.map((message) => ({ role: message.role, content: message.content }));
      try {
        const reply =
          portal === "client"
            ? await clientApi.chat(turns, pathname)
            : await employeeApi.chat(turns, pathname, clientIdFromPath(pathname));
        if (mine !== generation.current) return;
        const id = nextId.current++;
        setMessages((prev) => [...prev, { id, role: "assistant", content: reply.reply ?? "", reply }]);
      } catch (err) {
        if (mine !== generation.current) return;
        setError(err instanceof Error && err.message ? err.message : "Grok could not answer just now.");
      } finally {
        if (mine === generation.current) setPending(false);
      }
    },
    [portal, pathname],
  );

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || pending) return;
    const history: ChatMessage[] = [...messages, { id: nextId.current++, role: "user", content: trimmed }];
    setMessages(history);
    setInput("");
    void request(history);
    field()?.focus({ preventScroll: true });
  };

  const retry = () => {
    if (pending || messages.length === 0) return;
    void request(messages);
  };

  const newChat = () => {
    generation.current += 1;
    setMessages([]);
    setInput("");
    setError(null);
    setPending(false);
    field()?.focus({ preventScroll: true });
  };

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(input);
    }
  };

  if (!isOpen) return null;

  const lastAssistantId = [...messages].reverse().find((message) => message.role === "assistant")?.id;
  const canSend = input.trim().length > 0 && !pending;
  // The chat endpoint calls the Grok API only when a key is configured; otherwise the simulation answers, and the
  // copy says where the answers come from instead of naming Grok.
  const live = meta.ai.grok_api;
  const controller = client?.controller_name ? firstName(client.controller_name) : "your controller";
  const footnote =
    portal === "client"
      ? live
        ? `Grok answers from your books. For tax or legal questions it connects you with ${controller}.`
        : `Answers come from your books. For tax or legal questions, ask ${controller}.`
      : live
        ? "Grok reads across every client. It can draft; it never approves or sends for you."
        : "Answers come from every client's books. The assistant can draft, but it never approves or sends for you.";
  const answerMode = (reply: ChatReply) => (reply.mode === "grok_api" ? MODE_LIVE : live ? MODE_FALLBACK : MODE_NO_KEY);

  return (
    <>
      <style>{`@keyframes arbor-grok-in{from{transform:translateX(28px);opacity:0}to{transform:none;opacity:1}}`}</style>
      <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 animate-fade-in bg-scrim xl:hidden" />
      <div
        ref={panelRef}
        role={overlay ? "dialog" : "complementary"}
        aria-modal={overlay ? true : undefined}
        aria-label="Grok assistant"
        data-grok-panel=""
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
        style={{ animation: "arbor-grok-in 180ms ease-out" }}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-line bg-surface text-ink shadow-float sm:w-[26rem] sm:border-l xl:static xl:z-auto xl:w-[25rem] xl:shrink-0 xl:shadow-none",
          className,
        )}
      >
        {/* header */}
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-line pl-4 pr-2">
          <BotAvatar bot={persona.bot} size="sm" />
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <p className="shrink-0 text-[0.8125rem] font-semibold tracking-tight text-ink">Ask Grok</p>
            <p className="truncate text-xs text-ink-3" title={persona.subtitle}>
              {persona.name}
            </p>
          </div>
          <button
            type="button"
            onClick={newChat}
            disabled={messages.length === 0 && !error && !pending && input.length === 0}
            title="Start a new conversation"
            className="ui-btn ui-btn-ghost ui-btn-sm"
          >
            <span className="ui-btn-icon" aria-hidden="true">
              <SquarePen />
            </span>
            New chat
          </button>
          <IconButton label="Close Grok" size="sm" icon={<X />} onClick={close} />
        </div>

        {/* conversation */}
        <div ref={transcriptRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5" aria-live="polite">
          {messages.length === 0 && !pending && !error ? (
            <div>
              <h2 className="text-[0.9375rem] font-semibold tracking-tight text-ink">{persona.heading}</h2>
              <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">{live ? persona.blurb : persona.blurbOffline}</p>
              <p className="ui-label mt-7">Try asking</p>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {starters.map((starter) => (
                  <li key={starter}>
                    <button
                      type="button"
                      onClick={() => send(starter)}
                      className="group flex w-full items-center justify-between gap-3 py-2.5 text-left text-[0.8125rem] text-ink-2 outline-offset-[-2px] transition-colors hover:text-ink"
                    >
                      <span>{starter}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-ink-4 transition-colors group-hover:text-ink-2"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ol className="space-y-5">
              {messages.map((message) =>
                message.role === "user" ? (
                  <li key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[var(--r-card)] border border-line bg-well px-3 py-2 text-sm leading-relaxed text-ink">
                      {message.content}
                    </div>
                  </li>
                ) : (
                  <li key={message.id} className="flex items-start gap-2.5">
                    <BotAvatar bot={persona.bot} size="sm" />
                    <div className="min-w-0 flex-1">
                      {/* the answer and its look-ups are API prose: their ISO dates read as "Nov 24", like every date here */}
                      <Markdown text={readableText(message.content)} className="break-words pt-px" />
                      <div className="mt-2.5 space-y-1">
                        {(message.reply.tool_calls ?? []).map((call, index) => (
                          <p
                            key={`${call.name}-${index}`}
                            title={call.name}
                            className="flex items-start gap-1.5 text-xs leading-[1.125rem] text-ink-3"
                          >
                            <Search className="mt-[0.1875rem] h-3 w-3 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
                            <span className="min-w-0 break-words">Looked up: {readableText(call.summary)}</span>
                          </p>
                        ))}
                        <p className="flex items-center gap-1.5 text-[0.6875rem] leading-4 text-ink-3">
                          <Marker tone={message.reply.mode === "grok_api" ? "accent" : "idle"} />
                          {answerMode(message.reply)}
                        </p>
                      </div>
                      {message.id === lastAssistantId &&
                        !pending &&
                        !error &&
                        (message.reply.suggestions ?? []).length > 0 && (
                          <ul className="mt-3 border-t border-line pt-1.5">
                            {(message.reply.suggestions ?? []).map((suggestion) => (
                              <li key={suggestion}>
                                <button
                                  type="button"
                                  onClick={() => send(suggestion)}
                                  className="group -mx-1.5 flex w-[calc(100%+0.75rem)] items-start gap-2 rounded-[calc(var(--r-ctl)-2px)] px-1.5 py-1.5 text-left text-[0.8125rem] leading-5 text-ink-2 outline-offset-[-2px] transition-colors hover:bg-hover hover:text-ink"
                                >
                                  <CornerDownRight
                                    className="mt-[0.1875rem] h-3.5 w-3.5 shrink-0 text-ink-4 transition-colors group-hover:text-ink-3"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">{suggestion}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                    </div>
                  </li>
                ),
              )}
              {pending && (
                <li className="flex items-center gap-2.5">
                  <BotAvatar bot={persona.bot} size="sm" />
                  <span role="status" aria-label="Grok is thinking" className="inline-flex text-ink-2">
                    <ThoughtLine working label="Thinking…" glyph="none" collapsible={false} />
                  </span>
                </li>
              )}
              {error && !pending && (
                <li>
                  <div role="alert" className="ui-callout ui-tone-rose px-3.5 py-3">
                    <p className="text-[0.8125rem] font-medium leading-5 text-ink">Grok could not answer that</p>
                    <p className="mt-0.5 break-words text-xs leading-[1.125rem] text-ink-2">{error}</p>
                    <Button size="sm" variant="secondary" icon={<RotateCcw />} onClick={retry} className="mt-2.5">
                      Try again
                    </Button>
                  </div>
                </li>
              )}
            </ol>
          )}
        </div>

        {/* composer */}
        <form
          ref={composerRef}
          className="shrink-0 border-t border-line px-3 pb-3 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            send(input);
          }}
          // An Enter that only confirms an IME composition is left alone: it must neither send nor be cancelled.
          onKeyDownCapture={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing) event.stopPropagation();
          }}
        >
          <label htmlFor={`grok-input-${portal}`} className="sr-only">
            Message Grok
          </label>
          <PromptInput value={input} onValueChange={setInput} maxHeight={COMPOSER_MAX_HEIGHT} className="p-1.5 shadow-none">
            <PromptInputTextarea
              id={`grok-input-${portal}`}
              placeholder={persona.placeholder}
              onKeyDown={onComposerKey}
              className="min-h-9 rounded-none px-2 py-1.5 leading-relaxed"
            />
            <PromptInputActions className="justify-between gap-3 pl-2 pt-1">
              <span className="min-w-0 truncate text-[0.6875rem] text-ink-3">
                Enter to send<span className="hidden sm:inline"> · Shift+Enter for a new line</span>
              </span>
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Send message"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[calc(var(--r-ctl)-1px)] bg-invert text-on-invert transition-[background-color,color,opacity] disabled:cursor-not-allowed disabled:bg-hover disabled:text-ink-4"
              >
                {pending ? <Spinner className="h-3.5 w-3.5" /> : <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
              </button>
            </PromptInputActions>
          </PromptInput>
          <p className="mt-2.5 px-1 text-[0.6875rem] leading-4 text-ink-3">{footnote}</p>
          <p className="mt-1.5 flex items-center gap-1.5 px-1 text-[0.6875rem] leading-4 text-ink-3">
            <Marker tone={live ? "accent" : "idle"} />
            {live ? (
              <span>
                {MODE_LIVE}
                {meta.ai.model ? " · " : ""}
                {meta.ai.model ? <span className="font-mono">{meta.ai.model}</span> : null}
              </span>
            ) : (
              <span>{MODE_NO_KEY}</span>
            )}
          </p>
        </form>
      </div>
    </>
  );
}
