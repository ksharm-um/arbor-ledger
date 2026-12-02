"use client";

import { useCallback, useSyncExternalStore } from "react";

/** The six Connect tabs. The id doubles as the URL hash, so `/client/connect#billing` opens Billing. */
export const CONNECT_TABS = [
  { id: "messages", label: "Messages" },
  { id: "meetings", label: "Meetings" },
  { id: "changes", label: "Business changes" },
  { id: "billing", label: "Billing" },
  { id: "accounts", label: "Connected accounts" },
  { id: "team", label: "Your team" },
] as const;

export type ConnectTabId = (typeof CONNECT_TABS)[number]["id"];

const DEFAULT_TAB: ConnectTabId = "messages";

/** Friendly spellings other pages may link with. */
const ALIASES: Record<string, ConnectTabId> = {
  message: "messages",
  meeting: "meetings",
  calls: "meetings",
  "business-changes": "changes",
  business_changes: "changes",
  invoices: "billing",
  connections: "accounts",
  "connected-accounts": "accounts",
  controller: "team",
};

function parseHash(hash: string): ConnectTabId {
  const raw = hash.replace(/^#/, "").trim().toLowerCase();
  const known = CONNECT_TABS.find((tab) => tab.id === raw);
  if (known) return known.id;
  return ALIASES[raw] ?? DEFAULT_TAB;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  return window.location.hash;
}

function readServerHash(): string {
  return "";
}

/**
 * The active tab lives in `location.hash`: it survives a reload, can be linked to from other pages, and needs no
 * search-params hook. Switching tabs replaces the history entry, so Back still leaves the page in one step.
 */
export function useConnectTab(): [ConnectTabId, (id: ConnectTabId) => void] {
  const hash = useSyncExternalStore(subscribe, readHash, readServerHash);
  const setTab = useCallback((id: ConnectTabId) => {
    if (parseHash(window.location.hash) === id && window.location.hash) return;
    window.history.replaceState(null, "", `#${id}`);
    // replaceState does not fire hashchange by itself
    window.dispatchEvent(new Event("hashchange"));
  }, []);
  return [parseHash(hash), setTab];
}

/** "Jordan Reyes" -> "Jordan" (skips a leading "Dr."). */
export function firstName(name: string | null | undefined): string {
  const parts = (name ?? "").replace(/^Dr\.?\s+/i, "").trim().split(/\s+/);
  return parts[0] || "your controller";
}
