"use client";

import type { ReactNode } from "react";
import { SplitBar, type MeterTone } from "@/components/fx";
import type { StatDelta } from "@/components/ui";
import { changePct, money, moneyCompact, pct } from "@/lib/format";
import type { FinancialOverview } from "@/lib/types";

type Direction = StatDelta["direction"];

export function directionOf(diff: number, epsilon = 0.005): Direction {
  if (Math.abs(diff) < epsilon) return "flat";
  return diff > 0 ? "up" : "down";
}

/** "+$4.2k" / "-$1.10k": a signed compact amount for a delta. */
export function signedCompact(n: number): string {
  return `${n > 0 ? "+" : ""}${moneyCompact(n)}`;
}

/** "+$7,596.13" / "-$1,204.50": a signed exact amount for a delta beside an exact figure. */
export function signedMoney(n: number): string {
  return `${n > 0 ? "+" : ""}${money(n)}`;
}

/** Month-over-month change as a percent; null (no delta at all) when there is no prior month to compare with. */
export function relativeDelta(current: number, prior: number): StatDelta | null {
  const text = changePct(current, prior);
  if (!text) return null;
  return { value: text, direction: directionOf(current - prior) };
}

/** Change between two ratios in points: "+3.1 pts", "-5.0 pts", "0.0 pts" when flat. */
export function pointsDelta(current: number, prior: number): StatDelta {
  const pts = (current - prior) * 100;
  const flat = Math.abs(pts) < 0.05;
  return {
    value: `${pts > 0 && !flat ? "+" : ""}${flat ? "0.0" : pts.toFixed(1)} pts`,
    direction: flat ? "flat" : pts > 0 ? "up" : "down",
  };
}

/** Runway is worth a word only while it is short: more than two years of it says nothing a business owner can act on. */
const RUNWAY_SHOWN_UP_TO = 24;

/** "about 7 months of runway" in whole months, or null when there is no meaningful runway to state. */
export function runwayWords(months: number | null | undefined): string | null {
  if (months === null || months === undefined || !Number.isFinite(months) || months < 0 || months > RUNWAY_SHOWN_UP_TO) return null;
  if (months < 1) return "less than a month of runway";
  const whole = Math.round(months);
  return `about ${whole} ${whole === 1 ? "month" : "months"} of runway`;
}

/** "vs. 30 days ago", plus the runway when it is short enough to matter. */
export function cashNote(o: FinancialOverview): string {
  const runway = runwayWords(o.runway_months);
  return runway ? `vs. 30 days ago · ${runway}` : "vs. 30 days ago";
}

export const revenueNote = (o: FinancialOverview) => `vs. ${money(o.revenue_prior, { cents: false })} last month`;
export const profitNote = (o: FinancialOverview) => `vs. ${money(o.net_income_prior, { cents: false })} last month`;
export const marginNote = (o: FinancialOverview) => `vs. ${pct(o.gross_margin_prior)} last month`;

/** Under "Owed to you": the overdue amount (the client's move: send a reminder), or that nothing is late. */
export function receivablesNote(o: FinancialOverview): ReactNode {
  return o.ar_overdue > 0 ? <span className="font-medium text-info-fg">{money(o.ar_overdue)} overdue</span> : "Nothing overdue";
}

/** Under "Bills to pay": what falls due within a week (balanced, so a narrow cell never strands one word). */
export function payablesNote(o: FinancialOverview): ReactNode {
  return (
    <span className="block text-balance">
      {o.ap_due_7d > 0 ? `${money(o.ap_due_7d)} due in the next 7 days` : "Nothing due in the next 7 days"}
    </span>
  );
}

const RECEIVABLE_TONES: [MeterTone, MeterTone] = ["info", "muted"];
const PAYABLE_TONES: [MeterTone, MeterTone] = ["accent", "muted"];

/** The open receivables split into overdue and not yet due, from the real amounts. */
export function ReceivablesBar({ overview: o }: { overview: FinancialOverview }) {
  const overdue = Math.min(Math.max(0, o.ar_overdue), Math.max(0, o.ar_open));
  return (
    <SplitBar
      legend={false}
      format={money}
      parts={[
        { value: overdue, tone: RECEIVABLE_TONES[0], label: "Overdue" },
        { value: Math.max(0, o.ar_open - overdue), tone: RECEIVABLE_TONES[1], label: "Not yet due" },
      ]}
    />
  );
}

/** The open bills split into due within seven days (queued for payment) and due later, from the real amounts. */
export function PayablesBar({ overview: o }: { overview: FinancialOverview }) {
  const soon = Math.min(Math.max(0, o.ap_due_7d), Math.max(0, o.ap_open));
  return (
    <SplitBar
      legend={false}
      format={money}
      parts={[
        { value: soon, tone: PAYABLE_TONES[0], label: "Due in the next 7 days" },
        { value: Math.max(0, o.ap_open - soon), tone: PAYABLE_TONES[1], label: "Due later" },
      ]}
    />
  );
}
