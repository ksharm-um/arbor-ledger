"use client";

/*
 * Helpers this page used to import from components/employee/workforce/util.ts. They are copied here unchanged so the
 * Knowledge page keeps working whatever happens to the AI Workforce folder.
 */
import { useEffect, useRef } from "react";

/** 42 -> "42s" · 95 -> "1m 35s" · 4000 -> "1h 7m" · null -> "—" */
export function formatSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  if (seconds > 0 && seconds < 1) return "<1s";
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  if (total < 3600) {
    const rest = total % 60;
    return rest ? `${Math.floor(total / 60)}m ${rest}s` : `${Math.floor(total / 60)}m`;
  }
  const minutes = Math.round((total % 3600) / 60);
  return minutes ? `${Math.floor(total / 3600)}h ${minutes}m` : `${Math.floor(total / 3600)}h`;
}

/**
 * Calls `apply` with the URL hash (without "#") once the page has mounted and whenever the hash changes,
 * so links such as /employee/knowledge#rules or /employee/knowledge#RULE-003 open the right panel.
 */
export function useHashTarget(apply: (hash: string) => void): void {
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  useEffect(() => {
    const read = () => {
      let hash = window.location.hash.replace(/^#/, "");
      try {
        hash = decodeURIComponent(hash);
      } catch {
        /* keep the raw hash */
      }
      if (hash) applyRef.current(hash);
    };
    // next frame: the router has written the new URL by then
    const frame = window.requestAnimationFrame(read);
    window.addEventListener("hashchange", read);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", read);
    };
  }, []);
}

/** Records the open tab in the URL hash (no navigation, no scroll) so a reload or a shared link restores it. */
export function writeHash(value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const url = `${window.location.pathname}${window.location.search}${value ? `#${encodeURIComponent(value)}` : ""}`;
    // null state: Next.js keeps its own router state and syncs the new URL
    window.history.replaceState(null, "", url);
  } catch {
    /* the hash is a convenience only */
  }
}
