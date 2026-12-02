"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, FlaskConical, X } from "lucide-react";
import { cn, money, readableText, timeAgo, dateTime } from "@/lib/format";
import type { Rule, RuleAction, RuleCondition, TestCase, TestRun } from "@/lib/types";
import { GuardrailBadge } from "./chips";

// ───────────────────────────── RuleSummary ─────────────────────────────
const TREATMENT: Record<RuleAction["treatment"], string | null> = {
  expense: "expense",
  capitalize: "capitalize",
  cogs: "cost of goods sold",
  revenue: "revenue",
  other: null,
};

/** Amounts in a rule read the way the rule's title, its amount range and every other amount do: "$2,500.00". */
function ruleMoney(n: number): string {
  return money(n);
}

/** One piece of the rule sentence. `vary` marks what this rule sets (vendor, threshold, account); `code` is an account code. */
interface Piece {
  text: string;
  vary?: boolean;
  code?: boolean;
}

function amountPieces(c: RuleCondition): Piece[] | null {
  const hasMin = c.min_amount !== null && c.min_amount !== undefined;
  const hasMax = c.max_amount !== null && c.max_amount !== undefined;
  if (hasMin && hasMax) {
    return [
      { text: "is between " },
      { text: ruleMoney(c.min_amount as number), vary: true },
      { text: " and " },
      { text: ruleMoney(c.max_amount as number), vary: true },
    ];
  }
  if (hasMin) return [{ text: "is " }, { text: `${ruleMoney(c.min_amount as number)} or more`, vary: true }];
  if (hasMax) return [{ text: "is " }, { text: `${ruleMoney(c.max_amount as number)} or less`, vary: true }];
  return null;
}

/** The sentence as pieces, so the plain string and the rendered sentence can never drift apart. */
function rulePieces(rule: Rule): { when: Piece[]; then: Piece[] } {
  const c = rule.condition;
  const a = rule.action;
  const when: Piece[] = [{ text: `When ${c.source === "bank_txn" ? "a bank transaction" : "a bill"}` }];
  if (c.vendor_name) when.push({ text: " from " }, { text: c.vendor_name, vary: true });
  if (c.description_contains) when.push({ text: " containing " }, { text: `"${c.description_contains}"`, vary: true });
  const amount = amountPieces(c);
  if (amount) when.push({ text: " " }, ...amount);
  else if (!c.vendor_name && !c.description_contains) when.push({ text: " arrives" });
  else when.push({ text: c.source === "bank_txn" ? " appears" : " arrives" });

  const treatment = TREATMENT[a.treatment];
  const then: Piece[] = [{ text: "book it to " }, { text: a.account_code, vary: true, code: true }, { text: ` ${a.account_name}`, vary: true }];
  if (treatment) then.push({ text: ` (${treatment})` });
  return { when, then };
}

const join = (pieces: Piece[]) => pieces.map((p) => p.text).join("");

/** The pieces of the rule sentence (exported so lists and exports can reuse the exact wording). */
export function ruleParts(rule: Rule): { when: string; then: string; scope: string; version: string } {
  const pieces = rulePieces(rule);
  const scope = rule.scope === "firm" ? "Applies to all clients (firm-wide)." : `Applies to ${rule.client_name ?? "this client"} only.`;
  return { when: join(pieces.when), then: join(pieces.then), scope, version: `v${rule.version}` };
}

/** One plain sentence. Example: When a bill from X is $2,500.00 or more, book it to 1500 Equipment (capitalize). Applies to Y only. v1. */
export function ruleSentence(rule: Rule): string {
  const p = ruleParts(rule);
  return `${p.when}, ${p.then}. ${p.scope} ${p.version}.`;
}

function Pieces({ pieces }: { pieces: Piece[] }) {
  return (
    <>
      {pieces.map((piece, i) =>
        piece.vary ? (
          <span key={i} className={cn("font-medium text-ink", piece.code && "font-mono text-[0.8125rem] tabular-nums tracking-[-0.01em]")}>
            {piece.text}
          </span>
        ) : (
          <span key={i}>{piece.text}</span>
        ),
      )}
    </>
  );
}

/*
 * Meta items separated by a middle dot that never dangles: the dot sits in each item's left padding and the row is
 * pulled left by the same amount inside an overflow-hidden wrapper, so a dot that lands at the start of a line is clipped.
 */
const dotRow = "-ml-3.5 flex flex-wrap items-center gap-y-1";
const dotItem =
  "relative inline-flex min-w-0 items-center pl-3.5 before:absolute before:left-0 before:top-1/2 before:w-3.5 before:-translate-y-1/2 before:text-center before:font-sans before:font-normal before:leading-none before:tracking-normal before:text-ink-4 before:content-['·']";

/** A rule as a sentence: what this rule sets is in ink, the rest reads around it. Scope, class and usage follow as meta. */
export function RuleSummary({
  rule,
  showMeta = true,
  className,
}: {
  rule: Rule;
  /** optional: hide the meta line (scope, class, usage, version) and keep the sentence, which then names the scope itself */
  showMeta?: boolean;
  className?: string;
}) {
  const pieces = rulePieces(rule);
  const p = ruleParts(rule);
  const applied = rule.times_applied ?? 0;
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-sm leading-6 text-ink-2">
        <Pieces pieces={pieces.when} />
        <span>, </span>
        <Pieces pieces={pieces.then} />
        <span>.</span>
        {showMeta ? null : (
          <span className="text-ink-3">
            {" "}
            {p.scope} <span className="tabular-nums">{p.version}.</span>
          </span>
        )}
      </p>
      {showMeta ? (
        <div className="mt-1.5 overflow-hidden text-xs leading-4 text-ink-3">
          <div className={dotRow}>
            <span className={dotItem}>{p.scope.replace(/\.$/, "")}</span>
            <span
              className={cn(dotItem, "inline-flex")}
              title={
                rule.action.auto_validate
                  ? "Bots may apply this without employee review"
                  : "Matches still go to an employee for review"
              }
            >
              <GuardrailBadge klass={rule.action.auto_validate ? "A" : "B"} />
            </span>
            <span className={cn(dotItem, "tabular-nums")}>
              {applied === 0 ? "Not applied yet" : `Applied ${applied.toLocaleString("en-US")} time${applied === 1 ? "" : "s"}`}
            </span>
            <span className={cn(dotItem, "font-mono tabular-nums")}>{p.version}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ───────────────────────────── TestResults ─────────────────────────────
const KIND_LABEL: Record<string, string> = {
  regression: "Regression",
  held_out: "Held-out",
};

const edge = "px-3 first:pl-0 last:pr-0";
const headCell = cn(edge, "whitespace-nowrap border-b border-line py-2 text-left text-xs font-medium leading-4 text-ink-3");
const bodyCell = cn(edge, "border-b border-line py-2 align-top");

/**
 * One small cell per case. Passing is nobody's move, so a passed case is neutral (as in the Rules table); only a
 * failed case takes the danger colour, and failures are also listed in words.
 */
function CaseCells({ cells, label }: { cells: { key: string; passed: boolean; title?: string }[]; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex min-w-0 flex-wrap items-center gap-[3px]">
      {cells.map((cell) => (
        <span key={cell.key} title={cell.title} className={cn("h-3.5 w-1.5 shrink-0 rounded-[1.5px]", cell.passed ? "bg-ink-4" : "bg-danger")} />
      ))}
    </span>
  );
}

function FailedCase({ c }: { c: TestCase }) {
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <X className="mt-0.5 h-4 w-4 shrink-0 text-danger-fg" strokeWidth={2} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.8125rem] leading-5 text-ink">
          <span className="sr-only">Failed: </span>
          {readableText(c.description)}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs leading-4 text-ink-3">
          <span>
            Expected <span className="font-mono text-ink-2">{c.expected}</span>
          </span>
          <span>
            Got <span className="font-mono font-medium text-danger-fg">{c.actual}</span>
          </span>
          <span>{KIND_LABEL[c.kind] ?? c.kind}</span>
        </p>
      </div>
    </li>
  );
}

/** Evaluation run for a rule: one cell per case, the count, the failing cases, and every case on request. null = "Not tested yet". */
export function TestResults({
  run,
  defaultOpen = false,
  className,
}: {
  run: TestRun | null;
  /** optional: start with the full list of cases open (failing cases are always listed) */
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  if (!run) {
    return (
      <p className={cn("flex items-center gap-2 text-[0.8125rem] leading-5 text-ink-3", className)}>
        <FlaskConical className="h-4 w-4 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
        Not tested yet
      </p>
    );
  }
  const cases = run.cases ?? [];
  const total = run.total || cases.length;
  const failing = cases.filter((c) => !c.passed);
  // a run that kept only its totals still gets its row of cells
  const cells =
    cases.length > 0
      ? cases.map((c) => ({ key: c.id, passed: c.passed, title: `${c.passed ? "Passed" : "Failed"}: ${readableText(c.description)}` }))
      : Array.from({ length: Math.min(total, 80) }, (_, i) => ({ key: String(i), passed: i < run.passed }));
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <CaseCells cells={cells} label={`${run.passed} of ${total} test case${total === 1 ? "" : "s"} passed`} />
        <p className="text-[0.8125rem] leading-5 text-ink-2">
          <span className="font-mono font-medium tabular-nums tracking-[-0.02em] text-ink">
            {run.passed} of {total}
          </span>{" "}
          passed
          {run.failed > 0 ? (
            <span className="font-medium text-danger-fg">
              {" "}
              · <span className="font-mono tabular-nums tracking-[-0.02em]">{run.failed}</span> failed
            </span>
          ) : null}
        </p>
        <time className="ml-auto text-xs leading-4 text-ink-3" dateTime={run.ran_at} title={dateTime(run.ran_at)}>
          Ran {timeAgo(run.ran_at)}
        </time>
      </div>

      {cases.length === 0 ? (
        <p className="mt-2 text-[0.8125rem] leading-5 text-ink-3">This run recorded no individual cases.</p>
      ) : (
        <>
          {failing.length > 0 && !open ? (
            <ul className="mt-2.5 divide-y divide-line border-t border-line" aria-label="Failing cases">
              {failing.map((c) => (
                <FailedCase key={c.id} c={c} />
              ))}
            </ul>
          ) : null}

          {/* 28px tall: a comfortable target on a phone */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((prev) => !prev)}
            className="-ml-1.5 mt-1 inline-flex min-h-7 items-center gap-1 rounded-[5px] px-1.5 py-1.5 text-xs font-medium leading-4 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            {open ? "Hide cases" : `Show all ${cases.length} case${cases.length === 1 ? "" : "s"}`}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-150", open && "rotate-180")} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {open ? (
            <div id={panelId} className="ui-table-wrap relative mt-1">
              <table className="w-full border-separate border-spacing-0 text-left text-[0.8125rem] leading-5 text-ink-2">
                <thead>
                  <tr>
                    <th scope="col" className={cn(headCell, "w-6")}>
                      <span className="sr-only">Result</span>
                    </th>
                    <th scope="col" className={headCell}>
                      Kind
                    </th>
                    <th scope="col" className={headCell}>
                      Case
                    </th>
                    <th scope="col" className={headCell}>
                      Expected
                    </th>
                    <th scope="col" className={headCell}>
                      Actual
                    </th>
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>td]:border-b-0">
                  {cases.map((c) => (
                    <tr key={c.id}>
                      <td className={cn(bodyCell, "pr-0")}>
                        {c.passed ? (
                          <Check className="mt-0.5 h-4 w-4 text-ink-3" strokeWidth={2} aria-label="Passed" />
                        ) : (
                          <X className="mt-0.5 h-4 w-4 text-danger-fg" strokeWidth={2} aria-label="Failed" />
                        )}
                      </td>
                      <td className={cn(bodyCell, "whitespace-nowrap text-xs text-ink-3")}>{KIND_LABEL[c.kind] ?? c.kind}</td>
                      <td className={cn(bodyCell, "min-w-[12rem]", c.passed ? "text-ink-2" : "font-medium text-ink")}>{readableText(c.description)}</td>
                      {/* an account ("6300 Software & Subscriptions") may wrap at its spaces, so in a drawer or a narrow
                          column the Actual column stays in view instead of being pushed past the edge */}
                      <td className={cn(bodyCell, "min-w-[7rem] font-mono text-xs text-ink-2")}>{c.expected}</td>
                      <td className={cn(bodyCell, "min-w-[7rem] font-mono text-xs", c.passed ? "text-ink-2" : "font-medium text-danger-fg")}>{c.actual}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
