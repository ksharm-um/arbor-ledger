"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number | null;
  icon?: ReactNode;
}

/**
 * A quiet segmented control for filters and sub-views (the kit's Tabs are reserved for page-level sections).
 * One well-coloured track, the chosen segment raised on it. Buttons carry `aria-pressed`; the group is named by
 * `label`. Scrolls sideways inside its own box when the column is narrower than the options. On a phone the track is
 * 36px tall so each option is a 28px target; the counts are ink-3 (ink-2 when chosen) so they stay readable.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  iconOnly = false,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
  /** accessible name of the group */
  label: string;
  className?: string;
  /** show only the icons (labels stay available to screen readers and as tooltips) */
  iconOnly?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "no-scrollbar inline-flex h-8 max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-[var(--r-ctl)] border border-line bg-well p-[3px] max-sm:h-9",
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
            title={iconOnly ? option.label : undefined}
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[calc(var(--r-ctl)-3px)] border px-2.5 text-[0.8125rem] font-medium leading-none transition-colors -outline-offset-2",
              iconOnly && "px-2",
              active
                ? "border-line bg-raised text-ink shadow-card"
                : "border-transparent text-ink-3 hover:bg-hover hover:text-ink",
            )}
          >
            {option.icon ? (
              <span className="flex shrink-0 [&>svg]:size-3.5 [&>svg]:stroke-[1.75]" aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            <span className={iconOnly ? "sr-only" : undefined}>{option.label}</span>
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
