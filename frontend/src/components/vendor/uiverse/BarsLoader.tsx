/*
 * BarsLoader
 * Adapted from Uiverse.io by aryamitra06 (silent-lion-21), https://uiverse.io/aryamitra06/silent-lion-21, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React component with role="status" and a screen-reader label
 *   - white bars replaced by the accent token (tone "accent" | "ink" | "current"); three sizes; 3 to 5 bars
 *   - bar heights are fractions of the box so the swell never overflows a table row
 *   - scoped uv-bars-* classes; animation only under prefers-reduced-motion: no-preference (still frame otherwise)
 */
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type BarsLoaderProps = {
  size?: "sm" | "md" | "lg";
  /** announced to screen readers; not visible */
  label?: string;
  /** "accent" (default) reads as "the machine is working"; "current" follows the surrounding text colour */
  tone?: "accent" | "ink" | "current";
  /** number of bars */
  bars?: 3 | 4 | 5;
  className?: string;
};

export function BarsLoader({ size = "md", label = "Working", tone = "accent", bars = 3, className }: BarsLoaderProps) {
  return (
    <span role="status" className={cn("uv-bars", size !== "md" && `uv-bars-${size}`, tone !== "accent" && `uv-bars-${tone}`, className)}>
      {Array.from({ length: bars }, (_, index) => (
        <span key={index} className="uv-bars-bar" aria-hidden="true" style={{ "--uv-bars-i": index } as CSSProperties} />
      ))}
      <span className="sr-only">{label}</span>
    </span>
  );
}
