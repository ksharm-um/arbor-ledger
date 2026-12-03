"use client";

import { ArrowRight, Check, ChevronRight } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { Section } from "@/components/fx";
import { GuardrailBadge, Marker } from "@/components/domain";
import { cn, dateShort, money, readableText } from "@/lib/format";
import type { Alert, ApprovalKind, TodoItem } from "@/lib/types";

/** What each kind of request is, in the client's words. */
const KIND: Record<ApprovalKind, string> = {
  payment_authorization: "Payment to authorize",
  transaction_explanation: "Question about a transaction",
  missing_document: "Document needed",
  bank_change_verification: "Bank details check",
  journal_entry_review: "Entry to review",
  close_signoff: "Month-end sign-off",
  learning_rule: "Rule to approve",
};
const FALLBACK_KIND = "Needs your OK";

/** Due dates are compared as YYYY-MM-DD strings against the portal's pinned date. */
function dueState(due: string | null, today: string): { text: string; className: string } | null {
  if (!due) return null;
  const day = due.slice(0, 10);
  if (day < today) return { text: `Was due ${dateShort(day)}`, className: "font-medium text-danger-fg" };
  if (day === today) return { text: "Due today", className: "font-medium text-ink" };
  return { text: `Due ${dateShort(day)}`, className: "" };
}

/** The separator binds to the words before it, so a wrapped line never starts with a dot. */
function Dot() {
  return (
    <>
      <span aria-hidden="true" className="text-ink-4">
        {" ·"}
      </span>{" "}
    </>
  );
}

/** One request waiting on the client: what it is, who asked, when it is due, and the way into it (not in a read-only preview). */
function TodoRow({ item, today, primary, readOnly }: { item: TodoItem; today: string; primary: boolean; readOnly: boolean }) {
  const { approval } = item;
  const due = dueState(approval.due_date, today);
  // "Receipt needed: $148.00 on 2026-11-24" reads "… on Nov 24", like the "Due Dec 13" beside it
  const title = readableText(approval.title);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2.5 py-3.5">
      <div className="flex min-w-0 flex-[1_1_18rem] items-start gap-2.5">
        <span aria-hidden="true" className="flex h-5 w-3.5 shrink-0 items-center justify-center">
          <Marker tone="blue" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium leading-5 text-ink">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-ink-3">
            {KIND[approval.kind] ?? FALLBACK_KIND}
            <Dot />
            Requested by {approval.requested_by_label}
            {due ? (
              <>
                <Dot />
                <span className={due.className}>{due.text}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 pl-6 sm:pl-0">
        {approval.amount !== null && approval.amount !== undefined ? (
          <span className="font-mono text-[0.8125rem] tabular-nums tracking-[-0.02em] text-ink">{money(approval.amount)}</span>
        ) : null}
        <GuardrailBadge klass={approval.guardrail_class} compact />
        {readOnly ? null : (
          <LinkButton
            href={`/client/todo#${encodeURIComponent(approval.id)}`}
            size="sm"
            variant={primary ? "primary" : "secondary"}
            iconRight={<ArrowRight />}
            aria-label={`Review: ${title}`}
          >
            Review
          </LinkButton>
        )}
      </div>
    </li>
  );
}

const HELD = "blocked-";

/** A payment held while the firm confirms a vendor's bank details: its alert id is "blocked-<workflow id>". */
const isHeldPayment = (alert: Alert) => alert.id.startsWith(HELD);

/**
 * Where an alert's "View" goes: the tab the alert is about. Connect and Finances open on their first tab without a
 * hash, so a connection to repair lands on the linked accounts and overdue invoices on Owed to you.
 */
function alertLink(alert: Alert): string | null {
  const link = alert.link;
  if (alert.id.startsWith("conn-") && link === "/client/connect") return "/client/connect#accounts";
  if (alert.id === "ar" && link === "/client/finances") return "/client/finances#ar";
  return link;
}

/** A held payment's "View" opens that payment's document (the Documents page opens a workflow id), not the whole list. */
function heldPaymentLink(alert: Alert): string | null {
  const workflowId = alert.id.slice(HELD.length);
  if (!workflowId || (alert.link ?? "").includes("#")) return alert.link;
  return `/client/documents#${encodeURIComponent(workflowId)}`;
}

/**
 * Held payments as the client reads them: each one opens its own document, and lines that would say the very same
 * thing ("A payment is paused for a safety check", twice) become one line with the count, so no line repeats the one
 * above it.
 */
function heldPaymentLines(news: Alert[]): Alert[] {
  const groups = new Map<string, Alert[]>();
  for (const alert of news) {
    if (!isHeldPayment(alert)) continue;
    const key = `${alert.title}\n${alert.detail}`;
    groups.set(key, [...(groups.get(key) ?? []), alert]);
  }
  const out: Alert[] = [];
  const done = new Set<string>();
  for (const alert of news) {
    if (!isHeldPayment(alert)) {
      out.push(alert);
      continue;
    }
    const key = `${alert.title}\n${alert.detail}`;
    if (done.has(key)) continue;
    done.add(key);
    const same = groups.get(key) ?? [alert];
    out.push(
      same.length === 1
        ? { ...alert, link: heldPaymentLink(alert) }
        : {
            ...alert,
            title: `${same.length} payments are paused for a safety check`,
            detail: "We are confirming the vendors' bank details by phone before anything is paid.",
            link: "/client/documents",
          },
    );
  }
  return out;
}

/**
 * News that asks nothing of the client: the books are closed, a close is under way, a payment is held while the firm
 * checks a vendor's bank details by phone. It is a quiet status line under "Needs you", not a row of it.
 */
function isNews(alert: Alert): boolean {
  return alert.severity === "success" || alert.id === "closing" || isHeldPayment(alert);
}

/** The to-do count ("3 items need you") and any alert naming a listed request only repeat the rows above them. */
function repeatsTodos(alert: Alert, todos: TodoItem[]): boolean {
  if (todos.length === 0) return false;
  return alert.id === "todo" || todos.some((item) => item.approval.title === alert.detail);
}

/** Severity in the row's marker: blocked or critical in danger, good news as a check, everything else a quiet square. */
function AlertGlyph({ alert }: { alert: Alert }) {
  // a box one text line tall, so the glyph sits on the centre of the title's first line
  return (
    <span aria-hidden="true" className="flex h-5 w-3.5 shrink-0 items-center justify-center">
      {alert.severity === "success" ? (
        <Check className="size-3.5 text-ink-3" strokeWidth={2} />
      ) : (
        <Marker tone={alert.severity === "critical" || isHeldPayment(alert) ? "rose" : "slate"} />
      )}
    </span>
  );
}

/** An alert the client can act on (late invoices, a connection to repair, cash running short), set quieter than a request. */
function AlertRow({ alert, readOnly }: { alert: Alert; readOnly: boolean }) {
  const critical = alert.severity === "critical";
  const title = readableText(alert.title);
  const detail = readableText(alert.detail);
  return (
    <li className="flex items-center gap-x-5 py-3">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <AlertGlyph alert={alert} />
        <div className="min-w-0">
          <p className={cn("text-sm leading-5", critical ? "font-medium text-ink" : "text-ink-2")}>{title}</p>
          {detail ? <p className="mt-0.5 text-xs leading-5 text-ink-3">{detail}</p> : null}
        </div>
      </div>
      {alert.link && !readOnly ? (
        <LinkButton
          href={alert.link}
          size="sm"
          variant="ghost"
          iconRight={<ChevronRight />}
          aria-label={`View: ${title}`}
          className="-mr-2.5"
        >
          View
        </LinkButton>
      ) : null}
    </li>
  );
}

/** "November 2026 books are closed" -> "November 2026 books are closed.", so the detail can follow as a second sentence. */
function sentence(text: string): string {
  return /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
}

/** One piece of news as a quiet line: what happened, in one or two sentences, and "View" when there is more to see. */
function NewsLine({ alert, readOnly }: { alert: Alert; readOnly: boolean }) {
  const title = readableText(alert.title);
  const detail = readableText(alert.detail);
  return (
    <li className="flex items-center gap-x-4 py-1">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <AlertGlyph alert={alert} />
        <p className="min-w-0 text-[0.8125rem] leading-5 text-ink-3">
          <span className="font-medium text-ink-2">{sentence(title)}</span>
          {detail ? ` ${detail}` : null}
        </p>
      </div>
      {alert.link && !readOnly ? (
        <LinkButton
          href={alert.link}
          size="sm"
          variant="ghost"
          iconRight={<ChevronRight />}
          aria-label={`View: ${title}`}
          className="-mr-1.5"
        >
          View
        </LinkButton>
      ) : null}
    </li>
  );
}

/**
 * "Needs you": the client's pending requests, most urgent first, each with its way in; then the alerts the client
 * can act on (late invoices, a connection to repair, cash running short) as quieter rows of the same list. An alert
 * that only repeats the requests (the "3 items need you" count) is left out: "See all" goes to the same place.
 * News that needs nothing from the client follows the section as a quiet status line.
 * `readOnly` draws the same list without its buttons and links (the employee portal's preview of the client's Home).
 */
export function NeedsYou({
  todos,
  count,
  alerts,
  today,
  readOnly = false,
}: {
  todos: TodoItem[];
  count: number;
  alerts: Alert[];
  today: string;
  /** a read-only preview: no Review, See all or View */
  readOnly?: boolean;
}) {
  const total = Math.max(count, todos.length);
  const shown = (alerts ?? []).filter((alert) => !repeatsTodos(alert, todos)).map((alert) => ({ ...alert, link: alertLink(alert) }));
  const rows = shown.filter((alert) => !isNews(alert));
  const news = heldPaymentLines(shown.filter(isNews));
  return (
    <>
      <Section
        title="Needs you"
        count={total}
        description={
          total > 0 ? "Nothing moves without your OK. These are waiting on you." : "Approvals, questions and requests from your accounting team"
        }
        contentClassName="pt-0"
        action={
          readOnly ? undefined : (
            <LinkButton href="/client/todo" size="sm" variant="ghost" iconRight={<ArrowRight />} className="-mr-2.5">
              See all
            </LinkButton>
          )
        }
      >
        <ul className="divide-y divide-line">
          {todos.length === 0 ? (
            // the one quiet line, on the same glyph column as the rows around it
            <li className="flex items-start gap-2.5 py-3">
              <span aria-hidden="true" className="flex h-5 w-3.5 shrink-0 items-center justify-center">
                <Check className="size-3.5 text-ink-4" strokeWidth={2} />
              </span>
              <p className="min-w-0 text-[0.8125rem] leading-5 text-ink-3">
                You are all caught up. Nothing needs your sign-off right now. We will let you know the moment something does.
              </p>
            </li>
          ) : (
            todos.map((item, index) => (
              <TodoRow key={item.approval.id} item={item} today={today} primary={index === 0} readOnly={readOnly} />
            ))
          )}
          {total > todos.length ? (
            <li className="py-2.5 pl-6 text-xs leading-5 text-ink-3">
              Showing the {todos.length} most urgent of {total}.
            </li>
          ) : null}
          {rows.map((alert) => (
            <AlertRow key={alert.id} alert={alert} readOnly={readOnly} />
          ))}
        </ul>
      </Section>
      {news.length > 0 ? (
        // outside the section, so news is not read out under "Needs you"; a quiet inset, not a row of the list
        <ul aria-label="Updates" className="mt-5 rounded-[var(--r-card)] bg-well px-3 py-1.5">
          {news.map((alert) => (
            <NewsLine key={alert.id} alert={alert} readOnly={readOnly} />
          ))}
        </ul>
      ) : null}
    </>
  );
}
