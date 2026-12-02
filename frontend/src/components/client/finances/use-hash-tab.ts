"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

/** fired after we rewrite the hash ourselves (history.replaceState does not emit "hashchange") */
const HASH_EVENT = "arbor:hash-tab";

/**
 * A tiny external store over `location.hash`.
 * Its snapshot is `null` until React has subscribed, i.e. until the first commit: during a client-side
 * navigation the page renders before the router has pushed the new URL, so the hash read while rendering
 * would still belong to the previous page.
 */
function createHashStore() {
  let live = false;
  return {
    subscribe(onChange: () => void): () => void {
      live = true;
      window.addEventListener("hashchange", onChange);
      window.addEventListener("popstate", onChange);
      window.addEventListener(HASH_EVENT, onChange);
      // re-check once right after subscribing, whatever order React runs its own store checks in
      queueMicrotask(onChange);
      return () => {
        window.removeEventListener("hashchange", onChange);
        window.removeEventListener("popstate", onChange);
        window.removeEventListener(HASH_EVENT, onChange);
      };
    },
    getSnapshot(): string | null {
      return live ? window.location.hash : null;
    },
  };
}

const serverSnapshot = (): string | null => null;

function parse<T extends string>(hash: string | null, ids: readonly T[]): T | null {
  if (!hash) return null;
  let raw = hash.replace(/^#/, "");
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* keep the raw value */
  }
  return (ids as readonly string[]).includes(raw) ? (raw as T) : null;
}

/**
 * Tab state mirrored in `location.hash`, so "/client/finances#ar" deep-links to a tab, a reload keeps it and
 * Back / Forward work - without useSearchParams.
 *
 * Returns `[tab, setTab, ready]`. `ready` is false for the very first render only (see createHashStore);
 * hold the first data request until it is true so a deep link never loads the default tab first.
 */
export function useHashTab<T extends string>(ids: readonly T[], fallback: T): [T, (id: T) => void, boolean] {
  const [store] = useState(createHashStore);
  const hash = useSyncExternalStore(store.subscribe, store.getSnapshot, serverSnapshot);
  // the last tab picked by hand, remembered with the hash it was picked under: it still wins if the URL
  // could not be rewritten, and it yields as soon as the hash changes again (Back, a link, a deep link)
  const [manual, setManual] = useState<{ id: T; hash: string } | null>(null);

  const setTab = useCallback((id: T) => {
    try {
      window.history.replaceState(null, "", `#${encodeURIComponent(id)}`);
    } catch {
      /* the tab still switches; only the URL is not updated */
    }
    setManual({ id, hash: window.location.hash });
    window.dispatchEvent(new Event(HASH_EVENT));
  }, []);

  const tab = manual && manual.hash === hash ? manual.id : (parse(hash, ids) ?? fallback);
  return [tab, setTab, hash !== null];
}
