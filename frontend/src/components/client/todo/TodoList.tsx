"use client";

import { actorLabel } from "@/lib/bots";
import { MotionConfig, motion, type Transition } from "motion/react";
import { Money, StatusText } from "@/components/domain";
import { cn, dateAbsolute, dateTime } from "@/lib/format";
import type { TodoItem } from "@/lib/types";
import { DUE_TEXT, daysUntil, decisionNote, dueInfo, headline, kindLabel, outcomeOf } from "./helpers";
import { Unbroken } from "./parts";

/** The same spring as the portal navigation, so a selection travels the way the nav pill does. */
const GLIDE: Transition = { type: "spring", bounce: 0.12, duration: 0.38 };

function PendingMeta({ item, today }: { item: TodoItem; today: string }) {
  const { approval, bill } = item;
  const due = approval.due_date ?? bill?.due_date ?? null;
  const info = dueInfo(bill ? bill.days_until_due : daysUntil(due, today));
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs leading-[1.125rem] text-ink-3">
      <span className="min-w-0 truncate">From {actorLabel(approval.requested_by_label || approval.requested_by)}</span>
      {due ? (
        <>
          <span aria-hidden="true">·</span>
          <span className={cn("whitespace-nowrap", info ? DUE_TEXT[info.tone] : null)} title={info?.text}>
            Due {dateAbsolute(due)}
          </span>
        </>
      ) : null}
    </span>
  );
}

/** Who decided and when, then their note. The outcome itself leads the row (see `TodoList`). */
function DoneMeta({ item }: { item: TodoItem }) {
  const { approval } = item;
  const who = approval.decided_by;
  const when = approval.decided_at ? dateTime(approval.decided_at) : null;
  const meta = [who, when].filter(Boolean).join(" · ");
  const note = decisionNote(approval);
  return (
    <>
      {meta ? <span className="mt-1 block text-xs leading-[1.125rem] text-ink-3">{meta}</span> : null}
      {note ? (
        <span className="mt-1 line-clamp-2 break-words text-xs leading-[1.125rem] text-ink-2">
          <span aria-hidden="true">&ldquo;</span>
          {note}
          <span aria-hidden="true">&rdquo;</span>
        </span>
      ) : null}
    </>
  );
}

/**
 * Left-hand list of the To-do page: a quiet ruled list. `mode` switches between the open items and the decided
 * history. Each row is a button; the selected one is marked with `aria-current` and a surface that glides to it.
 */
export function TodoList({
  items,
  selectedId,
  onSelect,
  mode,
  today,
}: {
  items: TodoItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  mode: "pending" | "done";
  today: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <ul aria-label={mode === "pending" ? "Things to do" : "Completed items"}>
        {items.map((item) => {
          const { approval } = item;
          const selected = approval.id === selectedId;
          const hasAmount = approval.amount !== null && approval.amount !== undefined;
          return (
            <li key={approval.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelect(approval.id)}
                className={cn(
                  "group relative block w-full px-4 py-3.5 text-left transition-colors focus-visible:outline-none",
                  selected ? null : "hover:bg-hover",
                )}
              >
                {selected ? (
                  <motion.span
                    layoutId={`todo-selection-${mode}`}
                    transition={GLIDE}
                    aria-hidden="true"
                    className="absolute inset-0 bg-surface shadow-card"
                  >
                    <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" />
                  </motion.span>
                ) : null}

                {/* the content sits above the selection surface, so the surface passes behind it while it travels */}
                <span className="relative block">
                  <span className="flex items-baseline justify-between gap-3">
                    {mode === "pending" ? (
                      <span className="min-w-0 truncate text-xs leading-[1.125rem] text-ink-3">{kindLabel(approval.kind)}</span>
                    ) : (
                      // a decided item leads with what became of it, as its status
                      <StatusText className="min-w-0 text-xs leading-[1.125rem]">{outcomeOf(approval).title}</StatusText>
                    )}
                    {hasAmount ? (
                      <Money value={approval.amount} className="shrink-0 font-mono text-xs leading-[1.125rem] tracking-[-0.01em] text-ink-2" />
                    ) : null}
                  </span>
                  <span className="mt-1 line-clamp-2 break-words text-sm font-medium leading-5 text-ink">
                    <Unbroken text={headline(item)} />
                  </span>
                  {mode === "pending" ? <PendingMeta item={item} today={today} /> : <DoneMeta item={item} />}
                </span>

                {/* the keyboard focus ring, drawn above the selection surface so it shows on the selected row too */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 group-focus-visible:shadow-[inset_0_0_0_2px_var(--focus)]"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </MotionConfig>
  );
}
