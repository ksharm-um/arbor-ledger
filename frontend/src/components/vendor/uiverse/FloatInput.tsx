"use client";

/*
 * FloatInput
 * Adapted from Uiverse.io by AbanoubMagdy1 (afraid-yak-99), https://uiverse.io/AbanoubMagdy1/afraid-yak-99,
 * MIT licence. Re-implemented for Arbor Ledger:
 *   - React component that forwards every native <input> prop (and `ref`), with a real <label for>, ids from
 *     useId, aria-invalid and aria-describedby wired to the error / hint line
 *   - the label floats on focus OR when the field has a value (:placeholder-shown instead of the original
 *     `required` + :valid trick, which broke for optional fields and for types with their own validation)
 *   - the letters are split in JS from the `label` string; screen readers get the whole word
 *   - the letter wave is transform-only (no font-size animation); the centre-out focus line is kept
 *   - indigo replaced by the focus / danger tokens; fixed 200 px width removed; `mono` for ids and amounts
 *   - scoped uv-float-* classes; transitions stop under reduced motion
 */
import { useId, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type FloatInputProps = Omit<ComponentProps<"input">, "children"> & {
  /** the floating label; a plain string because it is animated letter by letter */
  label: string;
  /** error message under the field; also sets aria-invalid and the danger colours */
  error?: ReactNode;
  /** helper line under the field (hidden while `error` is shown) */
  hint?: ReactNode;
  /** mono, tabular figures: amounts, account numbers, ids */
  mono?: boolean;
};

export function FloatInput({
  label,
  error,
  hint,
  mono = false,
  id,
  className,
  placeholder,
  type = "text",
  "aria-describedby": describedBy,
  ...rest
}: FloatInputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const noteId = `${inputId}-note`;
  const invalid = error !== undefined && error !== null && error !== false && error !== "";
  const note = invalid ? error : hint;
  const hasNote = note !== undefined && note !== null && note !== false && note !== "";
  return (
    <div className={cn("uv-float", mono && "uv-float-mono", className)} data-invalid={invalid || undefined}>
      <div className="uv-float-field">
        <input
          {...rest}
          id={inputId}
          type={type}
          className="uv-float-input"
          /* a placeholder must always exist: the label floats on :not(:placeholder-shown) */
          placeholder={placeholder || " "}
          aria-invalid={invalid || rest["aria-invalid"] || undefined}
          aria-describedby={[describedBy, hasNote ? noteId : null].filter(Boolean).join(" ") || undefined}
        />
        <label htmlFor={inputId} className="uv-float-label">
          <span className="sr-only">{label}</span>
          <span className="uv-float-chars" aria-hidden="true">
            {Array.from(label).map((char, index) => (
              <span key={index} className="uv-float-char" style={{ "--uv-float-i": index } as CSSProperties}>
                {char}
              </span>
            ))}
          </span>
        </label>
        <span className="uv-float-bar" aria-hidden="true" />
      </div>
      {hasNote ? (
        <p id={noteId} className={cn("uv-float-note", invalid && "uv-float-note-error")}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
