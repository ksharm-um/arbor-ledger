"use client";

/**
 * How it works: the two workflows as BotFlow diagrams (switched with a segmented control), each stopped at its human
 * gate, beside a terminal that plays one Grok Bot run: webhook, brief, tool calls, the wait for a person, and the
 * webhook that resumes it. Switching the workflow replays the log.
 */
import { useMemo, useState } from "react";
import { Marker } from "@/components/domain";
import { BotFlow, WORKFLOW_BLUEPRINTS, type FlowNode } from "@/components/fx";
import { AnimatedSpan, Terminal, TypingAnimation } from "@/components/vendor/magicui/terminal";
import { SegmentedChoice } from "@/components/vendor/uiverse";
import type { AiMode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FLOWS, type FlowCopy, type FlowKey, type LogTone } from "./copy";
import { LandingSection } from "./landing-section";

/** `dim` (the GET / POST verbs) is ink-3, not ink-4: ink-4 is the disabled ink and fails AA on the terminal. */
const LOG_TONE: Record<LogTone, string> = {
  dim: "text-ink-3",
  quiet: "text-ink-3",
  act: "text-accent-fg",
  warn: "text-warn-fg",
  info: "text-info-fg",
};

/** The blueprint walked to its human gate: earlier steps done, the gate waiting on its person, the rest ahead. */
function toGate(nodes: FlowNode[], gate: FlowCopy["gate"]): FlowNode[] {
  const at = nodes.findIndex((node) => node.id === gate.step);
  return nodes.map((node, index) =>
    index < at
      ? { ...node, status: "done" }
      : index === at
        ? { ...node, status: "waiting", waitsOn: gate.waitsOn }
        : { ...node, status: "pending" },
  );
}

function RunLog({ flow, ai }: { flow: FlowCopy; ai: AiMode | null }) {
  return (
    <figure className="relative min-w-0">
      <div aria-hidden="true">
        <Terminal key={flow.key} className="h-[21rem] max-h-none w-full max-w-none">
          {flow.log.map((line, index) =>
            line.typed ? (
              <TypingAnimation key={index} duration={26} className="min-h-5 text-xs leading-5 tracking-normal text-ink">
                {line.typed}
              </TypingAnimation>
            ) : (
              <AnimatedSpan key={index} className="block text-xs leading-5 tracking-normal text-ink-2">
                <span>
                  {(line.parts ?? []).map((part, at) => (
                    <span key={at} className={part.tone ? LOG_TONE[part.tone] : undefined}>
                      {part.text}
                    </span>
                  ))}
                </span>
              </AnimatedSpan>
            ),
          )}
        </Terminal>
      </div>
      {/* the window title, drawn over the terminal's own title bar */}
      <span className="pointer-events-none absolute right-4 top-3 font-mono text-[0.6875rem] leading-4 text-ink-3">
        {flow.routine}
      </span>
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
        <span>An illustrative run of this workflow.</span>
        <ol className="sr-only">
          {flow.log.map((line, index) => (
            <li key={index}>{line.typed ?? line.parts?.map((part) => part.text).join("")}</li>
          ))}
        </ol>
        {ai ? (
          <span className="inline-flex items-center gap-1.5">
            <Marker tone={ai.driver === "sim" ? "slate" : "emerald"} />
            This demo runs: {ai.label}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function HowItWorks({ ai }: { ai: AiMode | null }) {
  const [key, setKey] = useState<FlowKey>("ap_invoice");
  const flow = FLOWS[key];
  const nodes = useMemo(() => toGate(WORKFLOW_BLUEPRINTS[flow.key], flow.gate), [flow]);
  return (
    <LandingSection
      id="how-it-works"
      label="How it works"
      title="From an invoice to a payment. From a month to a close."
      description="Choose a workflow to see the steps, who reviews the work, and what happens after they approve."
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <SegmentedChoice<FlowKey>
              label="Workflow"
              value={key}
              onChange={setKey}
              options={[
                { value: "ap_invoice", label: FLOWS.ap_invoice.title },
                { value: "month_end_close", label: FLOWS.month_end_close.title },
              ]}
            />
            {/* Both triggers share one grid cell, so the line always has the width of the longer one: switching the
                workflow never moves it from beside the switch to the line below. Only the current one shows (and is read). */}
            <p className="grid text-xs leading-5 text-ink-3 sm:whitespace-nowrap">
              {Object.values(FLOWS).map((item) => (
                <span
                  key={item.key}
                  aria-hidden={item.key === flow.key ? undefined : true}
                  className={cn("col-start-1 row-start-1", item.key !== flow.key && "invisible")}
                >
                  {item.trigger}
                </span>
              ))}
            </p>
          </div>
          <ol className="mt-7 grid gap-3 text-sm leading-5 text-ink-2 sm:grid-cols-3">
            {flow.steps.map((step, index) => (
              <li key={step} className="flex items-baseline gap-2 border-t border-line pt-3">
                <span className="font-mono text-xs text-accent-fg" aria-hidden="true">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
          <BotFlow key={flow.key} nodes={nodes} label={`${flow.title} steps`} className="mt-8" />
          <p className="mt-8 max-w-xl text-[0.8125rem] leading-6 text-ink-3">
            Solid connectors are steps already done, dashed ones are still ahead, and the light runs into the step the work
            is waiting on. Each human gate carries its guardrail class.
          </p>
        </div>
        <RunLog flow={flow} ai={ai} />
      </div>
    </LandingSection>
  );
}
