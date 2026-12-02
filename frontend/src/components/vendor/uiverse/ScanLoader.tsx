/*
 * ScanLoader
 * Adapted from Uiverse.io by G4b413l (hot-crab-48), https://uiverse.io/G4b413l/hot-crab-48, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React component with role="status" and a screen-reader label
 *   - the cyan "Loading..." text reveal became a scan edge that sweeps a strip (default) or a line of mono text
 *     (`text`), holds, blinks and retreats: the same timing, driven by transform instead of width
 *   - cyan replaced by the accent token (tone "accent" | "ink"); three sizes; `block` fills the row
 *   - scoped uv-scan-* classes; animation only under prefers-reduced-motion: no-preference (the edge parks otherwise)
 */
import { cn } from "@/lib/utils";

export type ScanLoaderProps = {
  size?: "sm" | "md" | "lg";
  /** announced to screen readers; not visible */
  label?: string;
  /** visible mono text the scan passes over, e.g. the document being read; hidden from screen readers (use `label`) */
  text?: string;
  tone?: "accent" | "ink";
  /** stretch to the width of the parent */
  block?: boolean;
  className?: string;
};

export function ScanLoader({ size = "md", label = "Working", text, tone = "accent", block = false, className }: ScanLoaderProps) {
  return (
    <span
      role="status"
      className={cn("uv-scan", size !== "md" && `uv-scan-${size}`, tone !== "accent" && `uv-scan-${tone}`, block && "uv-scan-block", className)}
    >
      <span className="uv-scan-stage" aria-hidden="true">
        {text ? <span className="uv-scan-text">{text}</span> : <span className="uv-scan-track" />}
        <span className="uv-scan-head" />
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
