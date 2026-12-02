"use client";

/**
 * Figure: the headline number.
 *
 * Built on the vendored React Bits Counter (components/vendor/reactbits/Counter.tsx), an odometer. It was picked over
 * CountUp, Magic UI's NumberTicker and the registry SlidingNumber because it is the only one that prints the real
 * value on the first paint, rolls only the digits that changed when the value changes, and stays still when a
 * refresh brings the same value back.
 */
import { useMemo } from "react";
import { Counter } from "@/components/vendor/reactbits/Counter";
import { money, moneyCompact, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

export type FigureFormat = "money" | "money0" | "compact" | "percent" | "points" | "int";

/** Every named format is a helper from lib/format.ts, so a Figure reads exactly like the same number elsewhere. */
const FORMATTERS: Record<FigureFormat, (n: number) => string> = {
  /** 74783.03 -> "$74,783.03" */
  money: (n) => money(n),
  /** 74783.03 -> "$74,783" */
  money0: (n) => money(n, { cents: false }),
  /** 74783.03 -> "$74.8k" */
  compact: (n) => moneyCompact(n),
  /** a ratio: 0.57 -> "57.0%" */
  percent: (n) => pct(n),
  /** the difference between two ratios: -0.05 -> "-5.0 pts" */
  points: (n) => {
    const points = n * 100;
    const flat = Math.abs(points) < 0.05;
    return `${points > 0 && !flat ? "+" : ""}${flat ? "0.0" : points.toFixed(1)} pts`;
  },
  /** 1284.4 -> "1,284" */
  int: (n) => (Math.round(n) || 0).toLocaleString("en-US"),
};

/** What the odometer needs to print `text`: the number in the middle, and the fixed text on either side of it. */
interface Rolling {
  prefix: string;
  suffix: string;
  value: number;
  decimals: number;
  grouping: boolean;
  minDigits: number;
}

const NUMBER = /^(\D*)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/;

/**
 * Splits a formatted string into "-$" + 1,234.56 + " pts" so the digits can roll while the rest stands still.
 * Returns null when the odometer would not print exactly what the formatter wrote (the caller then shows plain text),
 * so an unusual custom format is never altered, only not animated.
 */
function toRolling(text: string): Rolling | null {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const [, prefix, body, suffix] = match;
  const [whole, fraction = ""] = body.split(".");
  const digits = whole.replace(/,/g, "");
  const value = Number(fraction ? `${digits}.${fraction}` : digits);
  const grouping = whole.includes(",");
  const minDigits = digits.length > 1 && digits.startsWith("0") ? digits.length : 1;
  if (!Number.isFinite(value) || fraction.length > 20 || minDigits > 21) return null;
  const printed = new Intl.NumberFormat("en-US", {
    useGrouping: grouping,
    minimumIntegerDigits: minDigits,
    minimumFractionDigits: fraction.length,
    maximumFractionDigits: fraction.length,
  }).format(value);
  return printed === body ? { prefix, suffix, value, decimals: fraction.length, grouping, minDigits } : null;
}

const GROUPED: Intl.NumberFormatOptions = { useGrouping: true };
const UNGROUPED: Intl.NumberFormatOptions = { useGrouping: false };

const BASE = "inline-block whitespace-nowrap tabular-nums";
/** The odometer marks its decimal point `data-slot="d"` and its fraction digits `data-slot="f0"`, `"f1"`. */
const ROLLING_CENTS =
  "[&_[data-slot=d]]:text-[0.56em] [&_[data-slot=d]]:text-ink-3 [&_[data-slot^=f]]:text-[0.56em] [&_[data-slot^=f]]:text-ink-3";

/**
 * The headline number: tabular, the real value on the first paint, and a roll to the new value when it changes.
 * Size, weight and colour come from `className` (`ui-figure text-5xl`); with no className it takes the type of the
 * text around it, so it can be dropped into `<Stat value={…} />`.
 */
export function Figure({
  value,
  format = "money",
  className,
  animate = true,
  dimCents = false,
  title,
  intro = false,
}: {
  value: number | null | undefined;
  /** a named format, or any function that turns the number into text. Default "money". */
  format?: FigureFormat | ((n: number) => string);
  className?: string;
  /** false prints plain text that never moves (dense lists, many figures at once). Default true. */
  animate?: boolean;
  /** with format "money": the cents are set smaller and in ink-3. */
  dimCents?: boolean;
  /** native tooltip. A "compact" figure shows the full amount by default. */
  title?: string;
  /** also roll the digits once, the first time the figure scrolls into view. For the one focal figure of a page. */
  intro?: boolean;
}) {
  const missing = value === null || value === undefined || !Number.isFinite(value);
  const text = missing ? "—" : typeof format === "function" ? format(value) : FORMATTERS[format](value);
  const rolling = useMemo(() => (missing || !animate ? null : toRolling(text)), [missing, animate, text]);

  if (missing) {
    return (
      <span title={title} className={cn(BASE, className)}>
        <span aria-hidden="true" className="text-ink-4">
          —
        </span>
        <span className="sr-only">No value</span>
      </span>
    );
  }

  const tip = title ?? (format === "compact" ? money(value) : undefined);
  const dim = dimCents && format === "money";

  if (rolling) {
    return (
      <span role="img" aria-label={text} title={tip} className={cn(BASE, className)}>
        <Counter
          value={rolling.value}
          format={rolling.grouping ? GROUPED : UNGROUPED}
          decimals={rolling.decimals}
          minDigits={rolling.minDigits}
          prefix={rolling.prefix || undefined}
          suffix={rolling.suffix || undefined}
          duration={0.55}
          bounce={0}
          stagger={0.03}
          motionBlur={false}
          fade={0.14}
          intro={intro}
          className={dim ? ROLLING_CENTS : undefined}
        />
      </span>
    );
  }

  const cut = dim && text.charAt(text.length - 3) === "." ? text.length - 3 : -1;
  return (
    <span role="img" aria-label={text} title={tip} className={cn(BASE, className)}>
      {cut > 0 ? (
        <>
          {text.slice(0, cut)}
          <span className="text-[0.56em] text-ink-3">{text.slice(cut)}</span>
        </>
      ) : (
        text
      )}
    </span>
  );
}
