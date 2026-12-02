"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button, Skeleton } from "@/components/ui";
import { Figure, Panel, WhoseMove } from "@/components/fx";
import { cn } from "@/lib/utils";
import type { Knowledge } from "@/lib/types";

interface Step {
  key: string;
  title: string;
  /** what happens at this step; shown under "How it works" */
  line: string;
  /** live number from the knowledge base; null while it is not loaded */
  count: number | null;
  label: string;
  /** work is waiting on the employee at this step */
  waiting: boolean;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * The six-step improvement loop, Capture -> Propose -> Evaluate -> Approve -> Publish -> Measure, as one compact row
 * of step names with their live counts. A step that holds work for the employee is marked in warn and says so in
 * words. What each step does is the same on every visit, so it sits behind "How it works" and the work below the
 * loop stays near the top of the page.
 * One row from a 56rem container, three by two from 36rem, a vertical list with a rail below that.
 */
export function LearningLoop({ knowledge, failed = false }: { knowledge: Knowledge | undefined; failed?: boolean }) {
  const [explained, setExplained] = useState(false);
  const stepsId = useId();

  const captured = knowledge ? knowledge.feedback.filter((f) => f.status === "captured").length : null;
  const proposed = knowledge ? knowledge.rules.filter((r) => r.status === "proposed").length : null;
  const tested = knowledge ? knowledge.rules.filter((r) => r.test_results !== null).length : null;
  const published = knowledge ? knowledge.rules.filter((r) => r.status === "published").length : null;
  const rolledBack = knowledge ? knowledge.rules.filter((r) => r.status === "rolled_back").length : null;

  const steps: Step[] = [
    {
      key: "capture",
      title: "Capture",
      line: "A human edit or a client preference is recorded as feedback.",
      count: captured,
      label: "to review",
      waiting: (captured ?? 0) > 0,
    },
    {
      key: "propose",
      title: "Propose",
      line: "The Learning bot proposes a scoped rule, never a model change.",
      count: proposed,
      label: "proposed",
      waiting: false,
    },
    {
      key: "evaluate",
      title: "Evaluate",
      line: "Regression and held-out cases run against the proposal.",
      count: tested,
      label: "tested",
      waiting: false,
    },
    {
      key: "approve",
      title: "Approve",
      line: "An authorized employee signs off. Bots cannot approve themselves.",
      count: proposed,
      label: "awaiting you",
      waiting: (proposed ?? 0) > 0,
    },
    {
      key: "publish",
      title: "Publish",
      line: "Versioned knowledge the bots retrieve on their next task.",
      count: published,
      label: "live",
      waiting: false,
    },
    {
      key: "measure",
      title: "Measure",
      line: "Accuracy, acceptance, review time, and a one-click rollback.",
      count: rolledBack,
      label: "rolled back",
      waiting: false,
    },
  ];

  // whose move it is, in words, for the whole loop
  const owed = [
    proposed ? `${plural(proposed, "rule")} to approve` : null,
    captured ? `${plural(captured, "correction")} to review` : null,
  ].filter(Boolean);

  return (
    <Panel className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">Learning loop</h2>
          <p className="text-[0.8125rem] leading-5 text-ink-3">How a correction becomes a rule the bots apply.</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {knowledge ? (
            owed.length > 0 ? (
              <WhoseMove who="employee" label={owed.join(" · ")} />
            ) : (
              <WhoseMove who="done" label="Nothing is waiting on you" />
            )
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={explained}
            aria-controls={stepsId}
            onClick={() => setExplained((open) => !open)}
            iconRight={<ChevronDown className={cn("transition-transform duration-200", explained && "rotate-180")} />}
            className="-mr-2"
          >
            How it works
          </Button>
        </div>
      </div>

      <ol id={stepsId} aria-label="Learning loop steps" className="mt-4 grid grid-cols-1 gap-y-3 @xl:grid-cols-3 @xl:gap-y-6 @4xl:grid-cols-6">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          // the third step ends the first row of the three-column layout
          const rowEnd = index % 3 === 2;
          return (
            <li
              key={step.key}
              // narrow: number · name · count on one line. In rows: number · name · connector, the count under the name
              // content-start: a step stretched to the height of a taller neighbour keeps its lines at the top
              className="relative grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_auto] content-start items-center gap-x-2.5 @xl:grid-cols-[1.25rem_minmax(0,1fr)] @xl:pr-3"
            >
              {/* the rail to the next step when they stand in one column */}
              {!last ? <span aria-hidden="true" className="absolute -bottom-3 left-[9.5px] top-[1.375rem] w-px bg-line @xl:hidden" /> : null}

              <span
                className={cn(
                  "col-start-1 row-start-1 flex size-5 items-center justify-center rounded-full border text-[0.6875rem] font-medium leading-none tabular-nums",
                  step.waiting ? "border-warn-line bg-warn-soft text-warn-fg" : "border-line-2 bg-surface text-ink-3",
                )}
              >
                {index + 1}
              </span>

              <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-3">
                <h3 className="shrink-0 text-sm font-semibold leading-5 tracking-tight text-ink">{step.title}</h3>
                {/* the quiet connector to the next step when they stand in a row */}
                {!last ? (
                  <span aria-hidden="true" className={cn("hidden h-px min-w-3 flex-1 bg-line @xl:block", rowEnd && "@xl:hidden @4xl:block")} />
                ) : null}
              </div>

              <div className="col-start-3 row-start-1 justify-self-end @xl:col-start-2 @xl:row-start-2 @xl:mt-1 @xl:justify-self-start">
                {knowledge ? (
                  <p className={cn("flex items-baseline gap-1.5 whitespace-nowrap", step.waiting ? "text-warn-fg" : "text-ink-3")}>
                    <Figure
                      value={step.count}
                      format="int"
                      className={cn(
                        "ui-figure text-lg @xl:text-xl",
                        step.waiting ? "text-warn-fg" : step.count === 0 ? "text-ink-3" : "text-ink",
                      )}
                    />
                    <span className={cn("text-[0.8125rem] leading-5", step.waiting && "font-medium")}>{step.label}</span>
                  </p>
                ) : failed ? (
                  <Figure value={null} className="ui-figure text-lg @xl:text-xl" />
                ) : (
                  <Skeleton className="h-5 w-20 @xl:mt-1" />
                )}
              </div>

              {explained ? (
                <p className="col-start-2 col-end-4 row-start-2 mt-1 text-xs leading-5 text-ink-3 @xl:col-end-3 @xl:row-start-3 @xl:mt-1.5">
                  {step.line}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
