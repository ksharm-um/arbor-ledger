"use client";

/**
 * The footer: the mark and the two portals, then the small print (fictional data, not a CPA firm) beside the AI mode
 * as the API reports it. What the firm does is the Services section just above, so it is not repeated here.
 */
import Link from "next/link";
import { Marker } from "@/components/domain";
import { Logo } from "@/components/shell/Logo";
import type { MetaState } from "./model";

/** 32px tall, so each link is a comfortable target on a phone; the text sits where it did. */
const LINK = "inline-flex h-8 items-center rounded-[4px] text-[0.8125rem] text-ink-2 transition-colors hover:text-ink";

export function Footer({ state, live }: { state: MetaState; live: boolean }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8">
          <Logo />
          <nav aria-label="Portals" className="flex items-center gap-6">
            <Link href="/client" className={LINK}>
              Client portal
            </Link>
            <Link href="/employee" className={LINK}>
              Employee portal
            </Link>
          </nav>
        </div>
        <div className="flex flex-col gap-3 border-t border-line py-6 text-xs leading-5 text-ink-3 md:flex-row md:items-start md:justify-between md:gap-8">
          <ul className="flex flex-col gap-1">
            <li>Fictional data. No real money moves.</li>
            <li>Not a CPA firm: no audits, assurance or tax filing.</li>
          </ul>
          <p className="flex items-center gap-2">
            <Marker tone={live ? "emerald" : "slate"} />
            <span className="text-ink-2">
              {state.status === "ready"
                ? `AI mode: ${state.meta.ai.label}`
                : state.status === "offline"
                  ? "AI mode unknown - API offline"
                  : "Checking AI mode"}
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
