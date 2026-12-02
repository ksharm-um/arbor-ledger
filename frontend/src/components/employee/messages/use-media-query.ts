"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind's `lg`: from here the thread list and the open thread sit side by side. */
export const BOTH_PANES = "(min-width: 64rem)";
/** Tailwind's `sm`: below it the page is a phone layout. */
export const NOT_PHONE = "(min-width: 40rem)";

/**
 * Whether a media query matches, kept in sync as the window resizes. `serverValue` is what the server render and
 * hydration assume (the messages page renders its skeleton then, so either value is safe).
 */
export function useMediaQuery(query: string, serverValue = true): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}
