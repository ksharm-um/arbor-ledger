"use client";

import { ArrowRight, Check } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { SegmentBar, Section } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { StatusMark } from "@/components/vendor/reactbits/StatusMark";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { cn } from "@/lib/format";
import type { SetupStep } from "@/lib/types";

/**
 * Where a step's "Start" goes. Connect opens on the tab its hash names (Messages otherwise), so a step that links to
 * Connect without one lands on the tab where it is done: linked accounts for "Connect ...", meetings for "Meet ...".
 */
function startHref(step: SetupStep): string {
  const link = step.link.trim();
  if (link !== "/client/connect" && link !== "/client/connect/") return link;
  if (/^connect/i.test(step.key)) return "/client/connect#accounts";
  if (/^meet/i.test(step.key)) return "/client/connect#meetings";
  return link;
}

/**
 * Onboarding checklist. Disappears once every step is done.
 * The mark in front of a step only shows its state (a dashed ring while open, a check once done); it is not a control.
 * An open step offers "Start" (where it is done) and "Mark done", which calls the API, then refreshes the Home data and
 * the signed-in client record.
 */
export function SetupChecklist({ steps, onChanged }: { steps: SetupStep[]; onChanged: () => Promise<void> | void }) {
  const { refreshSession } = usePortal();
  const { busy, isBusy, run } = useAction();

  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  if (total === 0 || done === total) return null;

  const complete = (step: SetupStep) =>
    run(() => clientApi.completeSetupStep(step.key), {
      key: step.key,
      success: `"${step.label}" marked done`,
      onSuccess: () => {
        void onChanged();
        void refreshSession();
      },
    });

  return (
    <Section title="Finish setting up" description={`${done} of ${total} steps done`}>
      <SegmentBar total={total} value={done} label="Setup steps done" />
      <ul className="mt-3 divide-y divide-line">
        {steps.map((step) => (
          <li key={step.key} className="flex items-start gap-3 py-3">
            {/* the step's state; the words after the label carry it for screen readers */}
            <span aria-hidden="true" className={cn("mt-0.5 flex shrink-0", step.done ? null : "text-ink-4")}>
              <StatusMark status={step.done ? "done" : "pending"} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-sm leading-5",
                  step.done ? "text-ink-3 line-through decoration-ink-4" : "font-medium text-ink",
                )}
              >
                {step.label}
                <span className="sr-only">{step.done ? " (done)" : " (not done yet)"}</span>
              </p>
              {step.done ? null : (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {step.link ? (
                    <LinkButton
                      href={startHref(step)}
                      size="sm"
                      variant="secondary"
                      iconRight={<ArrowRight />}
                      aria-label={`Start: ${step.label}`}
                    >
                      Start
                    </LinkButton>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Check />}
                    loading={isBusy(step.key)}
                    disabled={busy}
                    aria-label={`Mark done: ${step.label}`}
                    onClick={() => void complete(step)}
                  >
                    Mark done
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
