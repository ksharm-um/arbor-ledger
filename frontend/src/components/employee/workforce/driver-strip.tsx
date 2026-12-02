"use client";

import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { StatusText } from "@/components/domain";
import { LinkButton } from "@/components/ui";
import { cn } from "@/lib/format";
import { DRIVERS as NAMES } from "@/lib/drivers";
import type { AiMode, Driver } from "@/lib/types";

/**
 * The three drivers by their one name (`@/lib/drivers`), as Firm admin names them, so a driver reads the same on both
 * pages. `how` is a one-line explanation, kept as the item's tooltip; the full story is in Firm admin.
 */
const DRIVERS: { driver: Driver; name: string; how: string }[] = [
  {
    driver: "native",
    name: NAMES.native.name,
    how: "A webhook wakes the routine in Grok Bot; the bot reads its brief and calls the tools in this app.",
  },
  {
    driver: "api",
    name: NAMES.api.name,
    how: "The app runs each bot itself: its template is the prompt and the tool registry the function list.",
  },
  {
    driver: "sim",
    name: NAMES.sim.name,
    how: "No model is called. Scripted bots make the same tool calls through the same guardrails.",
  },
];

/**
 * What each driver is doing now, in Firm admin's words: In use, Fallback (catches a step the driver in use cannot
 * finish), Ready, or Not set up. Routines are ready once a routine URL is saved, the API once a key is saved.
 */
function driverState(driver: Driver, ai: AiMode): { word: string; inUse: boolean } {
  if (driver === ai.driver) return { word: "In use", inUse: true };
  const fallback =
    (ai.driver === "native" && driver === (ai.grok_api ? "api" : "sim")) || (ai.driver === "api" && driver === "sim");
  if (fallback) return { word: "Fallback", inUse: false };
  const ready = driver === "native" ? ai.native_bot : driver === "api" ? ai.grok_api : true;
  return { word: ready ? "Ready" : "Not set up", inUse: false };
}

/**
 * The driver as a compact three-part read-out: the three ways a task record can be driven, the one in use marked.
 * It is not a control: the driver is changed in Firm admin, through the link beside it.
 */
export function DriverStrip({ ai, className }: { ai: AiMode; className?: string }) {
  const labelId = useId();
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-1", className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
        <p id={labelId} className="ui-label leading-5">
          Driver
        </p>
        <ol aria-labelledby={labelId} className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
          {DRIVERS.map((info) => {
            const state = driverState(info.driver, ai);
            return (
              <li
                key={info.driver}
                aria-current={state.inUse ? "true" : undefined}
                title={info.how}
                className="inline-flex min-w-0 items-center gap-2 text-[0.8125rem] leading-5"
              >
                <span className={state.inUse ? "font-medium text-ink" : "text-ink-2"}>{info.name}</span>
                {info.driver === "api" && ai.grok_api && ai.model ? (
                  <span className="font-mono text-[0.6875rem] text-ink-3">{ai.model}</span>
                ) : null}
                <StatusText
                  tone={state.inUse ? "teal" : "slate"}
                  className={cn("text-xs", state.inUse ? "font-medium text-accent-fg" : "text-ink-3")}
                >
                  {state.word}
                </StatusText>
              </li>
            );
          })}
        </ol>
      </div>
      <LinkButton href="/employee/admin" variant="ghost" size="sm" iconRight={<ArrowRight />} className="-mx-2.5">
        Change driver
      </LinkButton>
    </div>
  );
}
