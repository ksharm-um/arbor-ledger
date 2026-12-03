"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { StatusMark, type StatusMarkStatus } from "@/components/vendor/reactbits/StatusMark";
import { GUARDRAILS } from "@/lib/bots";
import { changePct, cn, money, readableText } from "@/lib/format";
import type { CloseCheck, CloseException, CloseStatus, GuardrailClass, Reconciliation, VarianceRow } from "@/lib/types";
import { GuardrailBadge, StatusChip } from "./chips";
import { isZero, signedMoney } from "./shared";

const edge = "px-3 first:pl-5 last:pr-5";
const headCell = cn(edge, "whitespace-nowrap border-b border-line py-2 text-left text-xs font-medium leading-4 text-ink-3");
const bodyCell = cn(edge, "border-b border-line py-2.5 align-top");
const empty = "py-3 text-[0.8125rem] leading-5 text-ink-3";
/*
 * Meta items separated by a middle dot that never dangles: the dot sits in each item's left padding and the row is
 * pulled left by the same amount inside an overflow-hidden wrapper, so a dot that lands at the start of a line is clipped.
 */
const dotRow = "-ml-3.5 flex flex-wrap items-center gap-y-1";
const dotItem =
  "relative inline-flex min-w-0 items-center pl-3.5 before:absolute before:left-0 before:top-1/2 before:w-3.5 before:-translate-y-1/2 before:text-center before:font-sans before:font-normal before:leading-none before:tracking-normal before:text-ink-4 before:content-['·']";

// ───────────────────────────── CloseChecklist ─────────────────────────────
const CHECK: Record<CloseCheck["status"], { mark: StatusMarkStatus; label: string; text: string; ink: string }> = {
  pass: { mark: "done", label: "Pass", text: "text-ink-3", ink: "text-ink" },
  warn: { mark: "waiting-employee", label: "Warning", text: "text-warn-fg", ink: "text-ink" },
  fail: { mark: "failed", label: "Fail", text: "text-danger-fg", ink: "text-ink" },
  pending: { mark: "pending", label: "Pending", text: "text-ink-3", ink: "text-ink-2" },
};

export function CloseChecklist({ checks, className }: { checks: CloseCheck[]; className?: string }) {
  const rows = checks ?? [];
  if (rows.length === 0) {
    return <p className={cn(empty, className)}>Close checks have not run yet.</p>;
  }
  const passed = rows.filter((c) => c.status === "pass").length;
  const failing = rows.filter((c) => c.status === "fail").length;
  const warnings = rows.filter((c) => c.status === "warn").length;
  return (
    <div className={className}>
      <p className="pb-1.5 text-xs leading-4 text-ink-3">
        <span className="font-medium tabular-nums text-ink">
          {passed} of {rows.length}
        </span>{" "}
        checks passed
        {failing > 0 ? <span className="font-medium text-danger-fg"> · {failing} failing</span> : null}
        {warnings > 0 ? <span className="font-medium text-warn-fg"> · {warnings} warning{warnings === 1 ? "" : "s"}</span> : null}
      </p>
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((check) => {
          const def = CHECK[check.status] ?? CHECK.pending;
          const quiet = check.status === "pass";
          return (
            <li key={check.key} className="flex items-start gap-3 py-2.5">
              {/* the glyph morphs when a check changes state; the status word below carries it for screen readers */}
              <span aria-hidden="true" className={cn("mt-0.5 flex shrink-0", check.status === "pending" && "text-ink-4")}>
                <StatusMark status={def.mark} size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-[0.84375rem] font-medium leading-5", def.ink)}>{readableText(check.label)}</p>
                {check.detail ? <p className="text-[0.8125rem] leading-5 text-ink-3">{readableText(check.detail)}</p> : null}
              </div>
              <span className={cn(quiet ? "sr-only" : "shrink-0 text-xs font-medium leading-5", def.text)}>{def.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ───────────────────────────── VarianceTable ─────────────────────────────
/** 4xxx is income, so more is good news; every account from 5xxx up is a cost, so more is bad news. */
function goodNews(code: string, change: number): boolean | null {
  const first = (code ?? "").trim().charAt(0);
  if (first === "4") return change > 0;
  if (first >= "5" && first <= "9") return change < 0;
  return null;
}

/** The change against the prior month as a signed percent, "new" when there was nothing the month before. */
function relativeChange(row: VarianceRow): string {
  if (row.change_pct !== null && row.change_pct !== undefined) return `${row.change_pct > 0 ? "+" : ""}${(row.change_pct * 100).toFixed(1)}%`;
  return changePct(row.current, row.prior) ?? "new";
}

/** The accountant's move on this row: a warn marker and the word. */
function FlaggedMark() {
  return (
    <span className="inline-flex items-center gap-1.5 self-center text-xs font-medium leading-4 text-warn-fg">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-[2px] bg-warn" />
      Flagged
    </span>
  );
}

/**
 * Month-over-month movement per P&L account. Flagged rows are marked and carry the controller's comment. Changes are
 * in ink with a sign; whether a change is favourable is read out to screen readers, not drawn in green or red.
 *
 * The five columns need about 38rem. The component is its own size container: from 42rem of its own width it is the
 * table; narrower (a phone, a column beside the Ask Grok panel) each account is a two-line row instead, the account
 * and this month's amount on top, prior, change and percent under them, then the controller's comment. The form not
 * in use is display:none, so only one copy is focusable or announced.
 */
export function VarianceTable({ rows, className }: { rows: VarianceRow[]; className?: string }) {
  const list = rows ?? [];
  if (list.length === 0) {
    return <p className={cn(empty, className)}>No variances to review for this period.</p>;
  }
  const view = list.map((row) => {
    const flat = isZero(row.change);
    return { row, flat, relative: flat ? "—" : relativeChange(row), good: flat ? null : goodNews(row.code, row.change) };
  });
  return (
    <div className={cn("@container", className)}>
      <div className="ui-table-wrap relative hidden @2xl:block">
        <table className="w-full min-w-[30rem] border-separate border-spacing-0 text-left text-[0.84375rem] leading-5 text-ink-2">
          <thead>
            <tr>
              <th scope="col" className={headCell}>
                Account
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Current
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Prior
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Change
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                %
              </th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>td]:border-b-0">
            {view.map(({ row, flat, relative, good }) => (
              <tr key={row.code} className={row.flagged ? "bg-warn-soft/60" : undefined}>
                <td className={cn(bodyCell, row.flagged && "shadow-[inset_2px_0_0_var(--warn)]")}>
                  <div className="flex min-w-[11rem] flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-xs tabular-nums text-ink-3">{row.code}</span>
                    <span className={cn("text-ink", row.flagged && "font-medium")}>{row.name}</span>
                    {row.flagged ? <FlaggedMark /> : null}
                  </div>
                  {row.comment ? (
                    <p className={cn("mt-1 max-w-prose text-[0.8125rem] leading-5", row.flagged ? "text-ink-2" : "text-ink-3")}>{readableText(row.comment)}</p>
                  ) : null}
                </td>
                <td className={cn(bodyCell, "ui-num text-ink")}>{money(row.current)}</td>
                <td className={cn(bodyCell, "ui-num text-ink-3")}>{money(row.prior)}</td>
                {/* in ink with its sign: the only colour on this table is the Flagged marker, the accountant's move */}
                <td className={cn(bodyCell, "ui-num", flat ? "text-ink-3" : row.flagged ? "font-medium text-ink" : "text-ink-2")}>
                  {flat ? "—" : signedMoney(row.change)}
                  {good !== null ? <span className="sr-only">{good ? ", favourable" : ", unfavourable"}</span> : null}
                </td>
                <td className={cn(bodyCell, "ui-num", flat ? "text-ink-3" : row.flagged ? "font-medium text-ink" : "text-ink-3")}>{relative}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="text-[0.84375rem] leading-5 text-ink-2 @2xl:hidden">
        {view.map(({ row, flat, relative, good }) => (
          <li
            key={row.code}
            className={cn("border-b border-line px-5 py-2.5 last:border-b-0", row.flagged && "bg-warn-soft/60 shadow-[inset_2px_0_0_var(--warn)]")}
          >
            <div className="flex items-start justify-between gap-4">
              <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="font-mono text-xs tabular-nums text-ink-3">{row.code}</span>
                <span className={cn("text-ink", row.flagged && "font-medium")}>{row.name}</span>
                {row.flagged ? <FlaggedMark /> : null}
              </p>
              <p className="ui-num shrink-0 leading-5 text-ink">
                <span className="sr-only">Current </span>
                {money(row.current)}
              </p>
            </div>
            <div className="mt-0.5 overflow-hidden text-xs leading-5 text-ink-3">
              <p className={dotRow}>
                <span className={dotItem}>
                  {/* the space is for screen readers ("Prior $30,800.00"); a flex item drops it, so ml-1 draws the gap */}
                  Prior{" "}
                  <span className="ml-1 font-mono tabular-nums tracking-[-0.02em]">{money(row.prior)}</span>
                </span>
                {flat ? (
                  <span className={dotItem}>No change</span>
                ) : (
                  <>
                    <span className={dotItem}>
                      Change{" "}
                      <span className={cn("ml-1 font-mono tabular-nums tracking-[-0.02em]", row.flagged ? "font-medium text-ink" : "text-ink-2")}>
                        {signedMoney(row.change)}
                      </span>
                      {good !== null ? <span className="sr-only">{good ? ", favourable" : ", unfavourable"}</span> : null}
                    </span>
                    <span className={cn(dotItem, "font-mono tabular-nums tracking-[-0.02em]", row.flagged && "font-medium text-ink")}>{relative}</span>
                  </>
                )}
              </p>
            </div>
            {row.comment ? (
              <p className={cn("mt-1 text-[0.8125rem] leading-5", row.flagged ? "text-ink-2" : "text-ink-3")}>{readableText(row.comment)}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────────────────────────── ExceptionsList ─────────────────────────────
/**
 * What the exception is, and whose move it is: B the firm reviews it, C the client explains it. A possible duplicate
 * charge is a warning the controller reviews and can sign past (the close checks rate it "Warning"), so it is B too.
 */
const EXCEPTION_KIND: Record<CloseException["kind"], { label: string; klass: GuardrailClass }> = {
  unmatched_txn: { label: "Unmatched transaction", klass: "B" },
  duplicate: { label: "Possible duplicate", klass: "B" },
  variance: { label: "Variance", klass: "B" },
  missing_doc: { label: "Missing document", klass: "C" },
  explanation: { label: "Client explanation", klass: "C" },
};

export function ExceptionsList({ exceptions, className }: { exceptions: CloseException[]; className?: string }) {
  const rows = exceptions ?? [];
  if (rows.length === 0) {
    return (
      <p className={cn("flex items-start gap-2 py-1 text-[0.8125rem] leading-5 text-ink-2", className)}>
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok-fg" strokeWidth={2} aria-hidden="true" />
        No exceptions. Everything in this period is matched and explained.
      </p>
    );
  }
  const open = rows.filter((x) => x.status === "open").length;
  // open items first, original order otherwise
  const sorted = [...rows].sort((a, b) => Number(a.status !== "open") - Number(b.status !== "open"));
  return (
    <div className={className}>
      <p className="pb-1.5 text-xs leading-4 text-ink-3">
        <span className={cn("font-medium tabular-nums", open > 0 ? "text-warn-fg" : "text-ink")}>{open} open</span>
        <span> · </span>
        <span className="tabular-nums">{rows.length - open} resolved</span>
      </p>
      <ul className="divide-y divide-line border-t border-line">
        {sorted.map((x) => {
          const kind = EXCEPTION_KIND[x.kind] ?? { label: x.kind, klass: "B" as GuardrailClass };
          const resolved = x.status === "resolved";
          return (
            <li key={x.id} className="flex items-start gap-3 py-3">
              {/* a resolved item's tile is dimmed; its words for screen readers sit outside the dimmed box */}
              <span aria-hidden="true" className={cn("mt-px flex shrink-0", resolved && "opacity-60")}>
                <GuardrailBadge klass={kind.klass} compact />
              </span>
              <span className="sr-only">
                Class {kind.klass} · {GUARDRAILS[kind.klass]?.label ?? kind.label}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p className={cn("min-w-0 flex-1 text-[0.84375rem] font-medium leading-5", resolved ? "text-ink-2" : "text-ink")}>{readableText(x.title)}</p>
                  {x.amount !== null && x.amount !== undefined ? (
                    <span className={cn("ui-num shrink-0 font-medium leading-5", resolved ? "text-ink-2" : "text-ink")}>{money(x.amount)}</span>
                  ) : null}
                </div>
                {x.detail ? <p className="text-[0.8125rem] leading-5 text-ink-3">{readableText(x.detail)}</p> : null}
                <div className="mt-1.5 overflow-hidden text-xs leading-4 text-ink-3">
                  <div className={dotRow}>
                    <span className={dotItem}>
                      <StatusChip kind="exception" status={x.status} />
                    </span>
                    <span className={dotItem}>{kind.label}</span>
                    {x.ref_id ? <span className={cn(dotItem, "font-mono tabular-nums")}>{x.ref_id}</span> : null}
                  </div>
                </div>
                {x.resolution ? (
                  <p className="mt-1.5 text-[0.8125rem] leading-5 text-ink-2">
                    <span className="font-medium text-ink">Resolution:</span> {readableText(x.resolution)}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ───────────────────────────── ReconciliationCard ─────────────────────────────
function Balance({ label, hint, tone, children }: { label: string; hint: ReactNode; tone?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 py-3 first:pt-0 last:pb-0 @md:px-5 @md:py-0 @md:first:pl-0 @md:last:pr-0">
      <p className="ui-label">{label}</p>
      <p className={cn("mt-1.5 truncate font-mono text-xl font-medium leading-7 tabular-nums tracking-[-0.03em]", tone ?? "text-ink")}>{children}</p>
      <p className="mt-0.5 text-xs leading-4 text-ink-3">{hint}</p>
    </div>
  );
}

function Count({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={cn("font-mono text-[0.8125rem] font-medium tabular-nums tracking-[-0.02em]", tone ?? "text-ink")}>{(value ?? 0).toLocaleString("en-US")}</span>
      <span>{label}</span>
    </span>
  );
}

/** Before the reconciliation exists: what happens next, in the words of where the close is. */
function notReconciledText(status: CloseStatus | undefined): string {
  if (status === "in_progress") return "The Accounting bot is matching the bank feed to the ledger now.";
  if (status === "open") return "Not reconciled yet. The Accounting bot matches the bank feed to the ledger when the close starts.";
  return "Not reconciled yet. The Accounting bot matches the bank feed to the ledger early in the close.";
}

/** Bank feed versus ledger for the period: the two balances, the difference between them, and how the transactions were handled. */
export function ReconciliationCard({
  rec,
  status,
  bare = false,
  className,
}: {
  rec: Reconciliation | null;
  /**
   * optional: the close period's status (`close.status`). Before anything is reconciled the card then says what is
   * happening: "matching ... now" while the close is in progress, "when the close starts" before it has.
   */
  status?: CloseStatus;
  /** optional: drop the card border / background when nesting inside another Card */
  bare?: boolean;
  className?: string;
}) {
  const shell = bare ? "" : "ui-card ui-card-pad";
  if (!rec) {
    return <div className={cn(shell, "text-[0.8125rem] leading-5 text-ink-3", className)}>{notReconciledText(status)}</div>;
  }
  const reconciled = isZero(rec.difference);
  const unmatched = rec.unmatched ?? 0;
  return (
    <div className={cn(shell, "@container", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold leading-5 tracking-tight text-ink">Bank reconciliation</p>
        <p className={cn("inline-flex items-center gap-1.5 text-xs font-medium leading-4", reconciled ? "text-ink-2" : "text-warn-fg")}>
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-[2px]", reconciled ? "bg-ok" : "bg-warn")} />
          {reconciled ? "Reconciled" : "Unreconciled difference"}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 divide-y divide-line @md:grid-cols-3 @md:divide-x @md:divide-y-0">
        <Balance label="Bank balance" hint="Per bank feed">
          {money(rec.bank_balance)}
        </Balance>
        <Balance
          label="Difference"
          tone={reconciled ? "text-ok-fg" : "text-warn-fg"}
          hint={
            reconciled
              ? "Bank and books agree"
              : unmatched > 0
                ? `${unmatched.toLocaleString("en-US")} unmatched item${unmatched === 1 ? "" : "s"} to match or explain`
                : "To be matched or explained"
          }
        >
          {money(reconciled ? 0 : rec.difference)}
        </Balance>
        <Balance label="Book balance" hint="Per ledger (cash)">
          {money(rec.book_balance)}
        </Balance>
      </div>

      <p className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 border-t border-line pt-3 text-xs leading-4 text-ink-3">
        <Count value={rec.matched} label="matched" />
        <Count value={rec.unmatched} label="unmatched" tone={unmatched > 0 ? "text-warn-fg" : undefined} />
        <Count value={rec.auto_categorized} label="auto-categorized by rules" />
      </p>
    </div>
  );
}
