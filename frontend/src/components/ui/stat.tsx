"use client";

import { Children, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/format";

export interface StatDelta {
  /** already formatted, e.g. "+4.2%" or "$1.2k" */
  value: string;
  direction: "up" | "down" | "flat";
  /**
   * Is this movement good news? Kept for compatibility; it no longer colours the mark. Colour in this interface
   * says whose move it is, so a delta is drawn in ink and its arrow (and the words read to screen readers) carry it.
   */
  good?: boolean;
}

export interface StatProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  delta?: StatDelta | null;
  icon?: ReactNode;
  /** makes the whole tile a link: a small arrow in its corner, a hover wash */
  href?: string;
  /** a small instrument: a SegmentBar, DotMeter, Sparkline ... By default it sits under the sub line, pinned to the foot of the tile */
  visual?: ReactNode;
  /** puts the visual straight under the number, above the sub line */
  visualFirst?: boolean;
  /** bare = no card surface, for stats laid out in a ruled strip (see StatStrip) */
  bare?: boolean;
  className?: string;
}

/** Movement marker: mono figure with an arrow, in ink. The arrow and the sr-only word carry the direction. */
export function DeltaMark({ delta, className }: { delta: StatDelta; className?: string }) {
  const Icon = delta.direction === "up" ? ArrowUpRight : delta.direction === "down" ? ArrowDownRight : Minus;
  const word = delta.direction === "up" ? "Up" : delta.direction === "down" ? "Down" : "No change";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-mono text-[0.71875rem] font-medium leading-4 tabular-nums tracking-tight",
        delta.direction === "flat" ? "text-ink-3" : "text-ink-2",
        className,
      )}
    >
      <Icon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
      <span className="sr-only">{word} </span>
      {delta.value}
    </span>
  );
}

/**
 * Instrument tile: small label, large tabular figure, optional movement, sub line and a small visual.
 * The parts carry `ui-stat-*` classes so a StatStrip can line them up across its cells.
 */
export function Stat({ label, value, sub, delta, icon, href, visual, visualFirst, bare, className }: StatProps) {
  const instrument = visual ? (
    <div className={cn("ui-stat-visual", visualFirst ? "mt-3" : "mt-auto pt-3")} data-first={visualFirst || undefined}>
      {visual}
    </div>
  ) : null;
  const body = (
    <>
      <div className="ui-stat-head flex items-start justify-between gap-2">
        {/* long labels wrap to a second line instead of being cut */}
        <p className="ui-label line-clamp-2 min-w-0" title={label}>
          {label}
        </p>
        {icon ? (
          <span
            className="mt-px flex shrink-0 text-ink-4 transition-colors group-hover:text-ink-2 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:stroke-[1.75]"
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="ui-stat-value mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="ui-figure text-[1.75rem]">{value}</span>
        {delta ? <DeltaMark delta={delta} /> : null}
      </div>
      {visualFirst ? instrument : null}
      {sub ? <div className="ui-stat-sub mt-2 text-xs leading-5 text-ink-3">{sub}</div> : null}
      {visualFirst ? null : instrument}
    </>
  );

  const surface = cn("ui-stat", !bare && "ui-card ui-card-pad");
  if (href) {
    return (
      <Link href={href} className={cn(surface, bare ? "ui-stat-link" : "ui-card-link", "group", className)}>
        {body}
        {/* a linked tile reads as a link before it is hovered; the corner keeps the label its full width */}
        {icon ? null : (
          <span className="ui-stat-arrow" aria-hidden="true">
            <ArrowUpRight strokeWidth={1.75} />
          </span>
        )}
      </Link>
    );
  }
  return <div className={cn(surface, className)}>{body}</div>;
}

export type StatStripColumns = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * A row of bare stats on one surface, separated by hairlines - the ledger-strip alternative to a grid of cards.
 * Children are usually `<Stat bare … />`; each child is one cell.
 *
 * The strip follows its own width (a container query), not the viewport, so it holds up beside the docked assistant:
 * two columns when narrow, then 3 or 4, then every figure on one row once each cell has room (about 10.5rem).
 * `columns` caps the figures per row (default: all of them); a strip that wraps uses rows of at most four.
 * A short last row is evened out so no cell is left empty, and the labels, figures and notes of the cells in a row
 * line up even when one label wraps to two lines.
 */
export function StatStrip({
  children,
  className,
  columns,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** the most figures on one row, 1-8. Default: the number of children */
  columns?: StatStripColumns;
  /** accessible name for the group, e.g. "This month in numbers" */
  label?: string;
}) {
  const count = Math.max(1, Children.toArray(children).length);
  let cols = Math.min(columns ?? count, count, 8);
  if (count > cols && cols > 4) cols = 4;
  return (
    <div role={label ? "group" : undefined} aria-label={label} className={cn("ui-card ui-strip", className)}>
      <div className="ui-strip-grid" data-cols={cols}>
        {children}
      </div>
    </div>
  );
}
