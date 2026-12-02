"use client";

import type { ReactNode } from "react";
import { DeltaMark, type StatDelta } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * Columns per number of cells, chosen by the width the strip really has (container queries), so a row never ends in
 * a lone cell and the strip keeps working while the Ask Grok panel takes width away from the page.
 */
const COLUMNS: Record<4 | 5 | 6, string> = {
  4: "grid-cols-2 @3xl:grid-cols-4",
  5: "grid-cols-2 @xl:grid-cols-6 @4xl:grid-cols-5",
  6: "grid-cols-2 @2xl:grid-cols-3 @5xl:grid-cols-6",
};

/** Five cells fold to 2 + 2 + 1 (the last one full width), then 3 + 2 on a six-column grid, then one row. */
const SPAN_OF_FIVE = [
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-3 @4xl:col-span-1",
  "col-span-2 @xl:col-span-3 @4xl:col-span-1",
];

/**
 * A Stat's note is its last child. Stretched to the bottom of the cell, it can pin an instrument (see NoteAndBar) to
 * the foot of the cell, so the notes of a row sit right under their numbers and the bars of a row line up.
 */
const NOTE_FILLS_CELL = "flex flex-col [&>:last-child]:flex [&>:last-child]:flex-1 [&>:last-child]:flex-col";

/**
 * The classes one cell of a NumberStrip needs: its surface, padding, a hover wash when it is a link, and its column
 * span. Pass them to the `Stat bare` (or any element) that sits directly in the strip. `notes`: every cell of the
 * strip has a note, and some carry a NoteAndBar.
 */
export function stripCell(count: 4 | 5 | 6, index: number, link = false, notes = false): string {
  return cn(
    "min-w-0 bg-surface p-4 @2xl:p-5",
    notes && NOTE_FILLS_CELL,
    link && "transition-colors hover:bg-surface-hover focus-visible:-outline-offset-2",
    count === 5 ? SPAN_OF_FIVE[index] : null,
  );
}

/**
 * A Stat note led by the change it explains: "+5.7%" on its own line under the figure, then "vs. $79,400 last month".
 * Pass it as the Stat's `sub` instead of using `delta`: beside the figure, a delta wraps under it in one narrow cell
 * and not in the next; here it sits in the same place in every cell, at every width.
 */
export function ChangeNote({ delta, note }: { delta: StatDelta | null; note: ReactNode }) {
  return (
    <>
      {delta ? (
        <p>
          <DeltaMark delta={delta} />
        </p>
      ) : null}
      <p>{note}</p>
    </>
  );
}

/** A Stat note with a small bar pinned to the foot of its cell (pass it as the Stat's `sub`, in a `notes` cell). */
export function NoteAndBar({ note, bar }: { note: ReactNode; bar: ReactNode }) {
  return (
    <>
      <div>{note}</div>
      <div className="mt-auto pt-3">{bar}</div>
    </>
  );
}

/**
 * A row of numbers on one surface with hairlines between them: the ledger-strip version of a group of stats.
 * The kit `StatStrip` switches layout on the viewport; this one follows its own width, which the client pages need
 * because the Ask Grok panel docks beside them. The hairlines are the 1px gaps of the grid showing the line colour.
 */
export function NumberStrip({
  count,
  children,
  label,
  className,
}: {
  /** how many cells the strip holds; picks the column layout */
  count: 4 | 5 | 6;
  children: ReactNode;
  /** an accessible name for the group, e.g. "This month in numbers" */
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("@container min-w-0", className)} role={label ? "group" : undefined} aria-label={label}>
      <div className="ui-card overflow-hidden">
        <div className={cn("grid gap-px bg-line", COLUMNS[count])}>{children}</div>
      </div>
    </div>
  );
}
