"use client";

/*
 * DrawCheck
 * Adapted from Uiverse.io by UmangLadha (big-sheep-9), https://uiverse.io/UmangLadha/big-sheep-9, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React component around a real <input type="checkbox"> (visually hidden, never display:none) inside its
 *     <label>, with a visible focus ring on the box and ids from useId
 *   - the round blue to-do bubble became a rounded square in the accent token (a circle reads as a radio)
 *   - the drawn tick, the pop and the ripple are kept; pop and ripple only play after the user toggles the box,
 *     so a list of already-ticked rows does not animate on load
 *   - the strike-through is opt-in (`strike`) and now follows wrapped lines
 *   - optional description line; controlled or uncontrolled; scoped uv-check-* classes
 */
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DrawCheckProps = {
  /** controlled state; leave undefined and use `defaultChecked` for an uncontrolled box */
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label: ReactNode;
  /** secondary line under the label */
  description?: ReactNode;
  disabled?: boolean;
  /** draw a line through the label once ticked (checklists) */
  strike?: boolean;
  name?: string;
  value?: string;
  required?: boolean;
  id?: string;
  className?: string;
};

export function DrawCheck({
  checked,
  defaultChecked,
  onChange,
  label,
  description,
  disabled = false,
  strike = false,
  name,
  value,
  required,
  id,
  className,
}: DrawCheckProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  const [touched, setTouched] = useState(false);
  return (
    <label
      htmlFor={inputId}
      className={cn("uv-check", className)}
      data-disabled={disabled || undefined}
      data-strike={strike || undefined}
      data-touched={touched || undefined}
    >
      <input
        id={inputId}
        type="checkbox"
        name={name}
        value={value}
        required={required}
        className="uv-check-input sr-only"
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        aria-describedby={description ? descId : undefined}
        onChange={(event) => {
          setTouched(true);
          onChange?.(event.target.checked);
        }}
      />
      <span className="uv-check-box" aria-hidden="true">
        <svg viewBox="0 0 12 9">
          <polyline points="1 5 4 8 11 1" />
        </svg>
      </span>
      <span className="uv-check-text">
        <span className="uv-check-label">{label}</span>
        {description ? (
          <span id={descId} className="uv-check-desc">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
