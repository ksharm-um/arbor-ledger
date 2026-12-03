/** Formatting helpers shared by both portals. */
import { botMentions } from "./bots";
import clsx, { type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge taught this project's theme tokens, so a token utility lands in the right group
 * (`shadow-card` is a shadow, not a shadow colour; `rounded-ctl` a radius; `animate-rise` an animation).
 * Colour, text-size and spacing tokens need nothing extra: any non-size word after `text-` / `bg-` is a colour.
 */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ["card", "pop", "float", "glow"],
      radius: ["card", "ctl"],
      animate: ["fade-in", "slide-in-right", "slide-up", "rise", "pulse-dot", "ping-slow", "scan", "caret", "sheen", "march"],
    },
  },
});

/**
 * Joins class names; when two Tailwind utilities set the same property the later one wins, so a `className`
 * passed to a kit component always overrides the component's own utility for that property.
 */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}

/** "$12,345.67" · negatives as "-$1,234.56" · null/undefined as "—" */
export function money(n: number | null | undefined, opts: { cents?: boolean } = {}): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const cents = opts.cents ?? true;
  const abs = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  return n < 0 ? `-$${abs}` : `$${abs}`;
}

/** "2.0" -> "2", "2.5" -> "2.5": a compact figure never ends in a zero decimal. */
function trimZero(fixed: string): string {
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

/**
 * "$84.2k", "$2.2k", "$7k", "$1.3M", "$640" - for KPI tiles. One decimal at most for every k and M value (so figures
 * in one strip share a precision), trailing zeros dropped, and a value that rounds up to the next unit moves to it.
 */
export function moneyCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  let body: string;
  if (abs < 999.5) body = String(Math.round(abs));
  else if (abs / 1_000 < 999.95) body = `${trimZero((abs / 1_000).toFixed(1))}k`;
  else body = `${trimZero((abs / 1_000_000).toFixed(abs >= 9_950_000 ? 0 : 1))}M`;
  const sign = n < 0 && body !== "0" ? "-" : "";
  return `${sign}$${body}`;
}

/** 0.573 -> "57.3%" */
export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

/** Relative change between two numbers as a signed percent string, e.g. "+12.4%". */
export function changePct(current: number, prior: number | null | undefined): string | null {
  if (prior === null || prior === undefined || prior === 0) return null;
  const change = (current - prior) / Math.abs(prior);
  return `${change >= 0 ? "+" : ""}${(change * 100).toFixed(1)}%`;
}

// ───────────────────────────── the demo clock ─────────────────────────────
/** meta.demo_today as a local calendar day, or null for the real clock. */
let demoDay: { year: number; month: number; day: number } | null = null;

/**
 * Pins "now" to the demo date (meta.demo_today, "2026-11-30"). The portal provider calls it whenever it reads the
 * firm's meta; null, an empty or an invalid value goes back to the real clock.
 */
export function setDemoToday(iso: string | null | undefined): void {
  const parts = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  demoDay = parts ? { year: Number(parts[1]), month: Number(parts[2]), day: Number(parts[3]) } : null;
}

/**
 * The interface's "now": the demo date with the browser's real time of day, so the demo always takes place on its
 * pinned day while "just now" and "4m ago" still move. The real clock when no demo date is set. Every relative time
 * ("2m ago", "Today", "Yesterday", how long a bot has been working) measures from this.
 */
export function demoNow(): Date {
  const real = new Date();
  if (!demoDay) return real;
  return new Date(
    demoDay.year,
    demoDay.month - 1,
    demoDay.day,
    real.getHours(),
    real.getMinutes(),
    real.getSeconds(),
    real.getMilliseconds(),
  );
}

/** Parses "2026-11-30" as a LOCAL date (not UTC) and full ISO timestamps normally. */
export function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Nov 30" */
export function dateShort(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
}

/** "Nov 30, 2026" */
export function dateLong(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
}

/** "Mon, Nov 30, 2026" */
export function dateFull(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d
    ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    : "—";
}

/**
 * The one absolute date of the interface: "Nov 30" in the current year, "Nov 30, 2025" in any other.
 * `dateTime` and `timeAgo` both build on it, so a timestamp reads the same on every page.
 */
export function dateAbsolute(iso: string | null | undefined): string {
  const d = toDate(iso);
  if (!d) return "—";
  const thisYear = d.getFullYear() === demoNow().getFullYear();
  return d.toLocaleDateString(
    "en-US",
    thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" },
  );
}

/** "Nov 30, 7:42 PM" in the current year, "Nov 30, 2025, 7:42 PM" in any other */
export function dateTime(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${dateAbsolute(iso)}, ${timeOnly(iso)}` : "—";
}

/** "7:42 PM" */
export function timeOnly(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—";
}

/**
 * "just now", "3m ago", "2h ago", "4d ago", then the absolute date ("Nov 17", or "Nov 17, 2025" in another year).
 * Measured from the demo clock (`demoNow`).
 */
export function timeAgo(iso: string | null | undefined): string {
  const d = toDate(iso);
  if (!d) return "—";
  const seconds = Math.round((demoNow().getTime() - d.getTime()) / 1000);
  if (seconds < 0) return dateTime(iso);
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`;
  if (seconds < 86_400 * 14) return `${Math.round(seconds / 86_400)}d ago`;
  return dateAbsolute(iso);
}

/** "2026-11" -> "November 2026" */
export function periodLabel(period: string | null | undefined): string {
  if (!period) return "—";
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** Last day of a "YYYY-MM" period as "YYYY-MM-DD". */
export function periodEnd(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${period}-${String(last).padStart(2, "0")}`;
}

/** "awaiting_client" -> "Awaiting client" */
export function titleCase(value: string | null | undefined): string {
  if (!value) return "";
  const spaced = value.replace(/[_-]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.replace(/^Dr\.?\s+/i, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase() || "?";
}

export function fileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Triggers a client-side CSV download. */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]): void {
  const escape = (cell: string | number | null | undefined) => {
    const text = cell === null || cell === undefined ? "" : String(cell);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ───────────────────────────── API text with readable dates ─────────────────────────────
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * "2026-11-24" -> "Nov 24" ("Nov 24, 2025" in another year): the interface's one date format. Anything that is not a
 * real calendar date is returned unchanged.
 */
export function readableDate(iso: string): string {
  const parts = ISO_DATE_ONLY.exec(iso);
  const date = parts ? toDate(iso) : null;
  if (!parts || !date || date.getMonth() !== Number(parts[2]) - 1 || date.getDate() !== Number(parts[3])) return iso;
  return dateAbsolute(iso);
}

/** An ISO date standing on its own in a sentence: not inside a file name, a reference or a timestamp. */
export const ISO_DATE_IN_TEXT = /(?<![\w.-])\d{4}-\d{2}-\d{2}(?![\w-]|\.\w)/g;

/**
 * Text written by the API (titles, summaries, event details) with its ISO dates made readable:
 * "Receipt needed: $148.00 on 2026-11-24" -> "Receipt needed: $148.00 on Nov 24". Use it wherever API prose is shown.
 */
export function readableText(text: string | null | undefined): string {
  if (!text) return "";
  return botMentions(text).replace(ISO_DATE_IN_TEXT, (match) => readableDate(match));
}
