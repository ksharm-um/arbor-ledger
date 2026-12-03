"use client";

/**
 * Small instruments: discrete progress, one dot per item, proportional parts, a ring gauge, a tiny trend.
 * Each one is a single quiet mark that sits under a number or inside a table cell. None of them is interactive, and
 * each carries its reading as text for assistive technology (colour is never the only carrier).
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Colour says whose move it is: accent / ok = the machine has it, warn = the firm's employee, info = the client,
 * danger = blocked. muted = nobody's move (done, neutral, not started).
 */
export type MeterTone = "accent" | "ok" | "warn" | "info" | "danger" | "muted";

const FILL: Record<MeterTone, string> = {
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  info: "bg-info",
  danger: "bg-danger",
  muted: "bg-ink-4",
};

/** For SVG marks drawn in currentColor. */
const INK: Record<MeterTone, string> = {
  accent: "text-accent",
  ok: "text-ok",
  warn: "text-warn",
  info: "text-info",
  danger: "text-danger",
  muted: "text-ink-3",
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

// ───────────────────────────── SegmentBar ─────────────────────────────
const SEGMENT: Record<"xs" | "sm" | "md", { bar: string; cell: string }> = {
  xs: { bar: "h-1 gap-0.5", cell: "rounded-[1px]" },
  sm: { bar: "h-1.5 gap-[3px]", cell: "rounded-[1.5px]" },
  md: { bar: "h-2 gap-1", cell: "rounded-[2px]" },
};
/** More cells than this stop reading as cells; the bar then shows the same proportion with fewer of them. */
const MAX_CELLS = 24;
/**
 * A filled cell must stand apart from an empty one (the line-2 track) at a glance, so a neutral bar fills in ink-3:
 * a full 6 of 6 never looks like an empty track. The other tones fill as everywhere else.
 */
const SEGMENT_FILL: Record<MeterTone, string> = { ...FILL, muted: "bg-ink-3" };

/**
 * Discrete progress: `total` cells, the first `value` filled. `activeIndex` (0-based) marks the cell in progress:
 * it is drawn lighter than a finished cell and breathes. Workflow steps, test runs (11 / 11), confidence.
 * Nothing to count (`total` 0): one empty track that reads "0 of 0".
 */
export function SegmentBar({
  total,
  value,
  tone = "accent",
  activeIndex,
  size = "sm",
  label,
  className,
}: {
  total: number;
  value: number;
  tone?: MeterTone;
  /** 0-based index of the cell that is in progress */
  activeIndex?: number | null;
  size?: "xs" | "sm" | "md";
  /** what is being counted, for the tooltip and screen readers: "Bill to Pay" */
  label?: string;
  className?: string;
}) {
  const whole = Math.max(0, Math.floor(finite(total)));
  const shape = SEGMENT[size] ?? SEGMENT.sm;
  if (whole === 0) {
    const empty = label ? `${label}: 0 of 0` : "0 of 0";
    return (
      <span role="img" aria-label={empty} title={empty} className={cn("flex w-full min-w-0 items-stretch", shape.bar, className)}>
        <span className={cn("flex-1 bg-line-2", shape.cell)} />
      </span>
    );
  }
  const done = clamp(Math.floor(finite(value)), 0, whole);
  const cells = Math.min(whole, MAX_CELLS);
  const scale = cells / whole;
  const filled = clamp(Math.round(done * scale), 0, cells);
  const hasActive = activeIndex !== null && activeIndex !== undefined && activeIndex >= 0 && activeIndex < whole;
  const active = hasActive ? clamp(Math.floor(activeIndex * scale), 0, cells - 1) : -1;
  const reading = `${done} of ${whole}${hasActive ? `, step ${Math.floor(activeIndex) + 1} in progress` : ""}`;
  const text = label ? `${label}: ${reading}` : reading;

  return (
    <span role="img" aria-label={text} title={text} className={cn("flex w-full min-w-0 items-stretch", shape.bar, className)}>
      {Array.from({ length: cells }, (_, index) => {
        const isActive = index === active;
        return (
          <span
            key={index}
            className={cn(
              "relative min-w-[3px] flex-1 overflow-hidden transition-colors duration-300",
              shape.cell,
              !isActive && index < filled ? SEGMENT_FILL[tone] : "bg-line-2",
            )}
          >
            {isActive ? (
              <>
                <span className={cn("absolute inset-0 opacity-35", SEGMENT_FILL[tone])} />
                <span className={cn("absolute inset-0 animate-pulse opacity-0", SEGMENT_FILL[tone])} />
              </>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}

// ───────────────────────────── DotMeter ─────────────────────────────
/**
 * One dot per item (a bill, an invoice, a document), coloured by the item's state. Each dot carries its item's label
 * as a tooltip; past `max` the rest collapse into "+N".
 */
export function DotMeter({
  items,
  max = 24,
  size = "sm",
  label,
  className,
}: {
  items: { tone: MeterTone; label?: string }[];
  max?: number;
  size?: "sm" | "md";
  /** the reading for screen readers: "8 open invoices, 2 overdue". Defaults to the number of items. */
  label?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return (
      <span className={className}>
        <span aria-hidden="true" className="text-ink-4">
          —
        </span>
        <span className="sr-only">{label ?? "None"}</span>
      </span>
    );
  }
  const limit = Math.max(1, Math.floor(finite(max)) || 1);
  const shown = items.length > limit ? items.slice(0, limit) : items;
  const hidden = items.slice(shown.length);
  const hiddenNames = hidden.map((item) => item.label).filter((name): name is string => Boolean(name));

  return (
    <span
      role="img"
      aria-label={label ?? `${items.length} ${items.length === 1 ? "item" : "items"}`}
      className={cn("inline-flex max-w-full flex-wrap items-center align-middle", size === "md" ? "gap-1" : "gap-[3px]", className)}
    >
      {shown.map((item, index) => (
        <span
          key={index}
          title={item.label}
          className={cn("shrink-0 rounded-[2px]", size === "md" ? "h-2 w-2" : "h-1.5 w-1.5", FILL[item.tone] ?? FILL.muted)}
        />
      ))}
      {hidden.length > 0 ? (
        <span
          title={hiddenNames.length > 0 ? hiddenNames.slice(0, 12).join(", ") + (hiddenNames.length > 12 ? " …" : "") : undefined}
          className="ml-0.5 font-mono text-[0.6875rem] leading-none tabular-nums text-ink-3"
        >
          +{hidden.length}
        </span>
      ) : null}
    </span>
  );
}

// ───────────────────────────── SplitBar ─────────────────────────────
const plainNumber = (n: number) => n.toLocaleString("en-US");

/** Legend columns per width of the bar itself: all parts in one row when they fit, otherwise even rows. */
const LEGEND_COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-1 @2xs:grid-cols-3",
  4: "grid-cols-2 @sm:grid-cols-4",
  5: "grid-cols-2 @xs:grid-cols-3 @lg:grid-cols-5",
  6: "grid-cols-2 @xs:grid-cols-3 @xl:grid-cols-6",
};
const LEGEND_MANY = "grid-cols-2 @xs:grid-cols-3 @lg:grid-cols-4";

/**
 * One bar split in proportion to its parts, with hairline gaps, and (by default) a legend that gives every part its
 * label and exact value. Receivables and payables aging.
 * With the legend it is a size container: it needs a width from its parent (a block, a grid cell, `w-*`).
 */
export function SplitBar({
  parts,
  format = plainNumber,
  legend = true,
  className,
}: {
  parts: { value: number; tone: MeterTone; label: string }[];
  /** how a part's value is written in the legend and the tooltips, e.g. `money`. Default: grouped number. */
  format?: (n: number) => string;
  /** the labelled values under the bar. Default true; without it the bar carries the reading as its label. */
  legend?: boolean;
  className?: string;
}) {
  const rows = parts.map((part) => ({ ...part, value: Math.max(0, finite(part.value)) }));
  const total = rows.reduce((sum, part) => sum + part.value, 0);
  const reading = rows.map((part) => `${part.label} ${format(part.value)}`).join(", ");

  return (
    <div className={cn("min-w-0", legend && "@container", className)}>
      <div
        role={legend ? undefined : "img"}
        aria-label={legend ? undefined : reading}
        aria-hidden={legend ? true : undefined}
        className="flex h-2 w-full gap-0.5 overflow-hidden rounded-[3px]"
      >
        {total > 0 ? (
          rows.map((part, index) =>
            part.value > 0 ? (
              <span
                key={`${part.label}-${index}`}
                title={`${part.label}: ${format(part.value)}`}
                style={{ flexGrow: part.value }}
                className={cn("min-w-1 basis-0 rounded-[1px] transition-[flex-grow] duration-500 ease-out", FILL[part.tone] ?? FILL.muted)}
              />
            ) : null,
          )
        ) : (
          <span className="flex-1 rounded-[1px] bg-line-2" />
        )}
      </div>
      {legend ? (
        <dl className={cn("mt-3 grid gap-x-4 gap-y-3", LEGEND_COLUMNS[rows.length] ?? LEGEND_MANY)}>
          {rows.map((part, index) => (
            <div key={`${part.label}-${index}`} className="min-w-0">
              <dt className="flex items-start gap-1.5 text-xs leading-4 text-ink-3">
                <span aria-hidden="true" className={cn("mt-1 h-2 w-2 shrink-0 rounded-[2px]", FILL[part.tone] ?? FILL.muted)} />
                <span className="min-w-0">{part.label}</span>
              </dt>
              <dd
                className={cn(
                  "mt-1 whitespace-nowrap font-mono text-[0.8125rem] leading-5 tracking-[-0.02em] tabular-nums",
                  part.value > 0 ? "text-ink" : "text-ink-3",
                )}
              >
                {format(part.value)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

// ───────────────────────────── Ring ─────────────────────────────
/** Ring gauge for a 0..1 value, with room in the middle for a short reading ("6/9", "87%"). */
export function Ring({
  value,
  size = 48,
  stroke = 4,
  tone = "accent",
  children,
  label,
  className,
}: {
  /** 0..1 */
  value: number;
  /** outer diameter in px. Default 48. */
  size?: number;
  /** ring thickness in px. Default 4. */
  stroke?: number;
  tone?: MeterTone;
  /** shown in the middle of the ring */
  children?: ReactNode;
  /** what is being measured, for screen readers: "November close" */
  label?: string;
  className?: string;
}) {
  const share = clamp(finite(value), 0, 1);
  const box = Math.max(8, finite(size));
  const width = clamp(finite(stroke), 1, box / 2);
  const radius = (box - width) / 2;
  const circumference = 2 * Math.PI * radius;
  const text = `${label ?? "Progress"}: ${Math.round(share * 100)}%`;

  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      className={cn("relative inline-flex shrink-0 items-center justify-center align-middle", className)}
      style={{ width: box, height: box }}
    >
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} fill="none" aria-hidden="true" className="-rotate-90">
        <circle cx={box / 2} cy={box / 2} r={radius} strokeWidth={width} className="stroke-line-2" />
        <circle
          cx={box / 2}
          cy={box / 2}
          r={radius}
          strokeWidth={width}
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - share)}
          className={cn("transition-[stroke-dashoffset] duration-700 ease-out", INK[tone] ?? INK.accent)}
        />
      </svg>
      {children !== undefined && children !== null && children !== false ? (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-medium leading-none tabular-nums text-ink">
          {children}
        </span>
      ) : null}
    </span>
  );
}

// ───────────────────────────── Sparkbars ─────────────────────────────
const BAR_WIDTH = 3;
const BAR_GAP = 2;
/** When every value is within this share of the largest, the differences are stretched so the trend still shows. */
const BAR_FLOOR = 0.3;

/**
 * A tiny row of bars for a trend inside a table cell. The latest value is drawn at full strength, the ones before
 * it quieter. Values below zero hang under the baseline. It shows the shape of a trend, not exact proportions:
 * a series whose values are close together is stretched so its rise or fall stays visible.
 */
export function Sparkbars({
  values,
  tone = "muted",
  height = 20,
  label,
  className,
}: {
  values: number[];
  tone?: MeterTone;
  /** px. Default 20. */
  height?: number;
  /** the reading for screen readers. Defaults to the direction of the trend. */
  label?: string;
  className?: string;
}) {
  const points = values.map(finite);
  if (points.length === 0) {
    return (
      <span className={className}>
        <span aria-hidden="true" className="text-ink-4">
          —
        </span>
        <span className="sr-only">{label ?? "No trend yet"}</span>
      </span>
    );
  }
  const tall = Math.max(4, finite(height));
  const top = Math.max(0, ...points);
  const bottom = Math.min(0, ...points);
  const span = top - bottom || 1;
  const zero = (top / span) * tall;
  const sizes = points.map(Math.abs);
  const low = Math.min(...sizes);
  const high = Math.max(...sizes);
  const stretch = (bottom === 0 || top === 0) && high > 0 && low / high > BAR_FLOOR;
  const share = (size: number) => {
    if (!stretch) return size / span;
    if (high === low) return 0.6;
    return BAR_FLOOR + (1 - BAR_FLOOR) * ((size - low) / (high - low));
  };
  const width = points.length * (BAR_WIDTH + BAR_GAP) - BAR_GAP;
  const first = points[0];
  const last = points[points.length - 1];
  const direction = last > first ? "rising" : last < first ? "falling" : "flat";
  const text = label ?? `Trend over ${points.length} ${points.length === 1 ? "period" : "periods"}: ${direction}`;

  return (
    <svg
      role="img"
      aria-label={text}
      width={width}
      height={tall}
      viewBox={`0 0 ${width} ${tall}`}
      className={cn("inline-block shrink-0 align-middle", INK[tone] ?? INK.muted, className)}
    >
      <title>{text}</title>
      {points.map((point, index) => {
        const size = Math.max(1.5, share(Math.abs(point)) * tall);
        const y = point >= 0 ? Math.max(0, zero - size) : Math.min(tall - size, zero);
        return (
          <rect
            key={index}
            x={index * (BAR_WIDTH + BAR_GAP)}
            y={y}
            width={BAR_WIDTH}
            height={size}
            rx={0.75}
            fill="currentColor"
            opacity={index === points.length - 1 ? 1 : 0.42}
          />
        );
      })}
    </svg>
  );
}
