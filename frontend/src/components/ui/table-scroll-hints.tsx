"use client";

import { useEffect } from "react";

/**
 * Marks every horizontally scrolling table wrapper (`.ui-table-wrap`) with `data-overflow="none" | "start" | "end" |
 * "both"` so the CSS in globals.css can fade the edge that has more columns behind it. Mounted once per portal by
 * PortalProvider; it covers kit `<Table>`s and the domain report tables that render the wrapper themselves.
 * The attribute is written to the DOM directly: it changes on every scroll and needs no React render.
 */
export function TableScrollHints() {
  useEffect(() => {
    const tracked = new Set<HTMLElement>();

    const update = (el: HTMLElement) => {
      const max = el.scrollWidth - el.clientWidth;
      const atStart = el.scrollLeft <= 1;
      const atEnd = el.scrollLeft >= max - 1;
      const next = max <= 1 ? "none" : atStart ? "end" : atEnd ? "start" : "both";
      if (el.dataset.overflow !== next) el.dataset.overflow = next;
    };
    const onScroll = (event: Event) => update(event.currentTarget as HTMLElement);
    const resize = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target.closest<HTMLElement>(".ui-table-wrap");
        if (el) update(el);
      }
    });

    const attach = (el: HTMLElement) => {
      if (tracked.has(el)) return;
      tracked.add(el);
      el.addEventListener("scroll", onScroll, { passive: true });
      resize.observe(el);
      if (el.firstElementChild) resize.observe(el.firstElementChild);
      update(el);
    };
    const detach = (el: HTMLElement) => {
      tracked.delete(el);
      el.removeEventListener("scroll", onScroll);
      resize.unobserve(el);
      if (el.firstElementChild) resize.unobserve(el.firstElementChild);
    };

    let frame = 0;
    const sync = () => {
      frame = 0;
      for (const el of tracked) if (!el.isConnected) detach(el);
      document.querySelectorAll<HTMLElement>(".ui-table-wrap").forEach(attach);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(sync);
    };

    sync();
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      for (const el of tracked) el.removeEventListener("scroll", onScroll);
      tracked.clear();
    };
  }, []);

  return null;
}
