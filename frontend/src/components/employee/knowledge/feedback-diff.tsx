"use client";

import { ArrowRight } from "lucide-react";
import { money, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

type Values = Record<string, unknown>;

/** `account_code` + `account_name` read better as one "Account" value. */
function normalise(obj: Values | null): Values | null {
  if (!obj) return null;
  const out: Values = {};
  const code = obj.account_code;
  const name = obj.account_name;
  if (code !== undefined || name !== undefined) {
    out.account = [code, name].filter((part) => part !== null && part !== undefined && part !== "").join(" ") || null;
  }
  for (const [key, value] of Object.entries(obj)) {
    if (key === "account_code" || key === "account_name") continue;
    out[key] = value;
  }
  return out;
}

function format(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return /amount|total|price|balance|usd/i.test(key) ? money(value) : value.toLocaleString("en-US");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((item) => (typeof item === "object" ? JSON.stringify(item) : String(item))).join(", ");
  return JSON.stringify(value);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** An account value "6500 Repairs & Maintenance" shows its code in mono, like everywhere else. */
function Value({ field, text }: { field: string; text: string }) {
  const match = field === "account" ? /^(\d{3,6})\s+(.+)$/.exec(text) : null;
  if (!match) return <>{text}</>;
  return (
    <>
      <span className="font-mono text-[0.78125rem] tabular-nums tracking-[-0.01em]">{match[1]}</span> {match[2]}
    </>
  );
}

/** Before -> after of a captured correction, one row per field. Renders nothing when there is nothing to compare. */
export function FeedbackDiff({
  before,
  after,
  className,
}: {
  before: Values | null;
  after: Values | null;
  className?: string;
}) {
  const b = normalise(before);
  const a = normalise(after);
  if (!b && !a) return null;
  const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])];
  if (keys.length === 0) return null;

  return (
    <dl className={cn("divide-y divide-line rounded-[var(--r-ctl)] border border-line bg-well text-[0.8125rem]", className)}>
      {keys.map((key) => {
        const hasBefore = b !== null && key in b;
        const hasAfter = a !== null && key in a;
        const beforeValue = b ? b[key] : undefined;
        const afterValue = a ? a[key] : undefined;
        const unchanged = hasBefore && hasAfter && same(beforeValue, afterValue);
        return (
          <div key={key} className="flex flex-col gap-x-4 gap-y-1 px-3 py-2.5 sm:flex-row sm:items-baseline">
            <dt className="ui-label w-24 shrink-0">{titleCase(key)}</dt>
            <dd className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-5">
              {unchanged ? (
                <>
                  <span className="break-words font-medium text-ink">
                    <Value field={key} text={format(key, afterValue)} />
                  </span>
                  <span className="text-xs text-ink-3">unchanged</span>
                </>
              ) : (
                <>
                  {hasBefore ? (
                    <span className="break-words text-ink-3 line-through decoration-ink-4">
                      <span className="sr-only">Before: </span>
                      <Value field={key} text={format(key, beforeValue)} />
                    </span>
                  ) : null}
                  {hasBefore && (hasAfter || a === null) ? (
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                  ) : null}
                  {hasAfter ? (
                    <span className="break-words font-medium text-ink">
                      <span className="sr-only">After: </span>
                      <Value field={key} text={format(key, afterValue)} />
                    </span>
                  ) : a === null ? (
                    <span className="text-ink-3">not booked</span>
                  ) : null}
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
