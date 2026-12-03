"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { money, moneyCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isZero } from "./shared";

/**
 * Money with tabular digits. It keeps the surrounding typeface: inside `<Td numeric>` it is mono through the cell,
 * anywhere else it reads as text. `compact` = "$84.2k" with the full value as the tooltip. An amount is drawn in the
 * surrounding ink with its sign, whichever way it moved: colour in this product says whose move it is (DESIGN_SYSTEM
 * section 2), so money going in or out is never green or red.
 */
export function Money({
  value,
  compact = false,
  className,
}: {
  value: number | null | undefined;
  compact?: boolean;
  /** kept so existing callers still compile: it no longer colours the amount (see above) */
  colored?: boolean;
  className?: string;
}) {
  const missing = value === null || value === undefined || Number.isNaN(value);
  const text = compact ? moneyCompact(value) : money(value);
  const tone = missing ? "text-ink-3" : undefined;
  return (
    <span className={cn("whitespace-nowrap tabular-nums", tone, className)} title={compact && !missing ? money(value) : undefined}>
      {text}
    </span>
  );
}

/** How the two values are written in a Delta's tooltip, per kind (a relative change can be of money or of counts). */
const plainNumber = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const TIP_FORMAT: Record<"money" | "pct" | "points", (n: number) => string> = {
  money: (n) => money(n),
  pct: plainNumber,
  points: (n) => `${(n * 100).toFixed(1)}%`,
};

/**
 * Change versus a prior value: the mono movement marker (arrow + value), drawn in ink like the kit's DeltaMark. The
 * arrow and the sign carry the direction; whether it is good news is read out to screen readers, not drawn in green
 * or red (colour says whose move it is).
 * kind "pct" (default): relative change, "+12.4%". kind "money": absolute change, "+$1,234.56".
 * kind "points": both values are ratios (0.573 vs 0.621) and the change is shown in points, "-4.8 pts".
 * `invert` = an increase is bad news (costs, overdue balances). The tooltip reads "prior → current" in the unit of
 * the kind (money, a plain number for "pct" unless `format` says otherwise, percentages for "points").
 */
export function Delta({
  current,
  prior,
  kind = "pct",
  invert = false,
  label,
  format,
  className,
}: {
  current: number;
  prior: number | null | undefined;
  kind?: "money" | "pct" | "points";
  invert?: boolean;
  /** optional trailing text, e.g. "vs Oct" */
  label?: string;
  /** optional: how `prior` and `current` are written in the tooltip, e.g. `money` for a relative change in revenue */
  format?: (n: number) => string;
  className?: string;
}) {
  // the same marker as the kit's DeltaMark
  const base = "relative inline-flex items-center gap-0.5 whitespace-nowrap font-mono text-[0.71875rem] font-medium leading-4 tabular-nums tracking-tight";
  const trailing = label ? <span className="ml-1 font-sans font-normal tracking-normal text-ink-3">{label}</span> : null;
  if (prior === null || prior === undefined || Number.isNaN(prior) || Number.isNaN(current)) {
    return (
      <span className={cn(base, "text-ink-3", className)} title="No prior value to compare against">
        <span aria-hidden="true">—</span>
        <span className="sr-only">No prior value</span>
        {trailing}
      </span>
    );
  }
  const diff = current - prior;
  let text: string;
  let flat: boolean;
  if (kind === "money") {
    flat = isZero(diff);
    text = flat ? "$0.00" : `${diff > 0 ? "+" : ""}${money(diff)}`;
  } else if (kind === "points") {
    const pts = diff * 100;
    flat = Math.abs(pts) < 0.05;
    text = `${pts > 0 && !flat ? "+" : ""}${flat ? "0.0" : pts.toFixed(1)} pts`;
  } else {
    if (prior === 0) {
      return (
        <span className={cn(base, "text-ink-3", className)} title="No prior value to compare against">
          {isZero(current) ? "0.0%" : "new"}
          {trailing}
        </span>
      );
    }
    const rel = (diff / Math.abs(prior)) * 100;
    flat = Math.abs(rel) < 0.05;
    text = `${rel > 0 && !flat ? "+" : ""}${flat ? "0.0" : rel.toFixed(1)}%`;
  }
  const up = diff > 0;
  const good = flat ? null : up !== invert;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const write = format ?? TIP_FORMAT[kind] ?? plainNumber;
  const tip = `${write(prior)} → ${write(current)}`;
  return (
    <span className={cn(base, good === null ? "text-ink-3" : "text-ink-2", className)} title={tip}>
      <Icon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
      <span className="sr-only">{flat ? "No change" : up ? "Up" : "Down"} </span>
      {text}
      {good !== null ? <span className="sr-only">{good ? ", favourable" : ", unfavourable"}</span> : null}
      {trailing}
    </span>
  );
}
