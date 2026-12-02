"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Classes for one cell of a FigureStrip, given to a kit `<Stat bare … />`: the surface and the padding. */
export const STRIP_CELL = "bg-surface px-4 py-3.5 sm:py-4";

/** Added to a cell that links somewhere: its hover, and a focus ring drawn inside the cell (the strip clips its edges). */
export const STRIP_LINK = "transition-colors hover:bg-surface-hover focus-visible:-outline-offset-2";

/**
 * One ruled strip of figures: a single surface with hairlines between the cells. The number of columns follows the
 * width of the strip itself (container queries), so it reads the same beside the docked assistant and on a phone.
 * `columns` sets the grid columns; spans on the cells must fill every row, or the hairline colour shows through.
 */
export function FigureStrip({ children, columns, className }: { children: ReactNode; columns: string; className?: string }) {
  return (
    <div className={cn("@container min-w-0", className)}>
      <div className="ui-card overflow-hidden">
        <div className={cn("grid gap-px bg-line", columns)}>{children}</div>
      </div>
    </div>
  );
}
