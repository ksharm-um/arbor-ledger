"use client";

import { cn, dateLong, dateTime, money, readableText, titleCase } from "@/lib/format";
import type { JournalEntry } from "@/lib/types";
import { ActorChip } from "./actors";
import { StatusChip } from "./chips";
import { BalanceMark } from "./reports";
import { isZero } from "./shared";

/** the outer cells line up with the header's px-4; the gaps between columns tighten below 28rem of entry */
const edge = "px-2 first:pl-4 last:pr-4 @md:px-3";
const headCell = cn(edge, "whitespace-nowrap border-b border-line py-2 text-left text-xs font-medium leading-4 text-ink-3");
const lineCell = cn(edge, "py-2 align-top");
const totalCell = cn(edge, "border-t border-line-2 py-2.5 align-middle");
/*
 * Meta items separated by a middle dot that never dangles: the dot sits in each item's left padding and the row is
 * pulled left by the same amount inside an overflow-hidden wrapper, so a dot that lands at the start of a line is clipped.
 */
const dotRow = "-ml-3.5 flex flex-wrap items-center gap-y-1";
const dotItem =
  "relative inline-flex min-w-0 items-center pl-3.5 before:absolute before:left-0 before:top-1/2 before:w-3.5 before:-translate-y-1/2 before:text-center before:font-sans before:font-normal before:leading-none before:tracking-normal before:text-ink-4 before:content-['·']";

/**
 * A journal entry: its header, the debit / credit lines, the totals, and who created and approved it.
 * The entry is its own size container, so it fits whatever box holds it (a phone, a narrow decision panel on a wide
 * screen, an expanded ledger row). The memo gets its own column only when the entry is at least 36rem wide;
 * narrower, each memo sits under its account. From 28rem the account name keeps an 11rem floor beside its code.
 * Below 28rem Debit and Credit must stay in view on a phone, so the name has no floor: it moves under its code when
 * the two do not fit on one line, credits indent less, the column gaps tighten, and a word longer than the column
 * is hyphenated rather than pushing Credit out of the box.
 */
export function JournalEntryTable({
  entry,
  highlightAccount = null,
  className,
}: {
  entry: JournalEntry;
  highlightAccount?: string | null;
  className?: string;
}) {
  const lines = entry.lines ?? [];
  const debit = lines.reduce((sum, l) => sum + (l.debit || 0), 0);
  const credit = lines.reduce((sum, l) => sum + (l.credit || 0), 0);
  const balanced = isZero(debit - credit) && lines.length > 0;
  const hasMemo = lines.some((l) => !!l.memo);

  return (
    <div className={cn("@container min-w-0 overflow-hidden rounded-[var(--r-ctl)] border border-line bg-surface", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="overflow-hidden text-xs leading-4 text-ink-3">
            <div className={dotRow}>
              <span className={cn(dotItem, "font-mono font-medium tabular-nums text-ink")}>{entry.id}</span>
              <span className={cn(dotItem, "font-mono tabular-nums tracking-[-0.01em]")}>{dateLong(entry.date)}</span>
              {entry.source_type ? (
                <span className={dotItem}>
                  {titleCase(entry.source_type)}
                  {entry.source_id ? <span className="ml-1 font-mono tabular-nums">{entry.source_id}</span> : null}
                </span>
              ) : null}
            </div>
          </div>
          {entry.memo ? <p className="mt-1.5 text-sm font-medium leading-5 tracking-tight text-ink">{readableText(entry.memo)}</p> : null}
        </div>
        <StatusChip kind="entry" status={entry.status} />
      </div>

      <div className="ui-table-wrap relative">
        <table className="w-full border-separate border-spacing-0 text-left text-[0.84375rem] leading-5 text-ink-2">
          <thead>
            <tr>
              <th scope="col" className={headCell}>
                Account
              </th>
              {hasMemo ? (
                <th scope="col" className={cn(headCell, "hidden @xl:table-cell")}>
                  Memo
                </th>
              ) : null}
              <th scope="col" className={cn(headCell, "text-right")}>
                Debit
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Credit
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td className={cn(lineCell, "py-4 text-center text-ink-3")} colSpan={hasMemo ? 4 : 3}>
                  This entry has no lines.
                </td>
              </tr>
            ) : null}
            {lines.map((line, i) => {
              const isCredit = !isZero(line.credit) && isZero(line.debit);
              const hot = !!highlightAccount && line.account_code === highlightAccount;
              return (
                <tr key={`${line.account_code}-${i}`} className={hot ? "bg-accent-soft" : undefined}>
                  <td className={cn(lineCell, hot && "shadow-[inset_2px_0_0_var(--accent)]")}>
                    {/* the 11rem floor only where there is room for it (28rem of entry); narrower, see the doc comment */}
                    <div
                      className={cn(
                        "flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 @md:min-w-[11rem] @md:flex-nowrap",
                        isCredit && "pl-3 @md:pl-5",
                      )}
                    >
                      {/* ink-2 on the tinted line under review: ink-3 on the accent tint is below 4.5:1 */}
                      <span className={cn("font-mono text-xs tabular-nums", hot ? "text-ink-2" : "text-ink-3")}>{line.account_code}</span>
                      <span className={cn("text-ink hyphens-auto @md:hyphens-manual", hot && "font-medium")}>{line.account_name}</span>
                    </div>
                    {line.memo ? (
                      <p className={cn("mt-0.5 text-xs leading-4 @xl:hidden", hot ? "text-ink-2" : "text-ink-3", isCredit && "pl-3 @md:pl-5")}>
                        {readableText(line.memo)}
                      </p>
                    ) : null}
                  </td>
                  {hasMemo ? (
                    <td className={cn(lineCell, "hidden text-xs @xl:table-cell", hot ? "text-ink-2" : "text-ink-3")}>{readableText(line.memo)}</td>
                  ) : null}
                  <td className={cn(lineCell, "ui-num text-ink")}>{isZero(line.debit) ? "" : money(line.debit)}</td>
                  <td className={cn(lineCell, "ui-num text-ink")}>{isZero(line.credit) ? "" : money(line.credit)}</td>
                </tr>
              );
            })}
          </tbody>
          {lines.length > 0 ? (
            <tfoot>
              <tr>
                <td className={totalCell}>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium text-ink">Total</span>
                    <BalanceMark balanced={balanced} difference={debit - credit} />
                  </span>
                </td>
                {hasMemo ? <td className={cn(totalCell, "hidden @xl:table-cell")} /> : null}
                <td className={cn(totalCell, "ui-num font-medium text-ink")}>{money(debit)}</td>
                <td className={cn(totalCell, "ui-num font-medium text-ink")}>{money(credit)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 text-xs leading-4 text-ink-3">
        <span className="inline-flex items-center gap-1.5">
          Created by <ActorChip actor={entry.created_by} />
        </span>
        {entry.approved_by ? (
          <span className="inline-flex items-center gap-1.5">
            Approved by <ActorChip actor={entry.approved_by} actorType="employee" />
          </span>
        ) : entry.status === "proposed" ? (
          <span className="inline-flex items-center gap-1.5 text-warn-fg">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-[2px] bg-warn" />
            Not yet approved
          </span>
        ) : null}
        {entry.rule_id ? (
          <span>
            Rule <span className="font-mono tabular-nums text-ink-2">{entry.rule_id}</span>
          </span>
        ) : null}
        {entry.policy_version ? (
          <span>
            Policy <span className="font-mono tabular-nums text-ink-2">{entry.policy_version}</span>
          </span>
        ) : null}
        {entry.posted_at ? (
          <span>
            Posted <span className="font-mono tabular-nums tracking-[-0.01em]">{dateTime(entry.posted_at)}</span>
          </span>
        ) : entry.created_at ? (
          <span>
            Created <span className="font-mono tabular-nums tracking-[-0.01em]">{dateTime(entry.created_at)}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
