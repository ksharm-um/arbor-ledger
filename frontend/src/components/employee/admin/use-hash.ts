"use client";

import { useCallback, useSyncExternalStore } from "react";

/** fired after we change the hash through the History API (which does not emit `hashchange` by itself) */
const HASH_EVENT = "arbor:hash";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener(HASH_EVENT, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(HASH_EVENT, onChange);
  };
}

function readHash(): string {
  const raw = window.location.hash.replace(/^#/, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * The URL fragment as state: `/employee/admin#audit`, `/employee/messages#CL-001`.
 * Keeps the open tab / thread across reloads and makes it linkable, without `useSearchParams`.
 * Writing goes through `history.replaceState`, which the Next.js router keeps in sync.
 */
export function useHash(): [string, (next: string) => void] {
  const hash = useSyncExternalStore(subscribe, readHash, () => "");
  const setHash = useCallback((next: string) => {
    const url = next ? `#${encodeURIComponent(next)}` : window.location.pathname + window.location.search;
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event(HASH_EVENT));
  }, []);
  return [hash, setHash];
}
