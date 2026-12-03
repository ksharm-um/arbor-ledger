"use client";

/*
 * MasterSwitch
 * Adapted from Uiverse.io by elijahgummer (light-jellyfish-4), https://uiverse.io/elijahgummer/light-jellyfish-4,
 * MIT licence. Re-implemented for Arbor Ledger:
 *   - React component around a real <input type="checkbox" role="switch"> (visually hidden, never display:none),
 *     with a label, an optional description and a visible focus ring on the track
 *   - meaning changed from "red off / green on" to "neutral off / danger on": this is an emergency control
 *   - the half of the track the thumb uncovers now carries a mono state legend (`offText` / `onText`)
 *   - hard-coded blacks and glow colours replaced by tokens, so it works on paper and on the console
 *   - fixed 210 x 50 px box replaced by --uv-master-w / --uv-master-h; scoped uv-master-* classes
 *   - the lamp pulse runs only under prefers-reduced-motion: no-preference
 */
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MasterSwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** visible name of the control */
  label: ReactNode;
  /** one line under the label that says what flipping it does */
  description?: ReactNode;
  disabled?: boolean;
  /** legend shown on the track while on (keep it to one short word) */
  onText?: string;
  /** legend shown on the track while off */
  offText?: string;
  name?: string;
  id?: string;
  className?: string;
};

export function MasterSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  onText = "On",
  offText = "Off",
  name,
  id,
  className,
}: MasterSwitchProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const labelId = `${inputId}-label`;
  const descId = `${inputId}-desc`;
  return (
    <label htmlFor={inputId} className={cn("uv-master", className)} data-disabled={disabled || undefined}>
      <span className="uv-master-copy">
        <span id={labelId} className="uv-master-label">{label}</span>
        {description ? (
          <span id={descId} className="uv-master-desc">
            {description}
          </span>
        ) : null}
      </span>
      <span className="uv-master-ctl">
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          name={name}
          className="uv-master-input sr-only"
          checked={checked}
          disabled={disabled}
          aria-labelledby={labelId}
          aria-describedby={description ? descId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="uv-master-track" aria-hidden="true">
          <span className="uv-master-legend uv-master-legend-on">{onText}</span>
          <span className="uv-master-legend uv-master-legend-off">{offText}</span>
          <span className="uv-master-thumb">
            <span className="uv-master-led" />
            <span className="uv-master-grip">
              <span />
              <span />
              <span />
            </span>
          </span>
        </span>
      </span>
    </label>
  );
}
