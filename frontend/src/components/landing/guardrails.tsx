"use client";

/** The four guardrail classes as one ruled strip: the class tile, its name and description, and who acts under it. */
import { GUARDRAIL_TONE } from "@/components/domain";
import { WhoseMove } from "@/components/fx";
import { TONE_CLASS } from "@/components/ui";
import { GUARDRAILS } from "@/lib/bots";
import type { GuardrailClass } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GUARDRAIL_EXAMPLES, GUARDRAIL_MOVE } from "./copy";
import { LandingSection } from "./landing-section";

const CLASSES: GuardrailClass[] = ["A", "B", "C", "D"];

export function Guardrails() {
  return (
    <LandingSection
      id="guardrails"
      label="Guardrails"
      title="Four classes decide who acts"
      description="Every tool call passes one gateway. Deterministic policy picks the class from the data, and a bot can ask for a stricter class, never a looser one."
    >
      <ul className="grid gap-px overflow-hidden rounded-[var(--r-card)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {CLASSES.map((klass) => {
          const guardrail = GUARDRAILS[klass];
          const move = GUARDRAIL_MOVE[klass];
          return (
            <li key={klass} className="flex flex-col bg-surface p-5 sm:p-6">
              <span
                aria-hidden="true"
                className={cn(
                  TONE_CLASS[GUARDRAIL_TONE[klass]],
                  "inline-flex size-7 items-center justify-center rounded-[6px] border border-[color:var(--tone-border)] bg-[var(--tone-bg)] text-[0.8125rem] font-semibold text-[var(--tone-fg)]",
                )}
              >
                {klass}
              </span>
              <h3 className="mt-4 text-[0.9375rem] font-semibold text-ink">
                <span className="sr-only">Class {klass}: </span>
                {guardrail.label}
              </h3>
              <p className="mt-1.5 text-[0.8125rem] leading-5 text-ink-2">{guardrail.description}</p>
              <p className="mt-3 text-xs leading-5 text-ink-3">{GUARDRAIL_EXAMPLES[klass]}</p>
              <div className="mt-auto pt-5">
                <WhoseMove who={move.who} label={move.label} />
              </div>
            </li>
          );
        })}
      </ul>
    </LandingSection>
  );
}
