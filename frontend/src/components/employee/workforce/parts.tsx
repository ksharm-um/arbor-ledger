"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Plain text from the API in which `backticks` mark code (argument names, ids): the marked parts are set in mono and
 * the backticks are not shown. A backtick without a partner is kept as written.
 */
export function CodeText({ text }: { text: string }) {
  const parts = (text ?? "").split("`");
  // an odd number of backticks leaves the last opening one without a partner
  const unpaired = parts.length % 2 === 0;
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        if (unpaired && i === parts.length - 1) return <Fragment key={i}>{`\`${part}`}</Fragment>;
        return (
          <code key={i} className="font-mono text-xs text-ink">
            {part}
          </code>
        );
      })}
    </>
  );
}

/**
 * The bar at the top of a coordination panel: the filters on the left, a quiet read-out (a count, a legend, a
 * spinner) on the right. It wraps onto two lines when the panel is narrow; with `scroll` it stays one line and the
 * filters scroll sideways instead (for long filter rows whose read-out is short).
 */
export function PanelBar({
  children,
  meta,
  scroll = false,
  className,
}: {
  children?: ReactNode;
  meta?: ReactNode;
  scroll?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 sm:px-5",
        scroll ? "flex-nowrap" : "flex-wrap",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 items-center gap-2",
          // room for the focus ring inside the sideways scroller, and a short fade where a filter runs out of view
          scroll
            ? "no-scrollbar -m-1 flex-1 overflow-x-auto p-1 pr-7 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)]"
            : "flex-wrap",
        )}
      >
        {children}
      </div>
      {meta ? (
        <div className={cn("flex min-w-0 items-center gap-2 text-xs leading-5 text-ink-3", scroll ? "shrink-0" : "flex-wrap")}>
          {meta}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Wraps a bounded scroller (its first child: a scroll area, or a kit `Table` whose wrapper has a max height). While
 * there is more below, the last lines fade into the panel; at the end of the list the fade goes away. The fade takes
 * the surface colour, so put it on a surface (a `Panel`, a bordered box).
 */
export function ScrollFade({
  children,
  last = false,
  className,
}: {
  children: ReactNode;
  /** the scroller is the last thing in its panel: the fade follows the panel's rounded bottom corners */
  last?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = box.current?.firstElementChild;
    if (!(scroller instanceof HTMLElement)) return;
    const update = () => setMore(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 2);
    // the observer reports once by itself when it starts, then whenever the list grows or the area resizes
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div ref={box} className={cn("relative", className)}>
      {children}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-surface to-transparent transition-opacity duration-200",
          last && "rounded-b-[calc(var(--r-card)-1px)]",
          more ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}

/**
 * A bounded scroll area for a long list, so a feed never takes the page over. It is focusable, so the keyboard can
 * scroll it, and named for screen readers.
 */
export function ScrollArea({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <ScrollFade last>
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className={cn("max-h-[min(36rem,70dvh)] overflow-y-auto overscroll-contain -outline-offset-2", className)}
      >
        <div>{children}</div>
      </div>
    </ScrollFade>
  );
}
