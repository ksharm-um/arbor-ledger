"use client";

/** Internal helpers shared by the domain components. Not part of the public barrel. */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { cn, money } from "@/lib/format";

export type Tone = "slate" | "blue" | "teal" | "emerald" | "amber" | "rose" | "violet";

/**
 * Dense table styling for domain tables that are not built from the kit `Table`: hairline rows, sentence-case heads,
 * mono right-aligned numerals. `numCell` is the kit's `ui-num`; on a header cell `thBase` keeps the label in the
 * interface typeface.
 */
export const tableWrap = "w-full overflow-x-auto";
export const tableBase = "w-full border-collapse text-left text-[0.84375rem] leading-5 text-ink-2";
export const thBase = "whitespace-nowrap border-b border-line px-3 py-2 font-sans text-xs font-medium tracking-normal text-ink-3";
export const tdBase = "border-b border-line px-3 py-2 align-top";
export const numCell = "ui-num";

/** "+$1,234.56" / "-$1,234.56" / "$0.00" */
export function signedMoney(n: number): string {
  return n > 0 ? `+${money(n)}` : money(n);
}

/** True when a money amount is zero to the cent. */
export function isZero(n: number | null | undefined): boolean {
  return n === null || n === undefined || Math.abs(n) < 0.005;
}

/** "2026-11" -> "Nov 2026" */
export function shortPeriod(period: string | null | undefined): string {
  if (!period) return "—";
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** "Balanced" with a check, or a warning with the difference when the two sides do not agree. */
export function BalancedIndicator({
  balanced,
  difference,
  okLabel = "Balanced",
  badLabel = "Out of balance",
  className,
}: {
  balanced: boolean;
  difference?: number;
  okLabel?: string;
  badLabel?: string;
  className?: string;
}) {
  return balanced ? (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-ink-2", className)}>
      <Check className="h-3.5 w-3.5 text-ok-fg" strokeWidth={2} aria-hidden="true" />
      {okLabel}
    </span>
  ) : (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-danger-fg", className)}>
      <TriangleAlert className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {badLabel}
      {difference !== undefined && !isZero(difference) ? (
        <span className="font-mono tabular-nums tracking-tight"> by {money(Math.abs(difference))}</span>
      ) : null}
    </span>
  );
}

/** One quiet line, used as an in-component empty state. */
export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("py-3 text-[0.8125rem] leading-5 text-ink-3", className)}>{children}</p>;
}

/**
 * Tracks the pixel width of an element (ResizeObserver) so SVG charts can keep text at a constant size.
 * Returns a callback ref, so it keeps working when the measured element is swapped (empty -> data).
 */
export function useElementWidth<T extends HTMLElement>(fallback = 640): [(node: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState(fallback);
  // layout effect: measure before the first paint so the chart never flashes at the fallback width
  useLayoutEffect(() => {
    if (!el) return;
    const apply = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth((prev) => (prev === next ? prev : next));
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width];
}
