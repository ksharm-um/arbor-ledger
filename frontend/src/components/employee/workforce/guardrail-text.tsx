"use client";

import { GuardrailBadge } from "@/components/domain";
import { cn } from "@/lib/format";
import type { GuardrailClass } from "@/lib/types";

const CLASS = /\b[ABCD]\b/g;
/** "A (read-only)", "B - drafts need an employee", "B/C - only after sign-off": the class first, then the condition. */
const LEADING = /^([ABCD](?:\s*\/\s*[ABCD])*)\s*(?:\((.+)\)|[-–]\s*(.+))$/;

function sentence(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * A tool's guardrail as the registry states it, read with the class tiles (A ok, B warn, C info, D danger).
 * A single class ("C") is the standard guardrail badge with its label; a class with a condition ("A (read-only)")
 * is the tile and the condition; a mixed statement ("A or B by policy; D on bank mismatch") is one tile per class
 * it names, then the statement as written.
 */
export function GuardrailText({ text, className }: { text: string; className?: string }) {
  const value = (text ?? "").trim();
  if (!value) return <span className={cn("text-xs text-ink-3", className)}>—</span>;
  if (/^[ABCD]$/.test(value)) return <GuardrailBadge klass={value as GuardrailClass} className={cn("text-xs", className)} />;

  const leading = LEADING.exec(value);
  const classes = [...new Set((leading ? leading[1] : value).match(CLASS) ?? [])] as GuardrailClass[];
  const note = leading ? sentence((leading[2] ?? leading[3] ?? "").trim()) : value;

  return (
    <span className={cn("inline-flex max-w-full items-start gap-2", className)} title={`Guardrail: ${value}`}>
      {classes.length > 0 ? (
        <span className="flex shrink-0 items-center gap-1 pt-px">
          {classes.map((klass) => (
            <GuardrailBadge key={klass} klass={klass} compact />
          ))}
        </span>
      ) : null}
      <span className="min-w-0 text-xs leading-[1.125rem] text-ink-2">{note}</span>
    </span>
  );
}
