"use client";

/** Hand-written SVG charts. No chart library: viewBox tracks the container width so text stays crisp. */
import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ChartColumn } from "lucide-react";
import { cn, money, moneyCompact, pct } from "@/lib/format";
import type { AgingBucket } from "@/lib/types";
import { useElementWidth } from "./shared";

// ───────────────────────────── BarChart ─────────────────────────────
export interface BarSeriesValue {
  key: string;
  label: string;
  value: number;
  /** any CSS colour, including `var(--chart-2)`. Left out, the series takes var(--chart-1) … var(--chart-4) in order. */
  color?: string;
  /** "hatch" draws the bar as diagonal lines with an outline: for the quiet comparison series. Default "solid". */
  pattern?: "solid" | "hatch";
}
export interface BarGroup {
  label: string;
  values: BarSeriesValue[];
}

type BarPattern = NonNullable<BarSeriesValue["pattern"]>;
interface Series {
  key: string;
  label: string;
  color: string;
  pattern: BarPattern;
}

/** Series colours when the caller names none: primary, quiet comparison, signal, second signal. */
const SERIES_TOKENS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

function niceStep(range: number, intervals: number): number {
  if (!(range > 0)) return 1;
  const raw = range / intervals;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
}

/** Bar with a 2px rounded data-end and a square end on the baseline. */
function barPath(x: number, w: number, y0: number, y1: number): string {
  const h = Math.abs(y1 - y0);
  const r = Math.min(2, w / 2, h);
  if (h < 0.5) return `M${x},${y0}h${w}v${y1 <= y0 ? -0.75 : 0.75}h${-w}Z`;
  if (y1 < y0) {
    // above the baseline: rounded top
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  }
  // below the baseline: rounded bottom
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

/** "$25.0k" -> "$25k" for axis ticks only. */
function tidyTick(text: string): string {
  return text.replace(/\.0+(?=[a-zA-Z%]*$)/, "");
}

/** Legend / tooltip key that mirrors the mark: a filled square, or a hatched one for a hatched series. */
function SeriesKey({ color, pattern, className }: { color: string; pattern: BarPattern; className?: string }) {
  const style: CSSProperties =
    pattern === "hatch"
      ? {
          backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 1.25px, transparent 1.25px 3.5px)`,
          boxShadow: `inset 0 0 0 1px ${color}`,
        }
      : { backgroundColor: color };
  return <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-[2px]", className)} style={style} />;
}

/**
 * Grouped bars: one group per `data` item, one bar per series. Handles negative values
 * (bars hang below a zero line), a single series, and empty data.
 */
export function BarChart({
  data,
  height = 240,
  format = moneyCompact,
  className,
  ariaLabel,
}: {
  data: BarGroup[];
  height?: number;
  format?: (n: number) => string;
  className?: string;
  /** optional accessible name, e.g. "Revenue and expenses by month" */
  ariaLabel?: string;
}) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(640);
  const [activeRaw, setActive] = useState<number | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const groups = useMemo(() => (data ?? []).filter((g) => g && Array.isArray(g.values)), [data]);
  const series = useMemo(() => {
    const seen = new Map<string, Series>();
    for (const g of groups) {
      for (const v of g.values) {
        if (seen.has(v.key)) continue;
        seen.set(v.key, {
          key: v.key,
          label: v.label,
          color: v.color || SERIES_TOKENS[seen.size % SERIES_TOKENS.length],
          pattern: v.pattern ?? "solid",
        });
      }
    }
    return [...seen.values()];
  }, [groups]);

  /** one SVG pattern per colour that is drawn hatched somewhere in the chart */
  const hatchColors = useMemo(() => {
    const byKey = new Map(series.map((s) => [s.key, s]));
    const colors: string[] = [];
    for (const g of groups) {
      for (const v of g.values) {
        const s = byKey.get(v.key);
        if (!s || (v.pattern ?? s.pattern) !== "hatch") continue;
        const color = v.color || s.color;
        if (!colors.includes(color)) colors.push(color);
      }
    }
    return colors;
  }, [groups, series]);

  const hasData = groups.length > 0 && series.length > 0;
  // the data can shrink while a group is hovered
  const active = activeRaw !== null && activeRaw < groups.length ? activeRaw : null;

  const scale = useMemo(() => {
    const all = groups.flatMap((g) => g.values.map((v) => (Number.isFinite(v.value) ? v.value : 0)));
    const rawMin = Math.min(0, ...all);
    const rawMax = Math.max(0, ...all);
    if (rawMin === 0 && rawMax === 0) return { lo: 0, hi: 1, ticks: [0], negative: false };
    const span = rawMax - rawMin;
    const step = niceStep(span, 4);
    const lo = Math.floor(rawMin / step) * step;
    const hi = Math.max(Math.ceil(rawMax / step) * step, lo + step);
    const ticks: number[] = [];
    for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.abs(v) < step / 1000 ? 0 : Number(v.toPrecision(12)));
    return { lo, hi, ticks, negative: rawMin < 0 };
  }, [groups]);

  if (!hasData) {
    return (
      <div
        ref={wrapRef}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-2 rounded-[var(--r-ctl)] border border-dashed border-line-2 text-center",
          className,
        )}
        style={{ height }}
      >
        <ChartColumn className="h-4 w-4 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
        <p className="text-[0.8125rem] text-ink-3">No data to chart yet</p>
      </div>
    );
  }

  const tickLabels = scale.ticks.map((t) => tidyTick(format(t)));
  const longest = tickLabels.reduce((m, t) => Math.max(m, t.length), 0);
  const margin = { top: 8, right: 0, bottom: 24, left: Math.min(76, Math.max(30, longest * 6.4 + 10)) };
  const w = Math.max(width, 220);
  const plotW = Math.max(40, w - margin.left - margin.right);
  const plotH = Math.max(40, height - margin.top - margin.bottom);
  const y = (v: number) => margin.top + plotH - ((v - scale.lo) / (scale.hi - scale.lo)) * plotH;
  const y0 = y(0);

  const n = groups.length;
  const groupW = plotW / n;
  const m = Math.max(1, series.length);
  const gap = 2;
  // thin bars in a tight cluster; whatever is left of the slot stays empty
  const barW = Math.max(2, Math.min(20, (groupW * 0.62 - gap * (m - 1)) / m));
  const clusterW = m * barW + (m - 1) * gap;
  // skip x labels when they would collide
  const labelEvery = Math.max(1, Math.ceil(46 / groupW));

  const activeGroup = active !== null ? groups[active] : null;
  const activeCenter = active !== null ? margin.left + groupW * active + groupW / 2 : 0;
  const tooltipLeft = activeCenter <= w / 2;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActive((prev) => (prev === null ? 0 : Math.min(n - 1, prev + 1)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActive((prev) => (prev === null ? n - 1 : Math.max(0, prev - 1)));
    } else if (e.key === "Escape") {
      setActive(null);
    }
  };

  return (
    <div className={cn("w-full", className)}>
      <div
        ref={wrapRef}
        className="relative w-full rounded-[var(--r-ctl)]"
        tabIndex={0}
        role="group"
        aria-label={`${ariaLabel ?? `Bar chart of ${series.map((s) => s.label).join(", ")}`}. Use the left and right arrow keys to read each group.`}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerLeave={(e) => {
          // a touch "leave" fires on finger-up; keep the tooltip until the reader taps elsewhere
          if (e.pointerType !== "touch") setActive(null);
        }}
      >
        <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} aria-hidden="true" className="block overflow-visible">
          {hatchColors.length > 0 ? (
            <defs>
              {hatchColors.map((color, i) => (
                <pattern key={color} id={`${uid}-hatch-${i}`} width={4.5} height={4.5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={1.25} height={4.5} style={{ fill: color }} />
                </pattern>
              ))}
            </defs>
          ) : null}

          {/* a few hairlines + y ticks */}
          {scale.ticks.map((t, i) => (
            <g key={t}>
              <line
                x1={margin.left}
                x2={w - margin.right}
                y1={y(t)}
                y2={y(t)}
                className={t === 0 ? "stroke-line-2" : "stroke-line"}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              {i === 0 || tickLabels[i] !== tickLabels[i - 1] ? (
                <text
                  x={margin.left - 8}
                  y={y(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={11}
                  className="fill-ink-3"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {tickLabels[i]}
                </text>
              ) : null}
            </g>
          ))}

          {/* bars: the group under the pointer keeps its ink, the others step back */}
          {groups.map((g, gi) => {
            const startX = margin.left + groupW * gi + (groupW - clusterW) / 2;
            return (
              <g key={`${g.label}-${gi}`} className="transition-opacity duration-150" opacity={active === null || active === gi ? 1 : 0.32}>
                {series.map((s, si) => {
                  const v = g.values.find((item) => item.key === s.key);
                  if (!v || !Number.isFinite(v.value)) return null;
                  const x = startX + si * (barW + gap);
                  const yv = y(v.value);
                  const color = v.color || s.color;
                  if ((v.pattern ?? s.pattern) !== "hatch") {
                    return <path key={s.key} d={barPath(x, barW, y0, yv)} style={{ fill: color }} />;
                  }
                  // hatched: the lines carry the colour, a 1px outline keeps the bar's shape
                  const inset = Math.abs(yv - y0) > 1 ? (yv < y0 ? 0.5 : -0.5) : 0;
                  return (
                    <g key={s.key}>
                      <path d={barPath(x, barW, y0, yv)} fill={`url(#${uid}-hatch-${hatchColors.indexOf(color)})`} />
                      <path d={barPath(x + 0.5, Math.max(1, barW - 1), y0, yv + inset)} fill="none" strokeWidth={1} style={{ stroke: color }} />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* zero line drawn over the bars when there are negatives */}
          {scale.negative ? (
            <line x1={margin.left} x2={w - margin.right} y1={y0} y2={y0} className="stroke-ink-4" strokeWidth={1} shapeRendering="crispEdges" />
          ) : null}

          {/* x labels */}
          {groups.map((g, gi) =>
            gi % labelEvery === 0 || gi === active ? (
              <text
                key={`x-${gi}`}
                x={margin.left + groupW * gi + groupW / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize={11}
                className={gi === active ? "fill-ink" : "fill-ink-3"}
                fontWeight={gi === active ? 500 : 400}
              >
                {g.label}
              </text>
            ) : null,
          )}

          {/* hit targets: the whole column, not just the painted bar */}
          {groups.map((g, gi) => (
            <rect
              key={`hit-${gi}`}
              x={margin.left + groupW * gi}
              y={0}
              width={groupW}
              height={height}
              fill="transparent"
              onPointerEnter={() => setActive(gi)}
              onPointerMove={() => setActive((prev) => (prev === gi ? prev : gi))}
              onPointerDown={() => setActive(gi)}
            />
          ))}
        </svg>

        {activeGroup ? (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 min-w-[9.5rem] max-w-[15rem] animate-fade-in rounded-[var(--r-ctl)] border border-line-2 bg-raised px-3 py-2.5 shadow-pop"
            style={
              tooltipLeft
                ? { left: Math.min(w - 150, activeCenter + groupW / 2 + 6) }
                : { right: Math.min(w - 150, w - activeCenter + groupW / 2 + 6) }
            }
          >
            <p className="mb-1.5 text-xs font-medium leading-4 text-ink">{activeGroup.label}</p>
            <ul className="space-y-1">
              {series.map((s) => {
                const v = activeGroup.values.find((item) => item.key === s.key);
                return (
                  <li key={s.key} className="flex items-center justify-between gap-5 text-xs leading-4">
                    <span className="flex min-w-0 items-center gap-1.5 text-ink-3">
                      <SeriesKey color={v?.color || s.color} pattern={v?.pattern ?? s.pattern} />
                      <span className="truncate">{s.label}</span>
                    </span>
                    <span className="font-mono font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {v && Number.isFinite(v.value) ? format(v.value) : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      {series.length > 1 ? (
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ paddingLeft: margin.left }} aria-label="Legend">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5 text-xs leading-4 text-ink-2">
              <SeriesKey color={s.color} pattern={s.pattern} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}

      {/* table view for screen readers: every value in the chart. The wrapper does the hiding: a table ignores
          `width: 1px`, so an sr-only <table> keeps its full width and can push the page sideways. */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel ?? "Chart data"}</caption>
          <thead>
            <tr>
              <th scope="col">Group</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g, gi) => (
              <tr key={`${g.label}-${gi}`}>
                <th scope="row">{g.label}</th>
                {series.map((s) => {
                  const v = g.values.find((item) => item.key === s.key);
                  return <td key={s.key}>{v && Number.isFinite(v.value) ? format(v.value) : ""}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────────────────────────── Sparkline ─────────────────────────────
/**
 * Small trend line: a fine stroke, a soft area fade and an end dot. It draws in `currentColor` unless `color` is
 * given, so it takes the text colour of wherever it sits (`className="text-accent-fg"`); `color` accepts any CSS colour.
 */
export function Sparkline({
  values,
  color = "currentColor",
  width = 120,
  height = 32,
  className,
  ariaLabel,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clean = (values ?? []).filter((v) => Number.isFinite(v));
  const pad = 3;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);

  if (clean.length === 0) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel ?? "No trend data"}
        className={cn("max-w-full", className)}
      >
        <line x1={pad} x2={width - pad} y1={height / 2} y2={height / 2} className="stroke-line-2" strokeWidth={1.5} strokeDasharray="3 4" strokeLinecap="round" />
      </svg>
    );
  }

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min;
  const points = clean.map((v, i) => ({
    x: pad + (clean.length === 1 ? innerW : (i / (clean.length - 1)) * innerW),
    y: span === 0 ? pad + innerH / 2 : pad + innerH - ((v - min) / span) * innerH,
  }));
  if (points.length === 1) points.unshift({ x: pad, y: points[0].y });

  // smooth-ish: cubic segments with horizontal control handles (no overshoot)
  let line = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const mx = ((a.x + b.x) / 2).toFixed(2);
    line += `C${mx},${a.y.toFixed(2)} ${mx},${b.y.toFixed(2)} ${b.x.toFixed(2)},${b.y.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  const area = `${line}L${last.x.toFixed(2)},${height}L${points[0].x.toFixed(2)},${height}Z`;
  const first = clean[0];
  const end = clean[clean.length - 1];
  const direction = end > first ? "trending up" : end < first ? "trending down" : "flat";

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={ariaLabel ?? `Trend over ${clean.length} points, ${direction}`}
      className={cn("max-w-full overflow-visible", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.16 }} />
          <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" style={{ stroke: color }} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r={2.25} style={{ fill: color }} />
    </svg>
  );
}

// ───────────────────────────── AgingBars ─────────────────────────────
/** How late a bucket is. Colour says whose problem it is becoming; the label always says it in words. */
export type AgingTone = "ok" | "neutral" | "warn" | "danger" | "quiet";

const AGING_FILL: Record<AgingTone, string> = {
  ok: "bg-ok",
  neutral: "bg-ink-3",
  warn: "bg-warn",
  danger: "bg-danger",
  quiet: "bg-ink-4",
};

/** Buckets in aging order when a label says nothing we recognise: current, 1-30, 31-60, then everything later. */
const AGING_ORDER: AgingTone[] = ["ok", "neutral", "warn", "danger"];

/**
 * Receivables age from "Current" towards "61+ days"; payables are listed from "Overdue" towards "Due in 31+ days".
 * Read the severity from the label so both come out right, and fall back to the position in the list.
 */
function agingTone(label: string, index: number): AgingTone {
  const text = (label ?? "").toLowerCase();
  if (/overdue|past due|\b61|\b9[01]\b|90\+/.test(text)) return "danger";
  if (/current|not (yet )?due/.test(text)) return "ok";
  if (/\b31\s*[-–]\s*60|within 7|next 7/.test(text)) return "warn";
  if (/\b1\s*[-–]\s*30|\b8\s*[-–]\s*30/.test(text)) return "neutral";
  if (/\b31\+/.test(text)) return "quiet";
  return AGING_ORDER[Math.min(index, AGING_ORDER.length - 1)];
}

/** One proportional bar split by aging bucket, over a small legend with the amount and count of each bucket. */
export function AgingBars({
  buckets,
  noun = "item",
  tones,
  className,
}: {
  buckets: AgingBucket[];
  /** optional: what is being counted, e.g. "invoice" or "bill" */
  noun?: string;
  /** optional: the tone of each bucket, in order, when the labels are not the standard aging labels */
  tones?: AgingTone[];
  className?: string;
}) {
  const rows = buckets ?? [];
  const total = rows.reduce((sum, b) => sum + Math.max(0, b.amount || 0), 0);
  const plural = (count: number) => `${count} ${noun}${count === 1 ? "" : "s"}`;
  const toneOf = (b: AgingBucket, i: number): AgingTone => tones?.[i] ?? agingTone(b.label, i);

  if (rows.length === 0) {
    return <p className={cn("py-3 text-[0.8125rem] text-ink-3", className)}>No aging data yet.</p>;
  }

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn("flex h-2 w-full gap-px overflow-hidden rounded-[2px]", total > 0 ? null : "bg-line")}
        role="img"
        aria-label={
          total > 0
            ? `Aging: ${rows.map((b) => `${b.label} ${money(b.amount)}`).join(", ")}`
            : "Nothing outstanding"
        }
      >
        {total > 0
          ? rows.map((b, i) =>
              b.amount > 0 ? (
                <span
                  key={b.label}
                  className={cn("h-full min-w-[3px]", AGING_FILL[toneOf(b, i)])}
                  style={{ flexGrow: b.amount, flexBasis: 0 }}
                  title={`${b.label}: ${money(b.amount)} · ${plural(b.count)} · ${pct(b.amount / total, 0)}`}
                />
              ) : null,
            )
          : null}
      </div>

      <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-5 gap-y-3">
        {rows.map((b, i) => (
          <li key={b.label} className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs leading-4 text-ink-2">
              <span className={cn("h-2 w-2 shrink-0 rounded-[2px]", AGING_FILL[toneOf(b, i)])} aria-hidden="true" />
              <span className="truncate">{b.label}</span>
            </p>
            <p className={cn("mt-1 font-mono text-[0.8125rem] leading-5 tabular-nums tracking-[-0.02em]", b.amount > 0 ? "text-ink" : "text-ink-4")}>
              {money(b.amount)}
            </p>
            <p className="text-xs leading-4 text-ink-3">
              {plural(b.count)}
              {total > 0 && b.amount > 0 ? ` · ${pct(Math.max(0, b.amount) / total, 0)}` : ""}
            </p>
          </li>
        ))}
      </ul>
      {total <= 0 ? <p className="mt-2 text-xs text-ink-3">Nothing outstanding.</p> : null}
    </div>
  );
}
