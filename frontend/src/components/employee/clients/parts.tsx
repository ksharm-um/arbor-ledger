"use client";

/** Small presentational pieces shared by the Client 360 tabs. No data fetching here. */
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, Stat, type StatProps } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * A ruled grid of figures on one surface: a hairline between every cell, two columns, four from @2xl.
 * The kit's StatStrip only lays its children out in a single row, so a set of eight needs this instead.
 */
export function StatGrid({
  children,
  className,
  gridClassName,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** overrides the column count, e.g. "grid-cols-1 @sm:grid-cols-2" where the labels are long */
  gridClassName?: string;
  label?: string;
}) {
  return (
    <section aria-label={label} className={cn("ui-card overflow-hidden", className)}>
      <div className={cn("grid grid-cols-2 gap-px bg-line @2xl:grid-cols-4", gridClassName)}>{children}</div>
    </section>
  );
}

/** One cell of a StatGrid: a bare kit Stat on the surface colour so the grid's gaps read as hairlines. */
export function GridStat({ className, ...props }: Omit<StatProps, "bare">) {
  return <Stat {...props} bare className={cn("bg-surface p-4 sm:p-5", className)} />;
}

/** A quiet in-row link: words in ink-2 with a hairline underline, and an optional trailing icon. 28px tall on a phone. */
export function TextLink({
  href,
  children,
  icon,
  className,
  title,
}: {
  href: string;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <Link
      href={href}
      title={title}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] text-xs font-medium leading-5 text-ink-2 underline decoration-line-2 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink-3 max-sm:min-h-7",
        className,
      )}
    >
      {children}
      {icon ? (
        <span aria-hidden="true" className="flex shrink-0 [&>svg]:size-3.5 [&>svg]:stroke-[1.75]">
          {icon}
        </span>
      ) : null}
    </Link>
  );
}

/** A filter control with its label above it (12px ink-3), for the toolbars over the tables. */
export function FilterField({
  id,
  label,
  children,
  className,
}: {
  /** the id of the control inside, so the label names it */
  id: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="ui-label">
        {label}
      </label>
      {children}
    </div>
  );
}

/** The quiet line at the top of a table card: a few counts and totals, then a hint. */
export function SummaryBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line px-4 py-2.5 text-xs leading-5 text-ink-3 sm:px-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** "label value suffix" inside a SummaryBar, the value in mono ink and the words around it quiet. */
export function SummaryFigure({
  label,
  suffix,
  children,
  className,
}: {
  label?: string;
  suffix?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 whitespace-nowrap", className)}>
      {label ? <span>{label}</span> : null}
      <span className="font-mono text-[0.75rem] tabular-nums text-ink">{children}</span>
      {suffix ? <span>{suffix}</span> : null}
    </span>
  );
}

/**
 * Narrow columns (a phone, or the page beside the Ask Grok panel) cannot show a wide table without hiding the money
 * off to the side. Below 48rem of page width each table is shown as a ruled list of `ListRow`s instead; from there on
 * as the table. The form not in use is display:none, so only one copy of each row is focusable or announced.
 */
export const TABLE_ONLY = "hidden @3xl:block";
export const LIST_ONLY = "@3xl:hidden";

/**
 * A section's filter control sits in the header's action slot on a wide page. On a narrow one the header cannot hold
 * the title, its description and the filter side by side (the description would be squeezed into a sliver), so the
 * filter moves to the top of the section's content instead: render it in both places, wrapped in these.
 */
export const FILTER_IN_HEADER = "hidden @2xl:flex";
export const FILTER_IN_CONTENT = "mb-3 @2xl:hidden";

/**
 * One record of a table as a two-line row: what it is on the left with its amount right-aligned in mono beside it,
 * then the details in a quiet line with the status on the right. Anything else (`children`) follows underneath.
 * Built from spans only, so it can sit inside a button or a link.
 */
export function ListRow({
  title,
  amount,
  meta,
  status,
  children,
  className,
}: {
  title: ReactNode;
  amount?: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const has = (node: ReactNode) => node !== null && node !== undefined && node !== false && node !== "";
  return (
    <span className={cn("block min-w-0", className)}>
      <span className="flex items-start justify-between gap-4">
        <span className="min-w-0 break-words text-sm leading-5 text-ink">{title}</span>
        {has(amount) ? <span className="shrink-0 font-mono text-[0.8125rem] leading-5 tabular-nums text-ink">{amount}</span> : null}
      </span>
      {has(meta) || has(status) ? (
        <span className="mt-1 flex items-start justify-between gap-4">
          <span className="min-w-0 break-words text-xs leading-5 text-ink-3">{meta}</span>
          {has(status) ? <span className="flex min-h-5 shrink-0 items-center">{status}</span> : null}
        </span>
      ) : null}
      {children}
    </span>
  );
}

/** The footer under a long table: how many rows are shown, and the button that shows the next page. */
export function ShowMore({
  shown,
  total,
  noun,
  page,
  onMore,
}: {
  shown: number;
  total: number;
  /** plural noun, e.g. "entries" */
  noun: string;
  /** rows per page */
  page: number;
  onMore: () => void;
}) {
  if (total <= shown) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 sm:px-5">
      <p className="text-xs tabular-nums text-ink-3">
        Showing {shown} of {total} {noun}
      </p>
      <Button size="sm" variant="secondary" onClick={onMore}>
        Show {Math.min(page, total - shown)} more
      </Button>
    </div>
  );
}
