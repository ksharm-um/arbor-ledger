"use client";

import { Eye, FileText, Send } from "lucide-react";
import { Button, ErrorState, Skeleton } from "@/components/ui";
import { EmptyLine } from "@/components/fx";
import { cn, dateTime, money, readableText, timeAgo } from "@/lib/format";
import type { Doc, SampleDoc } from "@/lib/types";
import { DocStatusChip } from "./DocumentFacts";
import { docView, type DocView } from "./helpers";

/** Shown on the follow-up sample only when its own scenario text does not already mention the order. */
function orderHint(sample: SampleDoc, samples: SampleDoc[]): string | null {
  if (sample.id !== "S4") return null;
  const first = samples.find((other) => other.id === "S1");
  if (!first) return null;
  const text = `${sample.scenario} ${sample.description}`;
  if (/\bS1\b|\bafter\b|\bfirst\b/i.test(text)) return null;
  return `Best sent after "${first.title}", so what the firm learns there is reused here.`;
}

const LIST = "divide-y divide-line";
const ITEM = "min-w-0";

function SampleCard({
  sample,
  hint,
  sent,
  sentView,
  sending,
  disabled,
  onSend,
  onView,
}: {
  sample: SampleDoc;
  hint: string | null;
  /** the latest document created from this sample, if any */
  sent: Doc | null;
  /** how that document reads to the client: its status */
  sentView: DocView | null;
  sending: boolean;
  disabled: boolean;
  onSend: () => void;
  onView: (doc: Doc) => void;
}) {
  return (
    <li className={ITEM}>
      <article className="grid items-center gap-x-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <p className="ui-label">{sample.title}</p>
          <p className="mt-1.5 text-sm font-medium leading-5 tracking-tight text-ink">{sample.vendor}</p>
          <p className="mt-0.5 font-mono text-[0.8125rem] leading-5 tabular-nums tracking-[-0.02em] text-ink">{money(sample.amount)}</p>

          <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">
            {readableText(sample.scenario || sample.description)}
          </p>
          {hint ? <p className="mt-2 text-xs leading-4 text-ink-3">{hint}</p> : null}

          {/* where the copy that was sent is now */}
          {sent ? (
            <p className="mt-3 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.8125rem] leading-5 text-ink-3">
              <DocStatusChip view={sentView ?? docView(sent)} short />
              <span title={dateTime(sent.uploaded_at)}>· sent {timeAgo(sent.uploaded_at)}</span>
            </p>
          ) : null}

        </div>
          {/* four cards carry the same buttons: each is named by its sample, so a screen reader knows which one it sends */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<Send />}
              loading={sending}
              disabled={disabled}
              onClick={onSend}
              aria-label={`${sent ? "Send again" : "Send this invoice"}: ${sample.title}`}
            >
              {sent ? "Send again" : "Send this invoice"}
            </Button>
            {sent ? (
              <Button size="sm" variant="ghost" icon={<Eye />} onClick={() => onView(sent)} aria-label={`View: ${sample.title}`}>
                View
              </Button>
            ) : null}
          </div>
        </article>

    </li>
  );
}

/** "No invoice handy? Try a sample" - one card per sample invoice the API offers. */
export function SampleInvoices({
  samples,
  loading,
  error,
  onRetry,
  docs,
  views,
  sendingId,
  disabled,
  onSend,
  onView,
}: {
  samples: SampleDoc[] | undefined;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  /** documents already in the vault, to show which samples were sent */
  docs: Doc[];
  /** how each document reads to the client, by document id */
  views: Map<string, DocView>;
  /** id of the sample being sent right now */
  sendingId: string | null;
  /** any upload is in flight */
  disabled: boolean;
  onSend: (sample: SampleDoc) => void;
  onView: (doc: Doc) => void;
}) {
  const latestBySample = new Map<string, Doc>();
  for (const doc of docs) {
    if (!doc.sample_id) continue;
    const current = latestBySample.get(doc.sample_id);
    if (!current || (doc.uploaded_at || "") > (current.uploaded_at || "")) latestBySample.set(doc.sample_id, doc);
  }

  return (
    <>
      <div className="@container">
        {samples && samples.length > 0 ? (
          <ul className={LIST}>
            {samples.map((sample) => (
              <SampleCard
                key={sample.id}
                sample={sample}
                hint={orderHint(sample, samples)}
                sent={latestBySample.get(sample.id) ?? null}
                sentView={views.get(latestBySample.get(sample.id)?.id ?? "") ?? null}
                sending={sendingId === sample.id}
                disabled={disabled}
                onSend={() => onSend(sample)}
                onView={onView}
              />
            ))}
          </ul>
        ) : samples ? (
          <EmptyLine icon={<FileText />}>No sample invoices are available. Upload one of your own files above instead.</EmptyLine>
        ) : error && !loading ? (
          <ErrorState className="py-6" error={error} onRetry={onRetry} />
        ) : (
          <div className={LIST} role="status" aria-busy="true">
            <span className="sr-only">Loading sample invoices…</span>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={cn("ui-card space-y-3 p-4", ITEM)}>
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-8 w-32" />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
