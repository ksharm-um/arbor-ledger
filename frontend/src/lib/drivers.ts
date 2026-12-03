/**
 * The three ways bot work can be driven, named the same everywhere in the interface (and in the backend's
 * DRIVER_LABELS). Use these instead of writing the names inline.
 */
export type DriverKey = "native" | "api" | "sim";

export const DRIVERS: Record<DriverKey, { name: string; short: string; description: string }> = {
  native: {
    name: "Grok Bot routines",
    short: "Grok Bot",
    description: "A Grok Bot routine runs the workflow, started by a webhook from the app and calling the app's tools.",
  },
  api: {
    name: "Grok API",
    short: "Grok API",
    description: "The same seven roles run as agents using the Grok API with function calling, orchestrated by the app.",
  },
  sim: {
    name: "Simulation",
    short: "Simulation",
    description: "A scripted stand-in with no model, so every button works without keys.",
  },
};

export function isDriverKey(value: string | null | undefined): value is DriverKey {
  return value === "native" || value === "api" || value === "sim";
}

/** The driver's name for any driver string the API sends; unknown values pass through. */
export function driverName(value: string | null | undefined): string {
  return isDriverKey(value) ? DRIVERS[value].name : value || "Unknown";
}
