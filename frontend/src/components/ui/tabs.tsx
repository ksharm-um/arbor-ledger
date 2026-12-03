"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/format";
import { TONE_CLASS, type Tone } from "./tone";

export interface TabItem {
  id: string;
  label: string;
  /** shown after the label; null, undefined and 0 hide it */
  count?: number | null;
  /**
   * Colours the count when it says whose move it is (e.g. "blue" for a client's to-dos, "amber" for work waiting on
   * the employee). Counts are neutral otherwise, selected or not.
   */
  countTone?: Tone;
  icon?: ReactNode;
  disabled?: boolean;
}

type Overflow = "start" | "end" | "both" | undefined;

/** A move the user asked for glides; with reduced motion it is an instant jump. */
function glide(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}

/**
 * A strip only a little too wide for its box takes a tighter padding (0.5rem a side instead of 0.75rem) when that makes
 * it fit, so it never shows a chevron and a fade to scroll a few pixels. The choice is `data-fit="tight"` on the list,
 * which the tabs' classes read. Both paddings are measured (not estimated), so the choice cannot flip back and forth,
 * and the scroll position is put back if trying the tight padding moved it.
 */
function fitTabs(list: HTMLElement): void {
  const tabs = list.querySelectorAll<HTMLElement>('[role="tab"]');
  if (tabs.length === 0) return;
  const used = () => tabs[tabs.length - 1].getBoundingClientRect().right - tabs[0].getBoundingClientRect().left;
  const left = list.scrollLeft;
  delete list.dataset.fit;
  if (used() - list.clientWidth > 1) {
    list.dataset.fit = "tight";
    if (used() - list.clientWidth > 1) delete list.dataset.fit; // too wide either way: it scrolls, at the usual padding
  }
  if (list.scrollLeft !== left) list.scrollLeft = left;
}

/** Which edges of the list have more tabs beyond them: drives the fades and the chevron buttons. */
function overflowOf(list: HTMLElement): Overflow {
  const max = list.scrollWidth - list.clientWidth;
  const start = max > 1 && list.scrollLeft > 1;
  const end = max > 1 && list.scrollLeft < max - 1;
  return start && end ? "both" : start ? "start" : end ? "end" : undefined;
}

/**
 * Where the list should be scrolled for the selected tab to sit clear of the edge fades and chevrons: the nearest such
 * position to where it is now, or an end of the list when that is less than a fade's width away (an end has no fade).
 * The room kept at each edge is the list's `scroll-padding`, which globals.css sets from the fade's own width.
 * `null` when the list does not scroll.
 */
function revealTarget(list: HTMLElement): number | null {
  const max = list.scrollWidth - list.clientWidth;
  const tab = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (!tab || max <= 1) return null;
  const style = window.getComputedStyle(list);
  const roomStart = Number.parseFloat(style.scrollPaddingLeft) || 0;
  const roomEnd = Number.parseFloat(style.scrollPaddingRight) || 0;
  // the tab's edges in the list's scroll coordinates (rects, not the rounded offsetLeft / offsetWidth)
  const origin = list.getBoundingClientRect().left + list.clientLeft - list.scrollLeft;
  const rect = tab.getBoundingClientRect();
  const start = rect.left - origin;
  const end = rect.right - origin;
  // rounded outward, so the room is never a sub-pixel short
  const least = Math.ceil(end + roomEnd - list.clientWidth); // any further left and the end fade covers the tab
  const most = Math.floor(start - roomStart); // any further right and the start fade covers it
  // the nearest position between the two; a tab too wide for the gap keeps its start (its label) in view
  let target = Math.min(Math.max(list.scrollLeft, least), most);
  if (target < roomStart && least <= 0) target = 0;
  else if (target > max - roomEnd && most >= max) target = max;
  return Math.min(max, Math.max(0, target));
}

/** Whether the list already shows the selected tab the way `revealTarget` would leave it. */
function showsSelected(list: HTMLElement): boolean {
  const target = revealTarget(list);
  return target === null || Math.abs(target - list.scrollLeft) < 1;
}

function reveal(list: HTMLElement, behavior: ScrollBehavior): void {
  const target = revealTarget(list);
  if (target !== null && Math.abs(target - list.scrollLeft) >= 1) list.scrollTo({ left: target, behavior });
}

/**
 * Underline tabs. The selected tab is marked in ink (an underline and full-strength text). When the list is wider
 * than its box (phones, narrow panels) it scrolls sideways: the clipped edge fades out and a chevron button there
 * scrolls it. The selected tab is always shown clear of the fade: at once on first render and when the value changes
 * from outside (a link, the URL hash), with a glide when it was chosen in the strip, and again whenever the strip or
 * its tabs resize (the web font arrives, a count loads, the column narrows) unless the user has scrolled it out of view.
 * Arrow keys, Home and End move between tabs.
 */
export function Tabs({
  tabs,
  value,
  onChange,
  className,
  label,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** goes on the outer box (margins, padding, flex sizing; `border-b-0` drops the baseline) */
  className?: string;
  /** accessible name for the tab list */
  label?: string;
}) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<Overflow>(undefined);
  /** keep the selected tab in view through resizes: true while it is in view, false once the user scrolls it away */
  const followRef = useRef(true);
  /** the tab just chosen in the strip itself (click or arrow key): the move to it glides, every other move is instant */
  const chosenRef = useRef<string | null>(null);
  // re-measure when the tabs' text changes (a count arrives, a label is renamed)
  const layoutKey = tabs.map((tab) => `${tab.id}:${tab.label}:${tab.count ?? ""}`).join("|");

  // Fit the strip and follow it as it scrolls and resizes; the tabs are observed too, since their width changes when
  // the web font arrives. Layout effects throughout, so the first paint already has the selected tab in place with the
  // right fades. (A scroll event lands before the resize observer of the same frame, so `follow` is current there.)
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const next = overflowOf(list);
      setOverflow((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      followRef.current = showsSelected(list);
      measure();
    };
    const onResize = () => {
      fitTabs(list);
      if (followRef.current) reveal(list, "instant");
      measure();
    };
    onResize();
    list.addEventListener("scroll", onScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
    if (observer) {
      observer.observe(list);
      for (const child of Array.from(list.children)) observer.observe(child);
    }
    return () => {
      list.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [layoutKey]);

  // Show the selected tab when the value changes: at once, or with a glide when it was chosen in the strip.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const behavior = chosenRef.current === value ? glide() : "instant";
    chosenRef.current = null;
    followRef.current = true;
    reveal(list, behavior);
    const next = overflowOf(list);
    setOverflow((prev) => (prev === next ? prev : next));
  }, [value]);

  /** A tab chosen in the strip. Choosing the selected tab again brings it back into view if it was scrolled away. */
  const choose = (id: string) => {
    const list = listRef.current;
    if (id === value) {
      followRef.current = true;
      if (list) reveal(list, glide());
    } else {
      chosenRef.current = id;
    }
    onChange(id);
  };

  const scrollByPage = (direction: -1 | 1) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * Math.max(120, list.clientWidth * 0.7), behavior: glide() });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = tabs.filter((t) => !t.disabled);
    if (enabled.length === 0) return;
    const index = enabled.findIndex((t) => t.id === value);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % enabled.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + enabled.length) % enabled.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = enabled.length - 1;
    else return;
    event.preventDefault();
    const target = enabled[next];
    if (!target) return;
    choose(target.id);
    const el = listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(target.id)}"]`);
    // the strip glides to the tab once it is selected; a focus scroll would jump there first, and could move the page
    el?.focus({ preventScroll: true });
  };

  return (
    <div className={cn("ui-tabs relative max-w-full", className)}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        data-overflow={overflow}
        className="ui-tabs-list group/tabs no-scrollbar relative flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-well p-1"
      >
        {tabs.map((tab) => {
          const active = tab.id === value;
          const hasCount = typeof tab.count === "number" && tab.count !== 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${baseId}-${tab.id}`}
              data-tab-id={tab.id}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => choose(tab.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-[0.84375rem] font-medium tracking-tight outline-offset-[-2px] transition-colors group-data-[fit=tight]/tabs:px-2",
                active ? "bg-surface text-accent-fg shadow-card" : "text-ink-2 hover:bg-hover hover:text-ink",
                tab.disabled && "cursor-not-allowed opacity-50 hover:border-transparent hover:text-ink-3",
              )}
            >
              {tab.icon ? (
                <span className="flex shrink-0 [&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">
                  {tab.icon}
                </span>
              ) : null}
              {tab.label}
              {hasCount ? (
                <span
                  className={cn(
                    "inline-flex min-w-5 items-center justify-center rounded-[5px] px-1 font-mono text-[0.65625rem] font-medium leading-[1.125rem] tabular-nums",
                    tab.countTone
                      ? cn(TONE_CLASS[tab.countTone], "bg-[var(--tone-bg)] text-[var(--tone-fg)]")
                      : active
                        ? "bg-well text-ink-2"
                        : "bg-well text-ink-3",
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {/* pointer helpers only: keyboard users move with the arrow keys, which also scroll the list */}
      {overflow === "start" || overflow === "both" ? (
        <ScrollChevron side="start" onClick={() => scrollByPage(-1)} />
      ) : null}
      {overflow === "end" || overflow === "both" ? <ScrollChevron side="end" onClick={() => scrollByPage(1)} /> : null}
    </div>
  );
}

function ScrollChevron({ side, onClick }: { side: "start" | "end"; onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className={cn(
        "absolute inset-y-0 flex w-[var(--tabs-chevron)] items-center justify-center rounded-[var(--r-ctl)] text-ink-3 transition-colors hover:bg-hover hover:text-ink",
        side === "start" ? "left-0" : "right-0",
      )}
    >
      {side === "start" ? (
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      ) : (
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      )}
    </button>
  );
}
