"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Panel, Section } from "@/components/fx";
import { Spinner } from "@/components/ui";
import { DRIVERS } from "@/lib/drivers";
import type { IntegrationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useIntegrationSave } from "./shared";

type DriverChoice = IntegrationStatus["driver"];

/** The three drivers by their one name (`@/lib/drivers`), after Auto, which picks among them. */
const OPTIONS: { id: DriverChoice; label: string; description: string }[] = [
  { id: "auto", label: "Auto", description: `Prefer ${DRIVERS.native.name}, then the ${DRIVERS.api.name}, then the ${DRIVERS.sim.name}.` },
  { id: "native", label: DRIVERS.native.name, description: "Routines in Grok Bot, started by a webhook from the app." },
  { id: "api", label: DRIVERS.api.name, description: "The app runs the bots itself, with Grok API function calling." },
  { id: "sim", label: DRIVERS.sim.name, description: "Deterministic and offline. No model is called." },
];

const CHOICE_LABEL: Record<DriverChoice, string> = {
  auto: "Auto",
  native: DRIVERS.native.name,
  api: DRIVERS.api.name,
  sim: DRIVERS.sim.name,
};

const NEXT_KEYS = new Set(["ArrowDown", "ArrowRight"]);
const PREVIOUS_KEYS = new Set(["ArrowUp", "ArrowLeft"]);

/**
 * Which driver the firm prefers: one choice, so a radio group. Choosing saves it at once, as before. Tab reaches
 * the chosen option; the arrow keys move to the next or previous one and choose it, as radio buttons do. While a
 * choice is saving the others wait (they stay focusable, so keyboard focus is never lost). What actually runs is
 * shown just above.
 */
export function DriverPreference({ status, onSaved }: { status: IntegrationStatus; onSaved: (next: IntegrationStatus) => void }) {
  const { busy, isBusy, save } = useIntegrationSave(onSaved);
  const groupRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const fellBack = status.driver !== "auto" && status.driver !== status.effective_driver;
  /** the option Tab lands on: the chosen one (the first, should the server ever report an unknown value) */
  const tabStop = OPTIONS.some((option) => option.id === status.driver) ? status.driver : OPTIONS[0].id;

  const choose = (id: DriverChoice) => {
    if (busy || id === status.driver) return;
    void save({ driver: id }, `Driver set to ${CHOICE_LABEL[id]}`, id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    if (!NEXT_KEYS.has(key) && !PREVIOUS_KEYS.has(key) && key !== "Home" && key !== "End") return;
    event.preventDefault();
    // one save at a time: the keys work again as soon as it lands
    if (busy) return;
    const from = (event.target as HTMLElement).closest<HTMLElement>("[data-choice]")?.dataset.choice ?? status.driver;
    const index = Math.max(
      0,
      OPTIONS.findIndex((option) => option.id === from),
    );
    const last = OPTIONS.length - 1;
    const next =
      key === "Home" ? 0 : key === "End" ? last : NEXT_KEYS.has(key) ? (index + 1) % OPTIONS.length : (index - 1 + OPTIONS.length) % OPTIONS.length;
    const target = OPTIONS[next];
    groupRef.current?.querySelector<HTMLElement>(`[data-choice="${target.id}"]`)?.focus();
    choose(target.id);
  };

  return (
    <Section
      title="Driver preference"
      description="Choose which driver runs the bots. The setting applies to every new step, for every client."
    >
      <Panel padded={false} className="overflow-hidden">
        <div
          ref={groupRef}
          role="radiogroup"
          aria-label="Bot driver"
          aria-busy={busy || undefined}
          onKeyDown={onKeyDown}
          className="divide-y divide-line"
        >
          {OPTIONS.map((option) => {
            const selected = status.driver === option.id;
            const saving = isBusy(option.id);
            const waiting = busy && !saving;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-labelledby={`${baseId}-${option.id}`}
                aria-describedby={`${baseId}-${option.id}-desc`}
                aria-disabled={waiting || undefined}
                data-choice={option.id}
                // roving focus: Tab lands on the chosen option, the arrows move between them
                tabIndex={option.id === tabStop ? 0 : -1}
                onClick={() => choose(option.id)}
                className={cn(
                  "flex w-full items-start gap-3 px-4 py-3 text-left outline-offset-[-2px] transition-colors sm:px-5",
                  selected ? "bg-hover" : "hover:bg-hover",
                  waiting && "cursor-not-allowed opacity-60",
                  saving && "cursor-progress",
                )}
              >
                <span aria-hidden="true" className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  {saving ? (
                    <Spinner className="h-4 w-4 text-accent-fg" />
                  ) : (
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
                        selected ? "border-accent" : "border-line-2",
                      )}
                    >
                      {selected ? <span className="h-2 w-2 rounded-full bg-accent" /> : null}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1 @2xl:flex @2xl:items-baseline @2xl:gap-4">
                  <span id={`${baseId}-${option.id}`} className="block text-[0.8125rem] font-medium leading-5 text-ink @2xl:w-44 @2xl:shrink-0">
                    {option.label}
                  </span>
                  <span id={`${baseId}-${option.id}-desc`} className="block text-[0.8125rem] leading-5 text-ink-3">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {fellBack ? (
          <div role="alert" className="relative flex items-start gap-3 border-t border-line px-4 py-3 sm:px-5">
            <span aria-hidden="true" className="absolute inset-y-2.5 left-0 w-0.5 rounded-r-[2px] bg-warn" />
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn-fg" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-medium leading-5 text-ink">
                {CHOICE_LABEL[status.driver]} is selected, but it is not available yet
              </p>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-2">
                Work is running on <span className="font-medium text-ink">{status.effective_label}</span> so nothing stalls. Finish its
                setup below, then send a test.
              </p>
            </div>
          </div>
        ) : status.driver === "auto" ? (
          <p className="border-t border-line px-4 py-3 text-xs leading-5 text-ink-3 sm:px-5">
            Auto picks the best driver that is connected right now. It currently resolves to{" "}
            <span className="font-medium text-ink-2">{status.effective_label}</span>.
          </p>
        ) : null}
      </Panel>
    </Section>
  );
}
