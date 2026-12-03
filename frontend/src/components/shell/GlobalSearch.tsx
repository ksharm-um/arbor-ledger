"use client";

/**
 * Employee search. The command bar shows a quiet field; pressing it (or "/" or Ctrl/Cmd+K anywhere) opens a centred
 * command palette built on the vendored cmdk primitives. An empty query offers the seven destinations as "Go to"
 * commands; two characters or more search clients, workflows, documents, bills, vendors and rules.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  Building2,
  CornerDownLeft,
  FileText,
  Receipt,
  RotateCcw,
  Search,
  Store,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { statusInfo } from "@/components/domain";
import { Spinner } from "@/components/ui";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/vendor/registry/command";
import { employeeApi } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { useTheme } from "@/lib/theme";
import type { SearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EMPLOYEE_DESTINATIONS, EMPLOYEE_MESSAGES, type Destination } from "./nav";
import { useDismiss } from "./parts";

type ResultType = SearchResult["type"];

const TYPE_ORDER: ResultType[] = ["client", "workflow", "document", "bill", "vendor", "rule"];

const TYPE_META: Record<ResultType, { label: string; icon: LucideIcon }> = {
  client: { label: "Clients", icon: Building2 },
  workflow: { label: "Workflows", icon: Workflow },
  document: { label: "Documents", icon: FileText },
  bill: { label: "Bills", icon: Receipt },
  vendor: { label: "Vendors", icon: Store },
  rule: { label: "Rules", icon: BookOpen },
};

const SEARCH_LABEL = "Search clients, workflows, documents, bills, vendors and rules";
const PLACEHOLDER = "Search clients, workflows, bills…";

interface Outcome {
  query: string;
  attempt: number;
  items: SearchResult[];
  error: string | null;
}

const ITEM_CLASS = "group/row gap-3 px-2.5 py-2";

/** The status vocabulary of each result type that carries one in its subtitle. */
const STATUS_KIND: Partial<Record<ResultType, Parameters<typeof statusInfo>[0]>> = {
  workflow: "workflow",
  document: "doc",
  bill: "bill",
  rule: "rule",
};

/**
 * The search API writes subtitles as "WF-2017 - Kerrytown Coffee Roasters - awaiting_client". Shown here as
 * "Kerrytown Coffee Roasters · Waiting on client": the id is already on the right in mono, and a status code becomes
 * the label the rest of the portal uses for it.
 */
function readableSubtitle(item: SearchResult): string {
  if (!item.subtitle) return "";
  const kind = STATUS_KIND[item.type];
  return item.subtitle
    .split(" - ")
    .map((part) => part.trim())
    .filter((part) => part && part !== item.id)
    .map((part) => (kind && /^[a-z]+(?:_[a-z]+)*$/.test(part) ? statusInfo(kind, part, "employee").label : part))
    .join(" · ");
}

/** A modal dialog other than the palette is open (a kit dialog or drawer, the Ask Grok overlay): it owns the keyboard. */
function otherModalOpen(palette: HTMLElement | null): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).some(
    (el) => el !== palette && el.getClientRects().length > 0,
  );
}

function subscribeNever(): () => void {
  return () => {};
}

/** "⌘K" on Apple keyboards, "Ctrl K" elsewhere. Resolved on the client only. */
function useShortcutHint(): string {
  const apple = useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
    () => false,
  );
  return apple ? "⌘K" : "Ctrl K";
}

export function GlobalSearch({ className }: { className?: string }) {
  const router = useRouter();
  const theme = useTheme();
  const shortcut = useShortcutHint();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  /** what had focus when the palette opened, so closing it hands focus back */
  const returnFocus = useRef<HTMLElement | null>(null);

  const term = query.trim();
  const debounced = useDebounced(term, 220);
  const searchable = term.length >= 2;

  useEffect(() => {
    if (debounced.length < 2) return;
    let cancelled = false;
    employeeApi
      .search(debounced)
      .then((items) => {
        if (!cancelled) setOutcome({ query: debounced, attempt, items: items ?? [], error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setOutcome({
            query: debounced,
            attempt,
            items: [],
            error: err instanceof Error && err.message ? err.message : "Search failed.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, attempt]);

  const openPalette = () => {
    const active = document.activeElement;
    returnFocus.current = active instanceof HTMLElement && active !== document.body ? active : triggerRef.current;
    setOpen(true);
  };

  const closePalette = () => {
    setOpen(false);
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target && document.contains(target)) target.focus({ preventScroll: true });
  };

  // Cmd/Ctrl+K or "/" opens the palette from anywhere (and puts the caret back in it when it is already open). While
  // another modal dialog is open (a confirmation, a drawer, the Ask Grok overlay) the shortcuts are ignored: that
  // dialog keeps Tab and Escape, and the palette never opens on top of it.
  const shortcutRef = useRef({ open, openPalette });
  useEffect(() => {
    shortcutRef.current = { open, openPalette };
  });
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      const combo = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!combo && !slash) return;
      if (shortcutRef.current.open) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (otherModalOpen(panelRef.current)) {
        // keep Ctrl/Cmd+K from reaching the browser's own shortcut; "/" stays an ordinary key
        if (combo) event.preventDefault();
        return;
      }
      event.preventDefault();
      shortcutRef.current.openPalette();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Focus the field when the palette opens; a query kept from last time is selected so typing replaces it.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useDismiss(panelRef, open, closePalette);

  const settled = searchable && outcome !== null && outcome.query === term && outcome.attempt === attempt;
  const loading = searchable && !settled;
  const error = settled ? outcome.error : null;

  // Results grouped by type, in a fixed order; they come first so Enter opens the first result, as before.
  const groups = settled && !error
    ? TYPE_ORDER.map((type) => ({ type, items: outcome.items.filter((item) => item.type === type) })).filter(
        (group) => group.items.length > 0,
      )
    : [];
  const resultCount = groups.reduce((sum, group) => sum + group.items.length, 0);

  // Destinations: all seven for an empty query, the matching ones after a search has settled.
  const needle = term.toLowerCase();
  const destinations: Destination[] =
    term.length === 0
      ? [...EMPLOYEE_DESTINATIONS, EMPLOYEE_MESSAGES]
      : settled
        ? [...EMPLOYEE_DESTINATIONS, EMPLOYEE_MESSAGES].filter((item) => item.label.toLowerCase().includes(needle))
        : [];
  /** everything listed for a search: the records found plus the matching "Go to" destinations */
  const shownCount = resultCount + destinations.length;

  const leave = () => {
    returnFocus.current = null;
    setOpen(false);
    setQuery("");
  };

  const go = (result: SearchResult) => {
    leave();
    router.push(result.link);
  };

  const goTo = (destination: Destination) => {
    leave();
    router.push(destination.href);
  };

  const onCommandKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePalette();
    }
  };

  // Keep Tab inside the palette while it is open.
  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const panel = panelRef.current;
    if (!panel) return;
    const stops = Array.from(panel.querySelectorAll<HTMLElement>("input, button:not([disabled]), a[href]")).filter(
      (el) => el.getClientRects().length > 0,
    );
    if (stops.length === 0) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPalette}
        aria-label={SEARCH_LABEL}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+K Meta+K /"
        className={cn(
          "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-[var(--r-ctl)] border border-line bg-field pl-2.5 pr-1.5 text-left text-[0.8125rem] text-ink-3 transition-colors hover:border-line-2 hover:text-ink-2",
          className,
        )}
      >
        <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className={cn("min-w-0 flex-1 truncate", query && "text-ink-2")}>{query || PLACEHOLDER}</span>
        <span className="ui-kbd hidden shrink-0 sm:inline-flex" aria-hidden="true">
          {shortcut}
        </span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div data-theme={theme} className="contents">
              <div className="fixed inset-0 z-[60] flex items-start justify-center p-3 sm:px-4 sm:pt-[12vh]">
                <div aria-hidden="true" className="absolute inset-0 animate-fade-in bg-scrim backdrop-blur-[2px]" />
                <div
                  ref={panelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Search"
                  onKeyDown={onPanelKeyDown}
                  className="relative w-full max-w-[40rem] animate-slide-up overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-raised text-ink shadow-float"
                >
                  <Command label={SEARCH_LABEL} shouldFilter={false} loop vimBindings={false} onKeyDown={onCommandKeyDown} className="h-auto rounded-none">
                    <div className="relative [&_[data-slot=command-input-wrapper]]:h-[3.25rem] [&_[data-slot=command-input-wrapper]]:gap-3 [&_[data-slot=command-input-wrapper]]:px-4">
                      <CommandInput
                        ref={inputRef}
                        value={query}
                        onValueChange={setQuery}
                        placeholder={PLACEHOLDER}
                        className="h-[3.25rem] pr-28 text-base sm:text-[0.9375rem]"
                      />
                      <div className="absolute inset-y-0 right-3 flex items-center gap-1.5">
                        {loading && <Spinner className="h-3.5 w-3.5 text-ink-3" />}
                        {query ? (
                          <button
                            type="button"
                            aria-label="Clear search"
                            onClick={() => {
                              setQuery("");
                              inputRef.current?.focus();
                            }}
                            className="ui-iconbtn ui-iconbtn-sm"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        ) : null}
                        <span className="ui-kbd hidden sm:inline-flex" aria-hidden="true">
                          esc
                        </span>
                        <button type="button" onClick={closePalette} className="ui-btn ui-btn-ghost ui-btn-sm sm:hidden">
                          Close
                        </button>
                      </div>
                    </div>

                    <CommandList label="Search results" className="max-h-[min(25rem,calc(100dvh_-_12rem))] scroll-py-2 p-1.5">
                      {term.length === 1 ? (
                        <div className="px-2.5 py-4">
                          <p className="text-[0.8125rem] font-medium text-ink">Search the whole firm</p>
                          <p className="mt-0.5 text-xs leading-[1.125rem] text-ink-3">
                            Type at least 2 characters to find clients, workflows, documents, bills, vendors and rules.
                          </p>
                        </div>
                      ) : loading ? (
                        <div role="status" className="flex items-center gap-2 px-2.5 py-5 text-[0.8125rem] text-ink-3">
                          <Spinner className="h-3.5 w-3.5" /> Searching for &ldquo;{term}&rdquo;
                        </div>
                      ) : error ? (
                        <div role="alert" className="px-2.5 py-4">
                          <p className="text-[0.8125rem] font-medium text-danger-fg">Search is unavailable</p>
                          <p className="mt-0.5 break-words text-xs leading-[1.125rem] text-ink-3">{error}</p>
                          <button
                            type="button"
                            onClick={() => setAttempt((value) => value + 1)}
                            className="ui-btn ui-btn-secondary ui-btn-sm mt-3"
                          >
                            <span className="ui-btn-icon" aria-hidden="true">
                              <RotateCcw />
                            </span>
                            Try again
                          </button>
                        </div>
                      ) : searchable && resultCount === 0 && destinations.length === 0 ? (
                        <div className="px-2.5 py-5">
                          <p className="text-[0.8125rem] font-medium text-ink">No results</p>
                          <p className="mt-0.5 text-xs leading-[1.125rem] text-ink-3">
                            Nothing matches &ldquo;{term}&rdquo;. Try a client name, vendor, invoice number or workflow id.
                          </p>
                        </div>
                      ) : null}

                      {groups.map((group) => {
                        const meta = TYPE_META[group.type];
                        const Icon = meta.icon;
                        return (
                          <CommandGroup key={group.type} heading={meta.label}>
                            {group.items.map((item) => {
                              const subtitle = readableSubtitle(item);
                              return (
                                <CommandItem
                                  key={`${item.type}-${item.id}`}
                                  value={`${item.type}-${item.id}`}
                                  onSelect={() => go(item)}
                                  className={ITEM_CLASS}
                                >
                                  <Icon strokeWidth={1.75} aria-hidden="true" />
                                  {/* on the highlighted row (its hover wash) the quiet lines step up to ink-2, so they keep 4.5:1 */}
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[0.8125rem] font-medium leading-[1.125rem] text-ink">{item.title}</span>
                                    {subtitle && (
                                      <span className="block truncate text-xs leading-[1.125rem] text-ink-3 group-data-[selected=true]/row:text-ink-2">
                                        {subtitle}
                                      </span>
                                    )}
                                  </span>
                                  <span className="shrink-0 font-mono text-[0.6875rem] text-ink-3 group-data-[selected=true]/row:text-ink-2">{item.id}</span>
                                  <CornerDownLeft
                                    aria-hidden="true"
                                    strokeWidth={1.75}
                                    className="size-3.5 text-ink-3 opacity-0 group-data-[selected=true]/row:opacity-100"
                                  />
                                </CommandItem>
                              );
                            })}
                          </CommandGroup>
                        );
                      })}

                      {destinations.length > 0 ? (
                        <CommandGroup heading="Go to">
                          {destinations.map((destination) => {
                            const Icon = destination.icon;
                            return (
                              <CommandItem
                                key={destination.href}
                                value={`goto-${destination.href}`}
                                onSelect={() => goTo(destination)}
                                className={ITEM_CLASS}
                              >
                                <Icon strokeWidth={1.75} aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium leading-[1.125rem] text-ink">
                                  {destination.label}
                                </span>
                                <CornerDownLeft
                                  aria-hidden="true"
                                  strokeWidth={1.75}
                                  className="size-3.5 text-ink-3 opacity-0 group-data-[selected=true]/row:opacity-100"
                                />
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      ) : null}
                    </CommandList>

                    <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-[0.6875rem] text-ink-3">
                      <span className="min-w-0 truncate tabular-nums">
                        {settled && !error
                          ? `${shownCount} result${shownCount === 1 ? "" : "s"}`
                          : "Type at least 2 characters to search the whole firm"}
                      </span>
                      <span className="sr-only">Up and Down to move, Enter to open, Escape to close.</span>
                      <span aria-hidden="true" className="ml-auto hidden shrink-0 items-center gap-3 sm:flex">
                        <span className="flex items-center gap-1">
                          <span className="ui-kbd">↑</span>
                          <span className="ui-kbd">↓</span>
                          to move
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="ui-kbd">↵</span>
                          to open
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="ui-kbd">esc</span>
                          to close
                        </span>
                      </span>
                    </div>
                  </Command>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
