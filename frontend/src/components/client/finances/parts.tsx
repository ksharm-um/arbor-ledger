"use client";

/**
 * Presentational pieces shared by the Finances tabs: the ruled surface that stat rows and equation strips are drawn on,
 * the equation strip itself, the aging split, the stacked rows that stand in for tables on narrow screens, and the
 * small loading and refresh marks.
 */
import { useId, type ReactNode } from "react";
import { Card, LoadingBlock, Spinner } from "@/components/ui";
import { Marker } from "@/components/domain";
import { Figure } from "@/components/fx";
import { money, pct } from "@/lib/format";
// the merging helper: a class passed in replaces the default for the same property
import { cn } from "@/lib/utils";
import type { AgingBucket } from "@/lib/types";

/**
 * One surface whose cells are separated by hairlines (the stat-strip look). The 1px gaps show the line colour, so the
 * grid can fold to any number of columns and every row stays ruled. Pair it with `CELL` on the children.
 */
export const RULED = "grid gap-px overflow-hidden rounded-[var(--r-card)] border border-line bg-line shadow-card";
/** A cell of a RULED grid. */
export const CELL = "min-w-0 bg-surface p-4 sm:p-5";

/** The small "updating" spinner beside a card title while a refetch runs with data still on screen. */
export function Refreshing({ active }: { active: boolean }) {
  return active ? <Spinner className="h-3.5 w-3.5 text-ink-3" label="Updating" /> : null;
}

/** The loading state of a whole tab. */
export function TabLoading({ rows }: { rows: number }) {
  return (
    <Card>
      <LoadingBlock rows={rows} />
    </Card>
  );
}

// ───────────────────────────── headers ─────────────────────────────
/**
 * A card's title, subtitle and actions, like the kit CardHeader, except that the title keeps at least 16rem: when the
 * card is too narrow for both, the actions move under the title instead of squeezing it into a thin column.
 */
export function CardTitle({
  title,
  subtitle,
  action,
  inset = false,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** inside `Card padded={false}`: its own padding and a hairline under it */
  inset?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-6 gap-y-3",
        inset ? "border-b border-line px-4 py-3.5 sm:px-5" : "mb-4",
        className,
      )}
    >
      <div className="min-w-0 flex-[1_1_16rem]">
        {/* h2: each card is a top-level section of its tab, right under the page title */}
        <h2 className="flex items-center gap-2 text-sm font-semibold leading-5 tracking-tight text-ink">{title}</h2>
        {subtitle ? <div className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{subtitle}</div> : null}
      </div>
      {action ? <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

/**
 * A page section with a title, a description and an action: the fx Section look (title row, hairline, content), but
 * the description stays with the title and the action moves under both when the row gets narrow.
 */
export function Block({
  title,
  description,
  action,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 border-b border-line pb-2.5">
        <div className="min-w-0 flex-[1_1_18rem]">
          <h2 id={headingId} className="flex min-h-8 items-center text-sm font-semibold leading-5 tracking-tight text-ink">
            {title}
          </h2>
          {description ? <p className="max-w-2xl text-[0.8125rem] leading-5 text-ink-3">{description}</p> : null}
        </div>
        {action ? <div className="flex min-h-8 max-w-full flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  );
}

// ───────────────────────────── EquationStrip ─────────────────────────────
export interface EquationTerm {
  label: string;
  amount: number;
  /** the operator in front of this term */
  operator?: "minus" | "equals";
  /** a short reading on the right of the label, e.g. "57.0% margin" */
  note?: string;
  explain: string;
  /** the bottom line the sum arrives at: set a little heavier */
  final?: boolean;
  /** a negative amount is bad news here and is shown in danger */
  flagNegative?: boolean;
  className?: string;
}

const GLYPH: Record<NonNullable<EquationTerm["operator"]>, string> = { minus: "−", equals: "=" };

/**
 * "Revenue − cost of goods = gross profit …" as one ruled row of figures, each with a one-line explanation. It is an
 * ordered list, so a screen reader hears the sum in order, operators included.
 */
export function EquationStrip({ terms, label, className }: { terms: EquationTerm[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} className={cn(RULED, className)}>
      {terms.map((term) => {
        const bad = Boolean(term.flagNegative) && term.amount < 0;
        return (
          <li key={term.label} className={cn(CELL, term.className)}>
            <p className="flex items-baseline gap-2 text-xs leading-4">
              {term.operator ? (
                <span aria-hidden="true" className="w-2.5 shrink-0 font-mono text-[0.8125rem] leading-4 text-ink-3">
                  {GLYPH[term.operator]}
                </span>
              ) : null}
              <span className={cn("min-w-0 flex-1 font-medium", term.final ? "text-ink" : "text-ink-3")}>
                {term.operator ? <span className="sr-only">{term.operator} </span> : null}
                {term.label}
              </span>
              {term.note ? <span className="shrink-0 tabular-nums text-ink-3">{term.note}</span> : null}
            </p>
            <Figure
              value={term.amount}
              dimCents={!bad}
              className={cn("ui-figure mt-2.5 block text-[1.375rem]", term.final && "font-semibold", bad && "text-danger-fg")}
            />
            <p className="mt-2 text-xs leading-[1.125rem] text-ink-3">{term.explain}</p>
          </li>
        );
      })}
    </ol>
  );
}

// ───────────────────────────── aging ─────────────────────────────
/** Where a bucket sits: further off, coming up, due within the week, or past its due date. */
type AgingKind = "later" | "upcoming" | "week" | "late";

/**
 * How a bucket is drawn. Age is shades of one neutral ink, lighter the further off it is, because colour only says
 * whose move it is (DESIGN_SYSTEM section 2): the overdue share is info, the client's move, and bills due within the
 * week are accent, queued for payment, exactly as the receivables and payables bars on Home draw them.
 */
const AGING_FILL: Record<AgingKind, string> = {
  later: "bg-chart-2",
  upcoming: "bg-ink-4",
  week: "bg-accent",
  late: "bg-info",
};

/** Read from the label: receivables run "Current" to "61+ days" (every bucket after "Current" is past due), payables "Due in 31+ days" to "Overdue". */
function agingKind(label: string): AgingKind {
  const text = label.trim().toLowerCase();
  if (/overdue|past due|\blate\b|^\d+\s*[-–]\s*\d+\s*days?$|^\d+\s*\+\s*days?$/.test(text)) return "late";
  if (/within 7|next 7|this week/.test(text)) return "week";
  if (/31\s*\+|over 30|more than 30/.test(text)) return "later";
  return "upcoming";
}

/** Bucket names in words: "Current" -> "Not due yet", "31-60 days" -> "31-60 days late", "61+ days" -> "More than 60 days late". */
function agingWords(label: string): string {
  const text = label.trim();
  if (/^current$/i.test(text)) return "Not due yet";
  const range = /^(\d+)\s*[-–]\s*(\d+)\s*days?$/i.exec(text);
  if (range) return `${range[1]}-${range[2]} days late`;
  const over = /^(\d+)\s*\+\s*days?$/i.exec(text);
  if (over) return `More than ${Math.max(0, Number(over[1]) - 1)} days late`;
  return text;
}

const AGING_LEGEND: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-1 @md:grid-cols-3",
  4: "grid-cols-2 @xl:grid-cols-4",
};

/**
 * The aging of receivables or payables: one bar split in proportion to the buckets (calm on the left, late on the
 * right) with a legend that gives each bucket in words, its count, its share and its exact amount; or a quiet line
 * when there is nothing to split. The bar is a picture of the legend, so it is hidden from assistive technology.
 */
export function AgingSplit({ buckets, noun }: { buckets: AgingBucket[]; noun: string }) {
  if (buckets.length === 0) return <p className="text-[0.8125rem] leading-5 text-ink-3">No aging data yet.</p>;
  const parts = buckets.map((bucket) => ({
    key: bucket.label,
    words: agingWords(bucket.label),
    kind: agingKind(bucket.label),
    count: bucket.count,
    amount: Number.isFinite(bucket.amount) ? Math.max(0, bucket.amount) : 0,
  }));
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  return (
    <div className="@container min-w-0">
      <div aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded-[3px]">
        {total > 0 ? (
          parts.map((part, index) =>
            part.amount > 0 ? (
              <span
                key={`${part.key}-${index}`}
                title={`${part.words}: ${money(part.amount)}`}
                style={{ flexGrow: part.amount }}
                className={cn("min-w-1 basis-0 rounded-[1px] transition-[flex-grow] duration-500 ease-out", AGING_FILL[part.kind])}
              />
            ) : null,
          )
        ) : (
          <span className="flex-1 rounded-[1px] bg-line-2" />
        )}
      </div>
      <dl className={cn("mt-3 grid gap-x-4 gap-y-3", AGING_LEGEND[parts.length] ?? "grid-cols-2 @xl:grid-cols-4")}>
        {parts.map((part, index) => (
          <div key={`${part.key}-${index}`} className="min-w-0">
            <dt className="flex items-start gap-1.5 text-xs leading-4 text-ink-3">
              <span aria-hidden="true" className={cn("mt-1 h-2 w-2 shrink-0 rounded-[2px]", AGING_FILL[part.kind])} />
              <span className="min-w-0">
                {part.words} · {part.count} {part.count === 1 ? noun : `${noun}s`}
                {total > 0 && part.amount > 0 ? ` · ${pct(part.amount / total, 0)}` : ""}
              </span>
            </dt>
            <dd
              className={cn(
                "mt-1 whitespace-nowrap font-mono text-[0.8125rem] leading-5 tracking-[-0.02em] tabular-nums",
                part.amount > 0 ? "text-ink" : "text-ink-3",
              )}
            >
              {money(part.amount)}
            </dd>
          </div>
        ))}
      </dl>
      {total > 0 ? null : <p className="mt-3 text-[0.8125rem] leading-5 text-ink-3">Nothing outstanding.</p>}
    </div>
  );
}

// ───────────────────────────── narrow lists ─────────────────────────────
/** One stacked row of a list that stands in for a table when its container is too narrow for the columns. */
export const LIST_ROW = "px-4 py-3.5 sm:px-5";

/** The first line of a stacked row: the name on the left, the amount on the right. */
export function RowHead({ name, amount, className }: { name: ReactNode; amount: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)}>
      <div className="min-w-0 text-sm font-medium leading-5 text-ink">{name}</div>
      <div className="shrink-0 whitespace-nowrap font-mono text-[0.8125rem] leading-5 tracking-[-0.02em] tabular-nums text-ink">
        {amount}
      </div>
    </div>
  );
}

// ───────────────────────────── MarkerLine ─────────────────────────────
/** A status marker followed by words that may wrap (StatusChip / StatusText stay on one line). */
export function MarkerLine({
  tone,
  children,
  className,
}: {
  tone: "slate" | "blue" | "teal" | "emerald" | "amber" | "rose";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex max-w-full items-start gap-2 text-[0.8125rem] leading-5", className)}>
      <Marker tone={tone} className="mt-[7px]" />
      <span className="min-w-0">{children}</span>
    </span>
  );
}
