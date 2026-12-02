"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/format";

// ───────────────────────────── CopyButton ─────────────────────────────
async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Copies `value` to the clipboard and confirms inline. With a `label` it is a small button, otherwise icon-only.
 * An icon-only button is named by `aria-label` (also its tooltip), e.g. "Copy MCP URL"; give each one on a page its
 * own name. Without it the name is "Copy to clipboard".
 */
export function CopyButton({
  value,
  label,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  label?: string;
  className?: string;
  /** accessible name (and tooltip) of the icon-only button: say what is copied */
  "aria-label"?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const onClick = async () => {
    const ok = await copyText(value);
    setState(ok ? "copied" : "failed");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1600);
  };

  const icon =
    state === "copied" ? <Check className="text-ok-fg" aria-hidden="true" /> : <Copy aria-hidden="true" />;
  const status = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : null;

  if (label) {
    return (
      <button
        type="button"
        onClick={() => void onClick()}
        className={cn("ui-btn ui-btn-secondary ui-btn-sm", className)}
        title={ariaLabel || label}
      >
        <span className="ui-btn-icon">{icon}</span>
        <span aria-live="polite">{status ?? label}</span>
      </button>
    );
  }
  const name = ariaLabel || "Copy to clipboard";
  return (
    <button
      type="button"
      onClick={() => void onClick()}
      aria-label={status ?? name}
      title={status ?? name}
      className={cn("ui-iconbtn ui-iconbtn-sm", className)}
    >
      <span className="ui-btn-icon">{icon}</span>
      <span className="sr-only" aria-live="polite">
        {status ?? ""}
      </span>
    </button>
  );
}

// ───────────────────────────── KeyValue ─────────────────────────────
const KV_COLUMNS: Record<1 | 2 | 3, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
};

/** Definition grid: small labels over values. Empty values render as an em dash. */
export function KeyValue({
  items,
  columns = 2,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3.5", KV_COLUMNS[columns] ?? KV_COLUMNS[2], className)}>
      {items.map((item, index) => {
        const empty = item.value === null || item.value === undefined || item.value === "" || item.value === false;
        return (
          <div key={`${item.label}-${index}`} className="min-w-0">
            <dt className="ui-label">{item.label}</dt>
            {/* the dash says "no value", so it is quiet but readable (ink-3), not the disabled ink-4 */}
            <dd className={cn("mt-1 break-words text-sm leading-5", empty ? "text-ink-3" : "text-ink")}>
              {empty ? "—" : item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
