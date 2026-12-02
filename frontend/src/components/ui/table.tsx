"use client";

import type { HTMLAttributes, TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/format";

/**
 * Thin wrappers over the native table elements. The <table> sits in a horizontally scrolling wrapper, so wide
 * tables scroll on small screens instead of breaking the layout; while part of the table is out of view, that edge
 * fades to show there is more (TableScrollHints, mounted by the portal provider). Put one inside
 * `<Card padded={false}>`.
 */
export function Table({
  className,
  wrapperClassName,
  dense,
  children,
  ...rest
}: TableHTMLAttributes<HTMLTableElement> & {
  wrapperClassName?: string;
  /** tighter rows (about 36px instead of 41px), for long dense lists */
  dense?: boolean;
}) {
  return (
    <div className={cn("ui-table-wrap", wrapperClassName)}>
      <table {...rest} className={cn("ui-table", dense && "ui-table-dense", className)}>
        {children}
      </table>
    </div>
  );
}

export function THead({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...rest} className={cn("ui-thead", className)} />;
}

/** Rows inside TBody get the hover highlight. */
export function TBody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...rest} className={cn("ui-tbody", className)} />;
}

const INTERACTIVE = 'a[href], button, input, select, textarea, label, summary, [role="button"], [role="switch"], [role="tab"]';

export function Tr({
  className,
  selected,
  onClick,
  onKeyDown,
  tabIndex,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & {
  /** accent-tinted background for the active row */
  selected?: boolean;
}) {
  const clickable = Boolean(onClick);
  return (
    <tr
      {...rest}
      onClick={
        onClick
          ? (event) => {
              // A button / link / field inside a clickable row handles its own click; the row stays out of it.
              const target = event.target instanceof Element ? event.target.closest(INTERACTIVE) : null;
              if (target && target !== event.currentTarget && event.currentTarget.contains(target)) return;
              onClick(event);
            }
          : undefined
      }
      tabIndex={tabIndex ?? (clickable ? 0 : undefined)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        // Clickable rows are keyboard-activatable, unless the key came from a control inside the row.
        if (!clickable || event.defaultPrevented || event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.currentTarget.click();
        }
      }}
      data-selected={selected || undefined}
      className={cn(clickable && "ui-tr-click", selected && "ui-tr-selected", className)}
    />
  );
}

/**
 * Widths below which a column is hidden: container sizes ("@md" … "@5xl", the nearest query container, which in the
 * portals is the page column) or viewport sizes ("sm", "md", "lg"). Give the same value to the column's Th and Tds.
 * While the column is hidden, a first or last column hands the outer gutter to its neighbour (globals.css).
 */
export type HideBelow = "@sm" | "@md" | "@lg" | "@xl" | "@2xl" | "@3xl" | "@4xl" | "@5xl" | "sm" | "md" | "lg";

const HIDE_BELOW: Record<HideBelow, string> = {
  "@sm": "hidden @sm:table-cell",
  "@md": "hidden @md:table-cell",
  "@lg": "hidden @lg:table-cell",
  "@xl": "hidden @xl:table-cell",
  "@2xl": "hidden @2xl:table-cell",
  "@3xl": "hidden @3xl:table-cell",
  "@4xl": "hidden @4xl:table-cell",
  "@5xl": "hidden @5xl:table-cell",
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};

export function Th({
  className,
  numeric,
  hideBelow,
  scope,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & {
  /** right-aligned, for money / count columns */
  numeric?: boolean;
  /** hides the column below this width (see HideBelow) */
  hideBelow?: HideBelow;
}) {
  return (
    <th
      {...rest}
      scope={scope ?? "col"}
      data-hide={hideBelow}
      className={cn("ui-th", numeric && "ui-num", hideBelow && HIDE_BELOW[hideBelow], className)}
    />
  );
}

export function Td({
  className,
  numeric,
  hideBelow,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & {
  /** right-aligned tabular numbers */
  numeric?: boolean;
  /** hides the column below this width (see HideBelow) */
  hideBelow?: HideBelow;
}) {
  return (
    <td
      {...rest}
      data-hide={hideBelow}
      className={cn("ui-td", numeric && "ui-num", hideBelow && HIDE_BELOW[hideBelow], className)}
    />
  );
}
