"use client";

import { cn } from "@/lib/utils";

export interface FilterOption {
  id: string;
  label: string;
  /** shown after the label; null / undefined hides it */
  count?: number | null;
}

/**
 * A single-choice filter for a list: one well-coloured track of toggle buttons (`aria-pressed`) with the chosen
 * segment raised on it, the same control as the filters on Workflows and Knowledge > Rules. Counts are mono figures in
 * a passing ink (ink-3 on the track, ink-2 on the raised segment). It never scrolls by itself: put it in a bar that
 * scrolls sideways (`PanelBar scroll`) when it may be wider than the panel.
 */
export function SegmentedFilter({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
  /** accessible name of the group, e.g. "Filter tasks by status" */
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-[var(--r-ctl)] border border-line bg-well p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.id === value;
        const hasCount = option.count !== null && option.count !== undefined;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[calc(var(--r-ctl)-2px)] px-2.5 text-[0.8125rem] font-medium leading-none transition-colors -outline-offset-2",
              active ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-ink-3 hover:bg-hover hover:text-ink",
            )}
          >
            {option.label}
            {hasCount ? (
              <span className={cn("font-mono text-[0.6875rem] font-normal tabular-nums", active ? "text-ink-2" : "text-ink-3")}>
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
