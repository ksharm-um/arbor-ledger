"use client";

import { useId, useMemo, useState, type ComponentProps } from "react";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import { Button, CopyButton, Drawer, ErrorState, LinkButton, LoadingBlock } from "@/components/ui";
import { Panel, RefText, SegmentBar, WorkingBorder, type MeterTone } from "@/components/fx";
import { ActivityFeed, DocumentPreview, Marker, StatusChip, WorkflowStepper } from "@/components/domain";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { clientApi, fileUrl } from "@/lib/api";
import { cn, dateAbsolute, dateLong, dateTime, fileSize, readableText, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ActivityEvent, Bill, Doc, DocumentDetail, TodoItem, Workflow } from "@/lib/types";
import { Block, DocumentFacts, FactList, type Fact } from "./DocumentFacts";
import { docView, isBeingRead, isInFlight, type DocView } from "./helpers";

type Tone = "info" | "success" | "warning" | "danger" | "ai";
type MarkerTone = NonNullable<ComponentProps<typeof Marker>["tone"]>;

/** Whose move it is, as the panel frame: the bots, nobody (done), the accountant, the client, blocked. */
const STORY_FRAME: Record<Tone, MeterTone | undefined> = { ai: "accent", success: undefined, warning: "warn", info: "info", danger: "danger" };
/** The same, as the marker in front of the status words. */
const STORY_MARKER: Record<Tone, MarkerTone> = { ai: "teal", success: "slate", warning: "amber", info: "blue", danger: "rose" };

interface Story {
  tone: Tone;
  title: string;
  body: string;
  live: boolean;
  /** false when the workflow's step bar would contradict the story (a duplicate, a file that is not a bill) */
  steps?: boolean;
}

/** "We already have the Mitten Coffee Importers invoice MC-5582 (mitten-green-coffee.pdf, sent Dec 2)" */
function duplicateBody(doc: Doc, original: Doc | null): string {
  const x = doc.extracted;
  const number = x?.invoice_number && x.invoice_number !== "UNKNOWN" ? ` ${x.invoice_number}` : "";
  const what = x?.vendor_name ? `the ${x.vendor_name} invoice${number}` : "this invoice";
  const sent = original?.uploaded_at ? `, sent ${dateAbsolute(original.uploaded_at)}` : "";
  const where = original ? ` (${original.filename}${sent})` : "";
  return `We already have ${what}${where}, so it will not be booked or paid a second time.`;
}

/**
 * One plain-English sentence about where this document is right now. The step it is on is shown with the
 * progress bar, so the sentence names it only when the workflow has no steps to show. A duplicate and a file that is
 * not a bill have their own story whatever their workflow says: nobody declined the duplicate, and nothing was booked
 * from the other.
 */
function narrative(doc: Doc, view: DocView, workflow: Workflow | null, controller: string, hasTodos: boolean): Story {
  if (view.status === "duplicate") {
    return { tone: "success", title: "This looks like a duplicate", body: duplicateBody(doc, view.original), live: false, steps: false };
  }
  if (view.notABill) {
    return {
      tone: "warning",
      title: "With your accountant",
      body: `We could not find a bill to pay in this file, so nothing was booked or paid. ${controller} will look at it and file it in the right place.`,
      live: false,
      steps: false,
    };
  }
  if (!workflow) {
    if (isInFlight(doc)) {
      return {
        tone: "ai",
        title: "The bots are picking this up",
        body: "Document Intelligence is reading it now. This panel updates on its own - there is nothing you need to do.",
        live: true,
      };
    }
    if (doc.status === "processed") {
      return { tone: "success", title: "Processed", body: "This document is read, booked and filed in your records.", live: false };
    }
    if (doc.status === "paid") {
      return { tone: "success", title: "Paid", body: "This bill is booked and paid, and the paper trail is saved below.", live: false };
    }
    if (doc.status === "awaiting_authorization") {
      return { tone: "info", title: "Waiting on you", body: "The checks are done. The payment waits for your OK in your To-do.", live: false };
    }
    if (doc.status === "blocked") {
      return {
        tone: "danger",
        title: "On hold for a safety check",
        body: `Something on this document did not match what we have on file. ${controller} is checking it before anything moves.`,
        live: false,
      };
    }
    if (doc.status === "rejected") {
      return { tone: "success", title: "Declined", body: "This document was set aside and nothing was paid from it.", live: false };
    }
    return { tone: "warning", title: "With your accountant", body: `${controller} is taking a look at this document.`, live: false };
  }

  const step = workflow.stage_label && (workflow.steps ?? []).length === 0 ? `Current step: ${workflow.stage_label}. ` : "";
  switch (workflow.status) {
    case "queued":
    case "running":
      return {
        tone: "ai",
        title: "The bots are working on this now",
        body: `${step}This panel updates on its own - there is nothing you need to do.`,
        live: true,
      };
    case "awaiting_client":
      return {
        tone: "info",
        title: "Waiting on you",
        body: hasTodos
          ? "The checks are done. One decision is yours before this can move on."
          : "The checks are done. One decision is yours before this can move on - it is in your To-do.",
        live: false,
      };
    case "awaiting_employee":
      return {
        tone: "warning",
        title: "With your accountant",
        body: `${step}${controller} is reviewing something the bots flagged. You do not need to do anything yet.`,
        live: false,
      };
    case "blocked":
      return {
        tone: "danger",
        title: "On hold for a safety check",
        body:
          readableText(workflow.error) ||
          `Something on this document did not match what we have on file. ${controller} is verifying it before anything is paid.`,
        live: false,
      };
    case "paused":
      return { tone: "warning", title: "Paused", body: "The firm paused work on this for the moment. It picks up where it left off.", live: false };
    case "completed":
      return { tone: "success", title: "All done", body: "Every step is finished and the paper trail is saved below.", live: false };
    case "failed":
      return {
        tone: "danger",
        title: "This got stuck",
        body: readableText(workflow.error) || `Something went wrong while processing this. ${controller} has been notified.`,
        live: false,
      };
    case "rejected":
      return { tone: "success", title: "Declined", body: readableText(workflow.error) || "This was declined, so nothing was paid.", live: false };
    case "cancelled":
      // finished: nobody's move, so no colour
      return { tone: "success", title: "Cancelled", body: "Work on this document was cancelled. Nothing further will happen.", live: false };
    default:
      return { tone: "info", title: workflow.status_label, body: step.trim(), live: false };
  }
}

// ───────────────────────────── the status line ─────────────────────────────
/** Whose move the workflow is, as the tone of its progress bar. */
function progressTone(status: Workflow["status"]): MeterTone {
  switch (status) {
    case "queued":
    case "running":
      return "accent";
    case "awaiting_client":
      return "info";
    case "awaiting_employee":
    case "paused":
      return "warn";
    case "blocked":
    case "failed":
      return "danger";
    default:
      // finished work (completed, declined, cancelled) is nobody's move
      return "muted";
  }
}

/** Where the workflow is: "Step 5 of 8 · Authorize", and one cell per step coloured by whose move it is. */
function progressOf(workflow: Workflow | null) {
  const steps = workflow?.steps ?? [];
  const total = steps.length;
  if (!workflow || total === 0) return null;
  const done = steps.filter((step) => step.status === "done" || step.status === "skipped").length;
  // the step it is on, or the one where it stopped (declined, cancelled, failed)
  const active = steps.findIndex((step) =>
    ["running", "waiting", "blocked", "failed", "rejected", "cancelled"].includes(step.status),
  );
  const current = active >= 0 ? active : steps.findIndex((step) => step.status === "pending");
  const reading = current >= 0 ? `Step ${current + 1} of ${total} · ${steps[current].label}` : `${total} of ${total} · Complete`;
  const bar = (
    <SegmentBar
      className="mt-2.5"
      total={total}
      value={done}
      tone={progressTone(workflow.status)}
      activeIndex={workflow.status === "running" && current === done ? current : null}
      label={workflow.type_label || "Workflow"}
    />
  );
  return { reading, bar };
}

function todoHref(todo: TodoItem): string {
  return `/client/todo#${encodeURIComponent(todo.approval.id)}`;
}

/**
 * The focal object of the drawer: what is happening in one status line, where the workflow is, and when it is
 * the client's move, the decision with the one action that leads to it.
 */
function StatusPanel({ story, workflow, todos }: { story: Story; workflow: Workflow | null; todos: TodoItem[] }) {
  const single = todos.length === 1 ? todos[0].approval : null;
  const progress = story.steps === false ? null : progressOf(workflow);
  return (
    <WorkingBorder active={story.live} label="The bots are working on this document now">
      <Panel tone={STORY_FRAME[story.tone]} role="status" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium leading-5 tracking-tight text-ink">
            <Marker tone={STORY_MARKER[story.tone]} pulse={story.live} />
            {story.title}
          </p>
          {progress ? <p className="text-xs leading-5 tabular-nums text-ink-3">{progress.reading}</p> : null}
        </div>
        {progress?.bar}

        {single ? (
          <>
            <p className="mt-4 text-pretty text-[0.9375rem] font-semibold leading-6 tracking-tight text-ink">{readableText(single.title)}</p>
            {story.body ? <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{story.body}</p> : null}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <LinkButton href={todoHref(todos[0])} iconRight={<ArrowRight />}>
                Go to To-do
              </LinkButton>
              {single.due_date ? <span className="text-xs leading-5 text-ink-3">Due {dateLong(single.due_date)}</span> : null}
            </div>
          </>
        ) : (
          <>
            {story.body ? <p className={cn("text-[0.8125rem] leading-5 text-ink-2", progress ? "mt-3" : "mt-1")}>{story.body}</p> : null}
            {todos.length > 1 ? (
              <ul className="mt-3 divide-y divide-line border-t border-line">
                {todos.map((todo) => (
                  <li key={todo.approval.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-5 tracking-tight text-ink">{readableText(todo.approval.title)}</p>
                      {todo.approval.due_date ? <p className="text-xs leading-5 text-ink-3">Due {dateLong(todo.approval.due_date)}</p> : null}
                    </div>
                    <LinkButton href={todoHref(todo)} size="sm" variant="secondary" iconRight={<ArrowRight />}>
                      Go to To-do
                    </LinkButton>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </Panel>
    </WorkingBorder>
  );
}

// ───────────────────────────── the payment ─────────────────────────────
/**
 * True once the bill's entry is in the books: the review step passed (the Controller bot or your accountant
 * validated it), or the payment has reached the authorization. Until then the category is only proposed, and an
 * accountant may still change it.
 */
function isBooked(bill: Bill, workflow: Workflow | null): boolean {
  if (bill.status === "awaiting_authorization" || bill.status === "approved" || bill.status === "paid") return true;
  if (bill.status === "processing" || bill.status === "blocked") {
    return (workflow?.steps ?? []).some((step) => step.key === "review" && step.status === "done");
  }
  return false;
}

/**
 * What the firm did with the bill, in the facts the rest of the drawer does not already show: its status (unless
 * the status line already says where the payment stands), how it was booked (or, until it is, the category proposed
 * for it) and, once it is paid, when, the reference and how.
 */
function PaymentFacts({ bill, workflow, showStatus }: { bill: Bill; workflow: Workflow | null; showStatus: boolean }) {
  const facts: Fact[] = [];
  if (showStatus) facts.push({ key: "status", label: "Status", value: <StatusChip kind="bill" status={bill.status} viewer="client" /> });
  if (bill.category_name) {
    facts.push({ key: "booked", label: isBooked(bill, workflow) ? "Booked to" : "Proposed category", value: bill.category_name });
  }
  if (bill.status === "paid" || bill.paid_at || bill.payment_ref) {
    facts.push({ key: "paid_at", label: "Paid on", value: bill.paid_at ? dateTime(bill.paid_at) : null });
    facts.push({
      key: "ref",
      label: "Payment reference",
      value: bill.payment_ref ? (
        <span className="inline-flex items-center gap-1 font-mono tracking-[-0.02em]">
          <span className="break-all">{bill.payment_ref}</span>
          <CopyButton value={bill.payment_ref} aria-label="Copy the payment reference" className="-my-1.5" />
        </span>
      ) : null,
    });
    if (bill.payment_method) {
      facts.push({ key: "method", label: "Paid by", value: bill.payment_method.length <= 4 ? bill.payment_method.toUpperCase() : bill.payment_method });
    }
  }
  if (facts.length === 0) return null;
  return (
    <Block title="Payment">
      <FactList facts={facts} />
      {bill.status === "paid" ? <p className="mt-2 text-xs leading-5 text-ink-3">This demo simulates the payment - no real money moved.</p> : null}
    </Block>
  );
}

// ───────────────────────────── steps and history ─────────────────────────────
/** The step list and the timeline, behind one disclosure: the paper trail, for when you want it. */
function StepsAndHistory({
  workflow,
  events,
  loaded,
  error,
}: {
  workflow: Workflow | null;
  events: ActivityEvent[];
  /** false while the full detail is still loading */
  loaded: boolean;
  error: Error | null;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  // the history in the interface's date format: "We read your invoice …, due 2026-12-13" -> "… due Dec 13"
  const history = useMemo(
    () => events.map((event) => ({ ...event, title: readableText(event.title), detail: readableText(event.detail) })),
    [events],
  );
  return (
    <div className="border-t border-line pt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-[var(--r-ctl)] px-2 py-2 text-left transition-colors hover:bg-hover"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium leading-5 tracking-tight text-ink">{workflow ? "Steps and history" : "History"}</span>
          <span className="block text-xs leading-5 text-ink-3">
            {workflow ? "Every step, who did it, and everything logged so far" : "Everything logged for this document so far"}
          </span>
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-ink-3 transition-transform duration-150", open && "rotate-180")}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div id={panelId} className="space-y-6 pb-1 pt-4">
          {workflow ? (
            <Block title="Where it is" aside={<RefText>{workflow.id}</RefText>}>
              <WorkflowStepper steps={workflow.steps} viewer="client" />
            </Block>
          ) : null}
          <Block title="What has happened so far">
            {!loaded ? (
              error ? (
                <p className="text-[0.8125rem] leading-5 text-ink-3">The history will appear once the document loads.</p>
              ) : (
                <LoadingBlock rows={3} />
              )
            ) : (
              <ActivityFeed events={history} emptyText="Nothing has been logged for this document yet." />
            )}
          </Block>
        </div>
      ) : null}
    </div>
  );
}

// ───────────────────────────── body ─────────────────────────────
/**
 * An API sentence that names the client by name, as the client reads it: "Maya Okafor declined to authorize the
 * payment: …" -> "You declined to authorize the payment: …".
 */
function inYourWords(text: string, you: string | null | undefined): string {
  const name = you?.trim();
  if (!name || !text.startsWith(`${name} `)) return text;
  return `You ${text.slice(name.length + 1)}`;
}

export function DocumentDetailBody({
  doc,
  detail,
  docs = [],
  error,
  onRetry,
}: {
  doc: Doc;
  /** undefined while the full detail is still loading (only the row that opened the drawer is known) */
  detail: DocumentDetail | undefined;
  /** the other documents in the vault, to name the original of a duplicate */
  docs?: Doc[];
  error: Error | null;
  onRetry: () => void;
}) {
  const { client, user } = usePortal();
  const controller = client?.controller_name || "Your accountant";
  const flow = detail?.workflow ?? null;
  const workflow = flow?.workflow ?? null;
  const bill = flow?.bill ?? null;
  const pendingTodos = (flow?.todos ?? []).filter((todo) => todo.approval.status === "pending");
  const view = docView(doc, workflow?.status, docs);
  const told = narrative(doc, view, workflow, controller, pendingTodos.length > 0);
  const story = { ...told, body: inYourWords(told.body, user?.name) };
  // the status line already says where the payment stands: it asks for the authorization, or the payment was
  // declined (the bill then stays booked but unpaid, which its own status would read as "Approved")
  const paymentInStatusLine =
    (pendingTodos.length > 0 && bill?.status === "awaiting_authorization") || (workflow?.status === "rejected" && bill?.status !== "paid");

  return (
    <div className="@container">
      {/* phones: the status line first, then the document, then the facts. From @2xl: the document on the left,
          the status line over the facts on the right; the facts row takes any height the tall document adds, so
          the status line keeps its own height. */}
      <div className="grid gap-6 @2xl:grid-cols-2 @2xl:grid-rows-[auto_1fr] @2xl:items-start">
        <div className="min-w-0 @2xl:col-start-2 @2xl:row-start-1">
          {!detail && error ? (
            <ErrorState error={error} onRetry={onRetry} title="We could not load the latest on this document" />
          ) : !detail && !isInFlight(doc) ? (
            <LoadingBlock rows={2} />
          ) : (
            <StatusPanel story={story} workflow={workflow} todos={pendingTodos} />
          )}
        </div>

        <div className="min-w-0 @2xl:sticky @2xl:top-0 @2xl:col-start-1 @2xl:row-span-2 @2xl:row-start-1">
          <DocumentPreview
            key={doc.id}
            portal="client"
            doc={doc}
            scanning={isBeingRead(doc)}
            className="h-[28rem] @2xl:h-[calc(100dvh-10.5rem)]"
          />
        </div>

        <div className="min-w-0 space-y-6 @2xl:col-start-2 @2xl:row-start-2">
          {/* without a workflow the status line is the document's own status, so the list does not repeat it */}
          <DocumentFacts doc={doc} view={view} showStatus={Boolean(workflow)} />
          {bill && !view.notABill ? <PaymentFacts bill={bill} workflow={workflow} showStatus={!paymentInStatusLine} /> : null}
          <StepsAndHistory workflow={workflow} events={flow?.events ?? []} loaded={Boolean(detail)} error={error} />
        </div>
      </div>
    </div>
  );
}

/** Slide-over with everything about one document. It refetches on live events and on a short poll while open. */
export function DocumentDrawer({
  docId,
  seed,
  docs = [],
  onClose,
}: {
  docId: string | null;
  /** the row / upload result that opened the drawer, shown until the full detail arrives */
  seed: Doc | null;
  /** the documents in the vault, to name the original of a duplicate by its file name */
  docs?: Doc[];
  onClose: () => void;
}) {
  const { data, error, loading, refresh } = useApi(() => clientApi.document(docId ?? ""), {
    deps: [docId],
    enabled: Boolean(docId),
    topics: ["documents", "workflows", "approvals"],
    pollMs: 3000,
    keepPrevious: false,
  });

  const fresh = data && data.document.id === docId ? data : undefined;
  const doc: Doc | null = fresh?.document ?? (seed && seed.id === docId ? seed : null);

  return (
    <Drawer
      open={Boolean(docId)}
      onClose={onClose}
      width="xl"
      title={<span className="break-all">{doc?.filename ?? "Document"}</span>}
      subtitle={
        doc ? (
          <span title={dateTime(doc.uploaded_at)}>
            Uploaded {timeAgo(doc.uploaded_at)}
            {doc.uploaded_by ? ` by ${doc.uploaded_by}` : ""} · {fileSize(doc.size)} ·{" "}
            <span className="font-mono text-xs tracking-[-0.01em]">{doc.id}</span>
          </span>
        ) : (
          "Loading…"
        )
      }
      footer={
        <>
          {/* phones: Ask Grok on its own row, the two others side by side under it; from sm one row. All three keep
              the footer's one button height. Like "Open original" it needs the document; the drawer opens only
              once the document's row is known, so in practice it is always there. */}
          {doc ? (
            <AskGrokButton
              before={onClose}
              prefill={`What is happening with ${doc.filename}, and do you need anything from me?`}
              className="basis-full sm:mr-auto sm:basis-auto"
            >
              Ask Grok about this
            </AskGrokButton>
          ) : null}
          {doc ? (
            <LinkButton
              href={fileUrl("client", doc.id)}
              target="_blank"
              variant="secondary"
              icon={<ExternalLink />}
              className="flex-1 sm:flex-none"
            >
              Open original
            </LinkButton>
          ) : null}
          <Button variant="secondary" className="flex-1 sm:flex-none" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {doc ? (
        // keyed by document: the source toggles and the history disclosure start closed for each document
        <DocumentDetailBody key={doc.id} doc={doc} detail={fresh} docs={docs} error={error} onRetry={() => void refresh()} />
      ) : error && !loading ? (
        <ErrorState error={error} onRetry={() => void refresh()} />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <LoadingBlock rows={8} />
          <LoadingBlock rows={8} />
        </div>
      )}
    </Drawer>
  );
}
