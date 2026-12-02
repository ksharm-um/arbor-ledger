"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Lock, RefreshCw, SearchX, WifiOff } from "lucide-react";
import { cn } from "@/lib/format";
import { Button } from "./button";
import { TONE_CLASS, type Tone } from "./tone";

// ───────────────────────────── Skeleton ─────────────────────────────
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("ui-skeleton", className)} />;
}

const ROW_WIDTHS = ["92%", "78%", "86%", "64%", "81%", "70%"];

/** A block of shimmering lines for the loading state of any data view. */
export function LoadingBlock({ rows = 3, className }: { rows?: number; className?: string }) {
  const count = Math.max(1, Math.floor(rows));
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={cn("space-y-3 py-1", className)}>
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-3 w-1/3" />
      {Array.from({ length: count }, (_, i) => (
        <span key={i} aria-hidden="true" className="ui-skeleton h-4" style={{ width: ROW_WIDTHS[i % ROW_WIDTHS.length] }} />
      ))}
    </div>
  );
}

// ───────────────────────────── ProgressBar ─────────────────────────────
export function ProgressBar({
  value,
  tone,
  className,
  label,
}: {
  /** 0..1 */
  value: number;
  /** omit to use the portal accent */
  tone?: Tone;
  className?: string;
  label?: string;
}) {
  const safe = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(safe * 100);
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label ?? `${percent}% complete`}
      className={cn("ui-progress", tone && TONE_CLASS[tone], className)}
    >
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}

// ───────────────────────────── EmptyState ─────────────────────────────
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 py-9 text-center", className)}>
      {/* the icon sits beside the title at 16px, in ink-3; never inside a tile */}
      <p className="flex max-w-full items-center justify-center gap-2 text-sm font-medium tracking-tight text-ink">
        {icon ? (
          <span className="flex shrink-0 text-ink-3 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0">{title}</span>
      </p>
      {description ? <div className="mt-1 max-w-sm text-[0.8125rem] leading-5 text-ink-3">{description}</div> : null}
      {action ? <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

// ───────────────────────────── ErrorState ─────────────────────────────
type ErrorKind = "offline" | "missing" | "forbidden" | "failed";

function describeError(error: unknown): { title: string; message: string; kind: ErrorKind } {
  const status =
    typeof error === "object" && error !== null && "status" in error ? Number((error as { status: unknown }).status) : null;
  let message = "An unexpected error occurred.";
  if (error instanceof Error && error.message) message = error.message;
  else if (typeof error === "string" && error) message = error;
  else if (typeof error === "object" && error !== null && "message" in error) {
    message = String((error as { message: unknown }).message);
  }
  if (status === 0) return { title: "Can't reach the server", message, kind: "offline" };
  if (status === 403) return { title: "You don't have access to this", message, kind: "forbidden" };
  if (status === 404) return { title: "We couldn't find that", message, kind: "missing" };
  return { title: "Something went wrong loading this", message, kind: "failed" };
}

/**
 * What a view shows when its data did not load. A genuine failure (server unreachable, an error) is a danger panel
 * with "Try again". A record that does not exist (404) or may not be opened (403) is not a failure: it renders as a
 * quiet neutral state with no retry (retrying cannot help); pass `action` to offer the way out, e.g. a link back.
 */
export function ErrorState({
  error,
  onRetry,
  className,
  title,
  action,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
  title?: string;
  /** shown inside the panel, before "Try again": a way out such as a link back to the list */
  action?: ReactNode;
}) {
  const info = describeError(error);
  const quiet = info.kind === "missing" || info.kind === "forbidden";
  const retry = onRetry && !quiet;
  const Icon = info.kind === "offline" ? WifiOff : info.kind === "missing" ? SearchX : info.kind === "forbidden" ? Lock : AlertTriangle;
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center px-4 text-center",
        quiet ? "py-9" : "rounded-[var(--r-card)] border border-danger-line bg-danger-soft py-8",
        className,
      )}
    >
      {/* the icon sits beside the title at 16px, in the tone colour; never inside a tile */}
      <p className="flex max-w-full items-center justify-center gap-2 text-sm font-medium tracking-tight text-ink">
        <Icon className={cn("h-4 w-4 shrink-0", quiet ? "text-ink-3" : "text-danger-fg")} strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0">{title ?? info.title}</span>
      </p>
      <p className={cn("mt-1 max-w-md break-words text-[0.8125rem] leading-5", quiet ? "text-ink-3" : "text-ink-2")}>{info.message}</p>
      {action || retry ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
          {retry ? (
            <Button variant="secondary" size="sm" icon={<RefreshCw />} onClick={() => onRetry()}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ───────────────────────────── Callout ─────────────────────────────
export type CalloutTone = "info" | "success" | "warning" | "danger" | "ai";

/** Each callout tone is one of the four whose-move meanings (ai = the accent: the machine has it). */
const CALLOUT_TONE: Record<CalloutTone, Tone> = {
  info: "blue",
  success: "emerald",
  warning: "amber",
  danger: "rose",
  ai: "teal",
};

/**
 * A message that belongs to a view: a plain surface with a hairline, a status marker in the tone's colour beside
 * the words (or the `icon` you pass, in that colour), the title, the text and an optional action. No tint and no
 * side bar. Do not stack several; a to-do is a row in a list, not a callout.
 */
export function Callout({
  tone = "info",
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: CalloutTone;
  title?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "note"}
      className={cn("ui-callout flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start", TONE_CLASS[CALLOUT_TONE[tone]], className)}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {icon ? (
          <span className="mt-0.5 flex shrink-0 text-[var(--tone-fg)] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]" aria-hidden="true">
            {icon}
          </span>
        ) : (
          // the StatusChip marker: a small square in the tone colour, centred on the first line
          <span aria-hidden="true" className="mt-[0.4375rem] size-1.5 shrink-0 rounded-[2px] bg-[var(--tone-solid)]" />
        )}
        <div className="min-w-0 flex-1">
          {title ? <p className="text-sm font-medium leading-5 tracking-tight text-ink">{title}</p> : null}
          {children ? (
            <div className={cn("text-[0.8125rem] leading-relaxed text-ink-2", title ? "mt-0.5" : null)}>{children}</div>
          ) : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2 pl-4 sm:pl-0">{action}</div> : null}
    </div>
  );
}
