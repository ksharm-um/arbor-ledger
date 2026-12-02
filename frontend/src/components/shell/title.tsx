"use client";

/**
 * Browser tab titles. Every portal route is titled "{page} · Arbor Ledger" (WCAG 2.4.2), so tabs can be told apart.
 * PortalProvider titles each route from its navigation destination ("AI Workforce", "WF-2017 · Workflows"); a page can
 * name itself more precisely with `usePageTitle`, e.g. `usePageTitle(client.name)` on Client 360, and the portal 404
 * says "Page not found".
 */
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Portal } from "@/lib/types";
import { CLIENT_DESTINATIONS, EMPLOYEE_DESTINATIONS } from "./nav";

export const SITE_NAME = "Arbor Ledger";
const SEPARATOR = " · ";

const PORTAL_NAME: Record<Portal, string> = { client: "Client portal", employee: "Employee portal" };

/** documentTitle("AI Workforce") is "AI Workforce · Arbor Ledger"; empty parts are skipped. */
export function documentTitle(...parts: (string | null | undefined)[]): string {
  return [...parts.filter((part): part is string => !!part && part.trim().length > 0), SITE_NAME].join(SEPARATOR);
}

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * The title of a portal route: its destination ("Workflows"), led by the record for a nested route ("WF-2017 ·
 * Workflows"). An address that matches no destination gets the portal's name (its 404 then names itself).
 */
export function routeTitle(portal: Portal, pathname: string): string {
  const destinations = portal === "client" ? CLIENT_DESTINATIONS : EMPLOYEE_DESTINATIONS;
  const path = pathname.replace(/\/+$/, "") || "/";
  const match = destinations
    .filter((item) => (item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!match) return PORTAL_NAME[portal];
  const rest = path.slice(match.href.length).split("/").filter(Boolean);
  return rest.length ? `${decode(rest[rest.length - 1])}${SEPARATOR}${match.label}` : match.label;
}

interface Override {
  id: string;
  title: string;
}

type SetOverride = (update: (current: Override | null) => Override | null) => void;

const PageTitleContext = createContext<SetOverride | null>(null);

/**
 * Names the current page in the browser tab ("{title} · Arbor Ledger") while the calling component is mounted, in
 * place of the title the portal derives from the address. Only inside a portal; elsewhere titles come from metadata.
 */
export function usePageTitle(title: string | null | undefined): void {
  const setOverride = useContext(PageTitleContext);
  const id = useId();
  const text = title?.trim() || null;
  useEffect(() => {
    if (!text || !setOverride) return;
    setOverride(() => ({ id, title: text }));
    // only clear it if no other page has named itself since
    return () => setOverride((current) => (current?.id === id ? null : current));
  }, [setOverride, id, text]);
}

/**
 * Keeps the tab on "{page title or route title} · Arbor Ledger". Mounted once per portal by PortalProvider.
 *
 * Next.js renders the root layout's metadata <title> and writes it again after hydration and on every navigation, so
 * assigning document.title does not stick. The portal owns a <title> element of its own instead, kept first in <head>
 * (the document's title is its first <title> element), and removes it when the portal unmounts, which leaves the
 * metadata title in charge again on the landing page.
 */
export function PageTitleProvider({ title, children }: { title: string; children: ReactNode }) {
  const [override, setOverride] = useState<Override | null>(null);
  const full = documentTitle(override?.title ?? title);
  const elementRef = useRef<HTMLTitleElement | null>(null);
  const fullRef = useRef(full);

  useEffect(() => {
    fullRef.current = full;
    if (elementRef.current && elementRef.current.textContent !== full) elementRef.current.textContent = full;
  }, [full]);

  useEffect(() => {
    const own = document.createElement("title");
    own.setAttribute("data-portal-title", "");
    own.textContent = fullRef.current;
    document.head.prepend(own);
    elementRef.current = own;
    // Keep it the first <title>, and keep its text: the router assigns document.title (which writes into the first
    // <title>, this one) after hydration and on navigation.
    const observer = new MutationObserver(() => {
      if (document.head.querySelector("title") !== own) document.head.prepend(own);
      if (own.textContent !== fullRef.current) own.textContent = fullRef.current;
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      own.remove();
      elementRef.current = null;
    };
  }, []);

  return <PageTitleContext.Provider value={setOverride}>{children}</PageTitleContext.Provider>;
}
