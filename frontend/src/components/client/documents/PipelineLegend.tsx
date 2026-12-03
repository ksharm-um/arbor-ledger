"use client";

import { Section } from "@/components/fx";
import { StatusText, statusInfo } from "@/components/domain";
import { cn } from "@/lib/format";

interface Step {
  title: string;
  /** who does it, in words: the person who sends the file, or the bots by name */
  who: string;
  body: string;
  /** the statuses a document shows while it is in this step */
  statuses: string[];
}

const STEPS: Step[] = [
  {
    title: "Intake",
    who: "You send it",
    body: "Your file lands in your private vault and is logged with who sent it and when. Nothing is booked yet.",
    statuses: ["received"],
  },
  {
    title: "Extraction",
    who: "Document Intelligence Bot",
    body: "A bot reads the vendor, dates, amounts and bank details, and keeps a link from every field back to the exact words on the page.",
    statuses: ["extracting", "extracted"],
  },
  {
    title: "Processing",
    who: "Accounting Bot, Controller Bot and Cash Operations Bot",
    body: "It is booked to the right category and double-checked. Your accountant reviews anything unusual, and a payment only goes out after you authorize it.",
    // with your accountant, then your OK on the payment, then booked or paid
    statuses: ["needs_review", "awaiting_authorization", "processed", "paid"],
  },
];

/**
 * "What happens after you upload": the three steps every document goes through. Each step has one neutral marker,
 * its number. Side by side with a hairline joining the markers when there is room; otherwise a vertical list with
 * the markers on a rail.
 */
export function PipelineLegend() {
  return (
    <Section title="What happens after you upload" description="Three steps, in plain English. The words under each step are the statuses you will see in the table below.">
      <div className="@container">
        <ol className="grid @3xl:grid-cols-3">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            return (
              <li key={step.title} className={cn("flex min-w-0 gap-3.5 @3xl:flex-col @3xl:gap-0", !last && "pb-6 @3xl:pb-0 @3xl:pr-8")}>
                {/* the step number, joined to the next one: down the rail on narrow screens, across on wide ones */}
                <div aria-hidden="true" className="flex shrink-0 flex-col items-center @3xl:h-6 @3xl:flex-row @3xl:gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface text-xs font-medium tabular-nums leading-none text-ink-2">
                    {index + 1}
                  </span>
                  {last ? null : <span className="-mb-[1.125rem] mt-1.5 w-px flex-1 bg-line-2 @3xl:mb-0 @3xl:mt-0 @3xl:h-px @3xl:w-auto" />}
                </div>

                <div className="flex min-w-0 flex-1 flex-col pt-0.5 @3xl:pt-3">
                  <h3 className="text-sm font-semibold leading-5 tracking-tight text-ink">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="text-[0.8125rem] leading-5 text-ink-2">{step.who}</p>
                  <p className="mt-2 max-w-md text-[0.8125rem] leading-5 text-ink-3">{step.body}</p>
                  {/* pinned to the foot of the column, so the three status lines sit on one line when side by side */}
                  <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-ink-3 @3xl:mt-auto @3xl:pt-3">
                    <span>Shows as</span>
                    {step.statuses.map((status) => {
                      // a legend stays still: no pulsing marker for "Reading" here
                      const info = statusInfo("doc", status, "client");
                      return (
                        <StatusText key={status} tone={info.tone}>
                          {info.label}
                        </StatusText>
                      );
                    })}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Section>
  );
}
