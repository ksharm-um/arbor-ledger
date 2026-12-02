"use client";

/*
 * SegmentedChoice
 * Adapted from Uiverse.io by Pradeepsaranbishnoi (heavy-dragonfly-92),
 * https://uiverse.io/Pradeepsaranbishnoi/heavy-dragonfly-92, MIT licence. Re-implemented for Arbor Ledger:
 *   - React component: a role="radiogroup" of real <input type="radio"> (visually hidden, never display:none),
 *     so arrow keys, forms and screen readers work; visible focus ring on the option
 *   - any number of options: the glider position comes from two CSS variables instead of one rule per radio id
 *   - blue pill replaced by a recessed track with a raised glider in tokens; equal-width columns, no fixed 50 px tabs
 *   - the notification bubble became an optional mono `count`; options can be disabled
 *   - scoped uv-seg-* classes; the glide stops under reduced motion
 */
import { useId, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string = string> = {
  value: T;
  label: ReactNode;
  /** small mono figure after the label (items waiting, etc.) */
  count?: number | string | null;
  disabled?: boolean;
};

export type SegmentedChoiceProps<T extends string = string> = {
  options: readonly SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** name of the radio group; generated when omitted */
  name?: string;
  /** accessible name of the group */
  label: string;
  /** render the label above the control as a micro label instead of hiding it */
  showLabel?: boolean;
  size?: "sm" | "md";
  /** stretch to the width of the parent */
  block?: boolean;
  className?: string;
};

export function SegmentedChoice<T extends string = string>({
  options,
  value,
  onChange,
  name,
  label,
  showLabel = false,
  size = "md",
  block = false,
  className,
}: SegmentedChoiceProps<T>) {
  const auto = useId();
  const groupName = name ?? auto;
  const labelId = `${auto}-label`;
  const index = options.findIndex((option) => option.value === value);
  return (
    <div className={cn("uv-seg-root", className)} data-block={block || undefined}>
      <span id={labelId} className={showLabel ? "ui-label" : "sr-only"}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={cn("uv-seg", size === "sm" && "uv-seg-sm")}
        data-empty={index < 0 || undefined}
        style={{ "--uv-seg-n": Math.max(options.length, 1), "--uv-seg-i": Math.max(index, 0) } as CSSProperties}
      >
        <span className="uv-seg-glider" aria-hidden="true" />
        {options.map((option) => (
          <label key={option.value} className="uv-seg-opt">
            <input
              type="radio"
              className="uv-seg-input sr-only"
              name={groupName}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span className="uv-seg-face">
              {option.label}
              {option.count !== undefined && option.count !== null ? <span className="uv-seg-count">{option.count}</span> : null}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
