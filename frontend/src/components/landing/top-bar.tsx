"use client";

/** The landing page's top bar: mark and name on the left, the two portals and the API / AI mode on the right. */
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { RotateCcw, WifiOff } from "lucide-react";
import { Marker } from "@/components/domain";
import { Rule } from "@/components/fx";
import { AnimatedBackground } from "@/components/vendor/registry/animated-background";
import { Logo } from "@/components/shell/Logo";
import { Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { MetaState } from "./model";

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** True once the window has scrolled past the top, so the bar can draw its hairline (false on the server). */
function useScrolled(): boolean {
  return useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 8,
    () => false,
  );
}

/**
 * Where the API stands: the AI mode once meta has loaded, "Connecting" while it loads, and a retry button while it
 * cannot be reached (the page also retries by itself every 5 s).
 */
export function ApiStatus({ state, live, onRetry }: { state: MetaState; live: boolean; onRetry: () => void }) {
  if (state.status === "ready") {
    return (
      <span
        title={`AI mode: ${state.meta.ai.label}`}
        className="inline-flex min-w-0 max-w-[20rem] items-center gap-1.5 text-[0.8125rem] leading-5 text-ink-2"
      >
        <Marker tone={live ? "emerald" : "slate"} />
        <span className="hidden shrink-0 text-ink-3 sm:inline">AI mode</span>
        <span className="truncate">{state.meta.ai.label}</span>
      </span>
    );
  }
  if (state.status === "offline") {
    return (
      <button
        type="button"
        onClick={onRetry}
        title="Cannot reach the Arbor Ledger API. Click to retry now."
        className="inline-flex h-7 min-w-0 items-center gap-1.5 rounded-[var(--r-ctl)] border border-danger-line bg-danger-soft px-2.5 text-xs font-medium text-danger-fg transition-colors hover:border-danger"
      >
        <WifiOff className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="truncate">API offline - start the backend</span>
        <RotateCcw className="size-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] leading-5 text-ink-3">
      <Spinner className="size-3.5" />
      Connecting
    </span>
  );
}

const NAV_LINK =
  "rounded-[var(--r-ctl)] px-2.5 py-1.5 text-[0.8125rem] font-medium text-ink-2 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function TopBar({ state, live, onRetry }: { state: MetaState; live: boolean; onRetry: () => void }) {
  const scrolled = useScrolled();
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-canvas/80 backdrop-blur-md transition-colors duration-200",
        scrolled ? "border-line" : "border-transparent",
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-8">
        <Logo className="shrink-0" />
        <nav aria-label="Portals" className="ml-auto hidden items-center gap-0.5 md:flex">
          <AnimatedBackground enableHover className="rounded-[var(--r-ctl)] bg-hover" transition={{ duration: 0.22 }}>
            <Link href="/client" data-id="client" className={NAV_LINK}>Client portal</Link>
            <Link href="/employee" data-id="employee" className={NAV_LINK}>Employee portal</Link>
          </AnimatedBackground>
        </nav>
        <Rule vertical className="hidden h-4 self-center md:block" />
        <div className="ml-auto flex min-w-0 justify-end md:ml-1">
          <ApiStatus state={state} live={live} onRetry={onRetry} />
        </div>
      </div>
    </header>
  );
}
