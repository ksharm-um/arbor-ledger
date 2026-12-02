"use client";

/*
 * Local helper for the vendored components in this folder. Not vendored code.
 *
 * motion's own useReducedMotion() reads the media query during the first client render, so a visitor who prefers
 * reduced motion gets different markup from what the server sent whenever a component branches on it (React
 * reports a hydration mismatch). This hook answers `false` on the server and while hydrating, then the real value.
 * It also follows the setting when it changes.
 */
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
