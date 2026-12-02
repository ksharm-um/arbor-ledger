"use client";

import { Fragment, useCallback, useState, type ReactNode } from "react";
import { CircleCheck, CircleX, Eye, EyeOff, Save, X } from "lucide-react";
import { useToast } from "@/components/providers/portal";
import { Button, IconButton, Input, type InputProps } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { IntegrationStatus, IntegrationUpdate, RoutineConfig, TestResult } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Saves integration settings. Each form owns one of these, so a spinner only shows on the form being saved.
 * `save` resolves to the new status, or undefined when the request failed (the error is toasted).
 */
export function useIntegrationSave(onSaved: (next: IntegrationStatus) => void) {
  const { busy, isBusy, run } = useAction();
  const save = useCallback(
    (input: IntegrationUpdate, success: string, key?: string) =>
      run(() => employeeApi.updateIntegrations(input), { success, key, onSuccess: onSaved }),
    [run, onSaved],
  );
  return { busy, isBusy, save, run };
}

/**
 * For ConfirmDialog handlers: toasts the outcome and re-throws on failure, so the dialog stays open and shows
 * the reason instead of closing as if it had worked.
 */
export function useConfirmedAction() {
  const { toast } = useToast();
  return useCallback(
    async <T,>(fn: () => Promise<T>, success: string): Promise<T> => {
      try {
        const result = await fn();
        toast({ title: success, tone: "success" });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Something went wrong.");
        toast({ title: "That didn't work", description: error.message, tone: "error" });
        throw error;
      }
    },
    [toast],
  );
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** A routine's "POST to" URL: the server accepts https only. */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The Save button of every settings form on the page, so they all look alike: quiet (secondary) while there is
 * nothing to save, primary once the form holds a valid change. Only the form being edited carries the primary.
 */
export function SaveButton({ dirty, loading = false, disabled = false }: { dirty: boolean; loading?: boolean; disabled?: boolean }) {
  // a change waiting on another action of the same form (a test) stays quiet until it can be saved
  const ready = dirty && (loading || !disabled);
  return (
    <Button type="submit" variant={ready ? "primary" : "secondary"} icon={<Save />} loading={loading} disabled={!dirty || disabled}>
      Save
    </Button>
  );
}

/** "Bill to Pay (invoice -> human decision -> payment -> learning)" -> name "Bill to Pay", flow "Invoice → human decision → …" */
export function routineName(routine: Pick<RoutineConfig, "label">): { name: string; flow: string | null } {
  const match = /^(.*?)\s*\((.*)\)\s*$/.exec(routine.label);
  if (!match) return { name: routine.label, flow: null };
  const flow = match[2].replace(/\s*->\s*/g, " → ").trim();
  return { name: match[1].trim(), flow: flow ? flow.charAt(0).toUpperCase() + flow.slice(1) : null };
}

/** ids that tie a setting's label, description and error to its control */
export function settingIds(control: string) {
  return { control, description: `${control}-desc`, error: `${control}-error` };
}

/** `aria-describedby` for a control in a SettingRow: its description, then its error while there is one */
export function describedBy(control: string, hasDescription: boolean, error?: string | null): string | undefined {
  const ids = settingIds(control);
  const parts = [hasDescription ? ids.description : null, error ? ids.error : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

/**
 * One ruled settings row: the label and what it does on the left, the control on the right. Below the width of
 * two columns the control drops under the description. Rows sit in a `Panel padded={false}` with `divide-y`.
 */
export function SettingRow({
  label,
  control,
  description,
  error,
  children,
  className,
}: {
  label: ReactNode;
  /** id of the control the label names; without it the label is plain text (use for groups and read-only values) */
  control?: string;
  description?: ReactNode;
  /** shown under the control (role="alert") */
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  const ids = control ? settingIds(control) : null;
  const labelClass = "block text-[0.8125rem] font-medium leading-5 text-ink";
  return (
    <div
      className={cn(
        "grid gap-x-8 gap-y-2.5 px-4 py-4 sm:px-5 @2xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @5xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]",
        className,
      )}
    >
      <div className="min-w-0">
        {ids ? (
          <label htmlFor={ids.control} className={labelClass}>
            {label}
          </label>
        ) : (
          <p className={labelClass}>{label}</p>
        )}
        {description ? (
          <div id={ids?.description} className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
            {description}
          </div>
        ) : null}
      </div>
      <div className="min-w-0">
        {children}
        {error ? (
          <p id={ids?.error} role="alert" className="mt-1.5 text-xs leading-4 text-danger-fg">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A sub-heading inside a settings panel, on a quiet well so the groups of rows read apart. */
export function PanelSubhead({ title, meta, aside, className }: { title: ReactNode; meta?: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 bg-well px-4 py-3 sm:px-5", className)}>
      <div className="min-w-0">
        <h3 className="text-[0.8125rem] font-semibold leading-5 tracking-tight text-ink">{title}</h3>
        {meta ? <div className="text-xs leading-5 text-ink-3">{meta}</div> : null}
      </div>
      {aside ? <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">{aside}</div> : null}
    </div>
  );
}

/** A path or URL that may wrap after each "/" rather than in the middle of a name. */
function breakable(value: ReactNode): ReactNode {
  if (typeof value !== "string" || !value.includes("/")) return value;
  const parts = value.split("/");
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < parts.length - 1 ? (
        <>
          /<wbr />
        </>
      ) : null}
    </Fragment>
  ));
}

/** Read-only value in mono with trailing controls (copy, reveal). */
export function MonoValue({ value, actions, className }: { value: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex min-h-9 min-w-0 items-center gap-1 rounded-[var(--r-ctl)] border border-line bg-well py-1 pl-3 pr-1",
        className,
      )}
    >
      <code className="min-w-0 flex-1 font-mono text-xs leading-5 tracking-[-0.01em] text-ink-2 [overflow-wrap:anywhere]">
        {breakable(value)}
      </code>
      {actions ? <span className="flex shrink-0 items-center gap-0.5">{actions}</span> : null}
    </div>
  );
}

/**
 * A secret field: mono, masked by default, with a show / hide toggle for what was typed (a saved secret is never
 * sent back by the server, so there is nothing else to reveal). `className` sizes the field as a whole.
 */
export function SecretInput({ what, className, ...rest }: Omit<InputProps, "type"> & { what: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className={cn("relative", className)}>
      <Input {...rest} type={shown ? "text" : "password"} className="pr-10 font-mono text-[0.8125rem] tracking-[-0.01em]" />
      <IconButton
        size="sm"
        label={shown ? `Hide ${what}` : `Show ${what}`}
        icon={shown ? <EyeOff /> : <Eye />}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
        className="absolute right-1 top-1/2 -translate-y-1/2"
      />
    </div>
  );
}

/**
 * The outcome of a connection test, inline under the button that ran it: what happened in words, the status code
 * and latency in mono, the server's own reason when it failed, and a dismiss button.
 */
export function TestResultLine({
  result,
  okTitle,
  failTitle,
  explanation,
  onDismiss,
  className,
}: {
  result: TestResult;
  okTitle: string;
  failTitle: string;
  /** a plain-language reading of a failure, shown above the server's own message */
  explanation?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const facts: string[] = [];
  if (result.status_code !== null && result.status_code !== undefined) facts.push(`HTTP ${result.status_code}`);
  if (result.latency_ms !== null && result.latency_ms !== undefined) {
    facts.push(`${Math.round(result.latency_ms).toLocaleString("en-US")} ms`);
  }
  return (
    <div role="status" className={cn("flex min-w-0 items-start gap-2.5", className)}>
      <span className={cn("mt-0.5 flex shrink-0", result.ok ? "text-ok-fg" : "text-danger-fg")}>
        {result.ok ? (
          <CircleCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <CircleX className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2.5 text-[0.8125rem] leading-5">
          <span className="font-medium text-ink">{result.ok ? okTitle : failTitle}</span>
          {facts.length > 0 ? (
            <span className="font-mono text-xs tabular-nums tracking-[-0.01em] text-ink-3">{facts.join(" · ")}</span>
          ) : null}
        </p>
        {!result.ok && explanation ? <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-2">{explanation}</p> : null}
        {result.detail ? (
          <p className="mt-0.5 break-words font-mono text-xs leading-5 tracking-[-0.01em] text-ink-3">{result.detail}</p>
        ) : null}
      </div>
      {onDismiss ? <IconButton size="sm" label="Dismiss test result" icon={<X />} onClick={onDismiss} className="-my-1" /> : null}
    </div>
  );
}
