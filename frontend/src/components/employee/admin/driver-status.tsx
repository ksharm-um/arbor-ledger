"use client";

import { Fragment } from "react";
import { StatusText } from "@/components/domain";
import { Panel } from "@/components/fx";
import { DRIVERS } from "@/lib/drivers";
import type { Driver, IntegrationStatus, RoutineConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { routineName } from "./shared";

type Preference = IntegrationStatus["driver"];

/**
 * The three drivers by their one name (`@/lib/drivers`), as the Driver preference list and AI Workforce name them, so
 * one driver never reads as two different things on the page.
 */
const NAME: Record<Driver, string> = { native: DRIVERS.native.name, api: DRIVERS.api.name, sim: DRIVERS.sim.name };

const PARTS: { id: Driver; name: string; text: string }[] = [
  {
    id: "native",
    name: NAME.native,
    text: "A webhook wakes a routine in Grok Bot. The bot reads its brief and calls the tools here.",
  },
  {
    id: "api",
    name: NAME.api,
    text: "The app runs each bot itself: its template is the prompt, the tool registry the function list.",
  },
  {
    id: "sim",
    name: NAME.sim,
    text: "No model is called. Scripted bots make the same tool calls through the same guardrails.",
  },
];
const IN_SENTENCE: Record<Driver, string> = { native: "a Grok Bot routine", api: `the ${NAME.api}`, sim: `the ${NAME.sim}` };

/**
 * The driver one workflow type resolves to, read the way the control plane reads it: native needs that routine's
 * URL, the API needs a key, and anything missing falls through to the next one.
 */
export function routineDriver(preference: Preference, routine: RoutineConfig, apiReady: boolean): Driver {
  const nativeReady = routine.webhook_url_set;
  if (preference === "native") return nativeReady ? "native" : apiReady ? "api" : "sim";
  if (preference === "api") return apiReady ? "api" : "sim";
  if (preference === "sim") return "sim";
  return nativeReady ? "native" : apiReady ? "api" : "sim";
}

/** The truth in words: why the bots run where they run, and what catches them if that driver stalls. */
function explain(status: IntegrationStatus): { reason: string; how: string; fallback: string | null } {
  const preference = status.driver;
  const effective = status.effective_driver;
  const apiReady = status.xai.configured;
  const routines = status.grokbot.routines;
  const total = routines.length;
  const connected = routines.filter((r) => r.webhook_url_set).length;
  const routinesText =
    connected === total
      ? total === 2
        ? "both routines are connected"
        : "every routine is connected"
      : `${connected} of ${total} routines ${connected === 1 ? "is" : "are"} connected`;

  if (effective === "native") {
    return {
      reason:
        preference === "native"
          ? `The preference is Grok Bot routines, and ${routinesText}.`
          : `Auto prefers Grok Bot routines, and ${routinesText}.`,
      how: "Arbor Ledger posts each step to the routine's webhook; the bot reads its brief and calls the tools in this app.",
      fallback: `If Grok Bot does not act within ${status.grokbot.native_timeout_seconds} seconds, or its webhook fails, the in-app runner takes the step over on ${apiReady ? IN_SENTENCE.api : IN_SENTENCE.sim}.`,
    };
  }
  if (effective === "api") {
    return {
      reason:
        preference === "api"
          ? "The preference is the Grok API, and an API key is saved."
          : preference === "native"
            ? "The preference is Grok Bot routines, but no routine URL is saved yet, so the app runs the bots itself on the Grok API."
            : "Auto prefers Grok Bot routines, but no routine URL is saved, so the app runs the bots itself on the Grok API.",
      how: `Each bot's template is the system prompt and the tool registry is the function list, on ${status.xai.model}.`,
      fallback: "If a Grok API call fails, that step falls back to the Simulation, so work never stalls.",
    };
  }
  return {
    reason:
      preference === "sim"
        ? `The preference is Simulation, so no model is called${apiReady || connected > 0 ? ", even with a key or a routine saved" : ""}.`
        : preference === "api"
          ? "The preference is the Grok API, but no API key is saved, so the bots run on the Simulation."
          : preference === "native"
            ? "The preference is Grok Bot routines, but no routine URL or API key is saved, so the bots run on the Simulation."
            : "Auto prefers Grok Bot routines, then the Grok API, but neither is set up yet, so the bots run on the Simulation.",
    how: "Scripted bots make the same tool calls through the same guardrails, so the demo runs anywhere.",
    fallback: null,
  };
}

/** What each of the three parts is doing right now: in use, catching failures, set up, or not set up. */
function partState(part: Driver, status: IntegrationStatus): { word: string; tone: "teal" | "slate"; ready: boolean } {
  const effective = status.effective_driver;
  const apiReady = status.xai.configured;
  const ready = part === "native" ? status.grokbot.routines.some((r) => r.webhook_url_set) : part === "api" ? apiReady : true;
  if (part === effective) return { word: "In use", tone: "teal", ready };
  const fallback =
    (effective === "native" && part === (apiReady ? "api" : "sim")) || (effective === "api" && part === "sim");
  if (fallback) return { word: "Fallback", tone: "slate", ready };
  return { word: ready ? "Ready" : "Not set up", tone: "slate", ready };
}

function readiness(part: Driver, status: IntegrationStatus) {
  if (part === "native") {
    const routines = status.grokbot.routines;
    const connected = routines.filter((r) => r.webhook_url_set).length;
    return routines.length === 0 ? "No routines defined" : `${connected} of ${routines.length} routines connected`;
  }
  if (part === "api") {
    return status.xai.configured ? (
      <>
        API key saved · <span className="font-mono tracking-[-0.01em]">{status.xai.model}</span>
      </>
    ) : (
      "No API key saved"
    );
  }
  return "Always available";
}

/**
 * The top of Integrations: which of the three drivers is actually running bot work, said in words, with the reason
 * and the fallback, and a three-part strip showing the state of each driver.
 */
export function DriverStatus({ status }: { status: IntegrationStatus }) {
  const effective = status.effective_driver;
  const story = explain(status);
  const apiReady = status.xai.configured;
  const perRoutine = status.grokbot.routines.map((routine) => ({
    routine,
    name: routineName(routine).name,
    driver: routineDriver(status.driver, routine, apiReady),
  }));
  const mixed = perRoutine.some((r) => r.driver !== effective);

  return (
    <Panel padded={false} aria-labelledby="driver-status-title">
      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <h2 id="driver-status-title">
          <span className="ui-label block">Running bot work now</span>
          <span className="mt-1.5 block text-xl font-semibold leading-7 tracking-[-0.02em] text-ink">{NAME[effective]}</span>
        </h2>
        <p className="mt-1.5 max-w-3xl text-[0.9375rem] leading-relaxed text-ink-2">
          {story.reason} {story.how}
          {story.fallback ? <span className="text-ink-3"> {story.fallback}</span> : null}
        </p>
        {perRoutine.length > 0 ? (
          mixed ? (
            <dl
              className="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 text-[0.8125rem] leading-5"
              aria-label="Driver per workflow"
            >
              {perRoutine.map(({ routine, name, driver }) => (
                <Fragment key={routine.key}>
                  <dt className="font-medium text-ink">{name}</dt>
                  <dd className="min-w-0 text-ink-3">
                    runs on {IN_SENTENCE[driver]}
                    {driver === "native" && routine.webhook_host ? (
                      <>
                        {" "}
                        at <span className="font-mono text-xs tracking-[-0.01em] text-ink-2">{routine.webhook_host}</span>
                      </>
                    ) : null}
                    {driver !== "native" && status.driver !== "sim" && status.driver !== "api" ? ", because its routine is not connected" : ""}.
                  </dd>
                </Fragment>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-[0.8125rem] leading-5 text-ink-3">
              {perRoutine.length === 1 ? (
                <>
                  <span className="text-ink-2">{perRoutine[0].name}</span> runs this way.
                </>
              ) : (
                <>
                  {perRoutine.map(({ routine, name }, i) => (
                    <span key={routine.key}>
                      {i > 0 ? (i === perRoutine.length - 1 ? " and " : ", ") : null}
                      <span className="text-ink-2">{name}</span>
                    </span>
                  ))}{" "}
                  both run this way.
                </>
              )}
            </p>
          )
        ) : null}
      </div>

      <ol aria-label="Bot drivers" className="grid divide-y divide-line border-t border-line @xl:grid-cols-3 @xl:divide-x @xl:divide-y-0">
        {PARTS.map((part) => {
          const state = partState(part.id, status);
          const active = part.id === effective;
          return (
            <li key={part.id} aria-current={active ? "true" : undefined} className="relative min-w-0 px-4 py-3.5 sm:px-5">
              {active ? <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-accent" /> : null}
              {/* the name is never cut: when both do not fit, the state word wraps under it */}
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <p className={cn("min-w-0 text-[0.8125rem] font-medium leading-5", active ? "text-ink" : "text-ink-2")}>{part.name}</p>
                <StatusText tone={state.tone} className={cn("shrink-0 text-xs", active ? "font-medium text-accent-fg" : "text-ink-3")}>
                  {state.word}
                </StatusText>
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-3">{part.text}</p>
              <p className={cn("mt-2 text-xs leading-5", state.ready ? "text-ink-2" : "text-ink-3")}>{readiness(part.id, status)}</p>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
