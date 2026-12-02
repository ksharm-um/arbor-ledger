/*
 * PatternBackdrop (ledger lines, graph paper, dot grid)
 * Adapted from Uiverse.io, MIT licence:
 *   - ledger: Yaya12085 (kind-snake-27), https://uiverse.io/Yaya12085/kind-snake-27
 *   - graph:  milegelu (perfect-fox-0), https://uiverse.io/milegelu/perfect-fox-0
 *   - dots:   kennyotsu (short-warthog-33), https://uiverse.io/kennyotsu/short-warthog-33
 * Re-implemented for Arbor Ledger:
 *   - one decorative, aria-hidden layer component plus plain classes (uv-pattern-ledger, uv-pattern-ledger-margin,
 *     uv-pattern-graph, uv-pattern-dots) that can be put on any element
 *   - the hard-coded page colours are gone: the patterns only draw lines, in --tx (the per-theme texture ink),
 *     over whatever surface is underneath
 *   - ledger gains an optional double margin rule; graph paper doubles every fifth line; pitch is a prop
 *   - optional mask fades so a pattern can dissolve into the surface
 */
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type PatternBackdropProps = {
  variant: "ledger" | "graph" | "dots";
  /** pitch of the pattern: row height (ledger), cell size (graph), dot spacing (dots). Any CSS length. */
  size?: string;
  /** ledger only: draw the double vertical rule of a ledger page; a CSS length sets its distance from the left edge */
  margin?: boolean | string;
  /** draw in --line instead of --tx: a touch more present, for small areas */
  strong?: boolean;
  /** dissolve the pattern towards an edge, or outwards from the centre */
  fade?: "none" | "top" | "bottom" | "left" | "right" | "radial";
  className?: string;
};

/** Decorative layer: put it first inside a `relative` (and usually `overflow-hidden`) container. */
export function PatternBackdrop({ variant, size, margin = false, strong = false, fade = "none", className }: PatternBackdropProps) {
  const style: Record<string, string> = {};
  if (size) style["--uv-pattern-size"] = size;
  if (typeof margin === "string") style["--uv-pattern-margin"] = margin;
  const pattern = variant === "ledger" && margin ? "uv-pattern-ledger-margin" : `uv-pattern-${variant}`;
  return (
    <div
      aria-hidden="true"
      className={cn("uv-pattern", pattern, strong && "uv-pattern-strong", fade !== "none" && `uv-pattern-fade-${fade}`, className)}
      style={style as CSSProperties}
    />
  );
}
