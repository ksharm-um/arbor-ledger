"use client";

import { useSyncExternalStore } from "react";

/**
 * The current location hash without the leading "#" ("" when there is none).
 *
 * Client-side navigations change the URL with history.pushState, which fires neither `hashchange` nor
 * `popstate`, so besides those events a light timer re-checks the hash (the store only re-renders when the
 * value actually differs).
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  const timer = window.setInterval(onChange, 400);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.clearInterval(timer);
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

function serverHash(): string {
  return "";
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, readHash, serverHash);
}
