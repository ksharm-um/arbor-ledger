"use client";

import {
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/format";

// ───────────────────────────── Input / Textarea / Select ─────────────────────────────
export type InputProps = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> };

export function Input({ className, type, ...rest }: InputProps) {
  return <input {...rest} type={type ?? "text"} className={cn("ui-input", className)} />;
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> };

export function Textarea({ className, rows, ...rest }: TextareaProps) {
  return <textarea {...rest} rows={rows ?? 3} className={cn("ui-input", className)} />;
}

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> };

/** Styled native select; pass <option> children. */
export function Select({ className, children, ...rest }: SelectProps) {
  return (
    <select {...rest} className={cn("ui-input", className)}>
      {children}
    </select>
  );
}

// ───────────────────────────── Field ─────────────────────────────
const CONTROL_TAGS = new Set(["input", "select", "textarea"]);

function isControl(node: ReactNode): node is ReactElement<Record<string, unknown>> {
  if (!isValidElement(node)) return false;
  const type = node.type;
  if (typeof type === "string") return CONTROL_TAGS.has(type);
  return type === Input || type === Textarea || type === Select;
}

/**
 * Label + control + hint / error. When the single child is an Input, Textarea or Select (or a native one),
 * the label is wired to it automatically (id, aria-invalid, aria-describedby, and aria-required when `required`).
 */
export function Field({
  label,
  hint,
  error,
  children,
  required,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  /** adds a required marker to the label and marks the control aria-required (screen readers say "required") */
  required?: boolean;
  className?: string;
}) {
  const autoId = useId();
  const messageId = `${autoId}-msg`;
  const hasMessage = Boolean(error || hint);

  let control: ReactNode = children;
  let controlId: string | undefined;
  if (isControl(children)) {
    const props = children.props;
    controlId = typeof props.id === "string" && props.id ? props.id : autoId;
    control = cloneElement(children, {
      id: controlId,
      "aria-invalid": error ? true : props["aria-invalid"],
      "aria-describedby": hasMessage ? messageId : props["aria-describedby"],
      // the asterisk is aria-hidden, so the requirement is announced from the control itself
      "aria-required": required ? true : props["aria-required"],
    });
  }

  const labelClass = "mb-1.5 block text-[0.8125rem] font-medium leading-5 text-ink-2";
  const labelBody = (
    <>
      {label}
      {required ? (
        <span className="ml-0.5 text-danger-fg" aria-hidden="true">
          *
        </span>
      ) : null}
    </>
  );

  return (
    <div className={cn("min-w-0", className)} role={controlId ? undefined : "group"} aria-label={controlId ? undefined : label}>
      {controlId ? (
        <label htmlFor={controlId} className={labelClass}>
          {labelBody}
        </label>
      ) : (
        <span className={labelClass}>{labelBody}</span>
      )}
      {control}
      {error ? (
        <p id={messageId} role="alert" className="mt-1.5 text-xs leading-4 text-danger-fg">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="mt-1.5 text-xs leading-4 text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

// ───────────────────────────── Switch ─────────────────────────────
/**
 * An on/off switch. Its accessible name is, in order: `aria-label`, then `aria-labelledby`, then the visible
 * `label` (+ `description`), then "Toggle". Pass `aria-label` whenever the visible words alone do not say which
 * setting it is (a row of switches labelled "Enabled" needs the setting's name in the aria-label).
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  description,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-describedby": ariaDescribedby,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  /** secondary line under the label */
  description?: string;
  className?: string;
  /** the accessible name; wins over the visible label. Required when there is no visible label */
  "aria-label"?: string;
  /** id(s) of the element(s) that name the switch, e.g. the title of its settings row */
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  const named = Boolean(ariaLabel || ariaLabelledby || label || description);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? (named ? undefined : "Toggle")}
      aria-labelledby={ariaLabel ? undefined : ariaLabelledby}
      aria-describedby={ariaDescribedby}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        // at least 28px tall, so the whole row is an easy target on a phone
        "group inline-flex min-h-7 max-w-full gap-2.5 rounded-md text-left outline-offset-4",
        description ? "items-start py-0.5" : "items-center",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <span className={cn("ui-switch", description && "mt-px")} aria-hidden="true" />
      {label || description ? (
        <span className="min-w-0">
          {label ? <span className="block text-sm font-medium leading-5 text-ink">{label}</span> : null}
          {description ? <span className="block text-xs leading-4 text-ink-3">{description}</span> : null}
        </span>
      ) : null}
    </button>
  );
}
