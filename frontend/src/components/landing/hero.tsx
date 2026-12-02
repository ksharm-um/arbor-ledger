"use client";

/**
 * The hero: a small label, the headline, one paragraph, the two ways in and the product preview, over the page's
 * one WebGL background. The headline blurs in once on load (React Bits BlurText); the preview rises in after it.
 */
import { CircleAlert } from "lucide-react";
import { BlurFade } from "@/components/vendor/magicui/blur-fade";
import { BlurText } from "@/components/vendor/reactbits/BlurText";
import { dateFull } from "@/lib/format";
import type { Meta, Portal } from "@/lib/types";
import { CommandPreview } from "./command-preview";
import { FALLBACK_TAGLINE } from "./copy";
import { EnterButton } from "./enter-button";
import { HeroBackground } from "./hero-background";
import type { Entering, LoginError } from "./model";

const HEADLINE = ["Seven Grok bots keep the books.", "People approve what matters."];

export function Hero({
  meta,
  entering,
  error,
  onEnter,
}: {
  meta: Meta | null;
  entering: Entering | null;
  /** a failed sign-in started from the hero */
  error: LoginError | null;
  onEnter: (portal: Portal) => void;
}) {
  const busy = (portal: Portal) => entering?.portal === portal && entering.source === "hero";
  return (
    <section aria-labelledby="hero-title" className="relative isolate">
      <HeroBackground />
      <div className="mx-auto w-full max-w-6xl px-5 pt-14 sm:px-8 sm:pt-24">
        <p className="ui-label flex items-center gap-2">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-[2px] bg-accent" />
          {meta?.tagline || FALLBACK_TAGLINE}
        </p>
        {/* one line per sentence from `sm`; on phones the two sentences run on, so the headline takes three lines, not four */}
        <h1
          id="hero-title"
          className="mt-5 max-w-[64rem] text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[3.5rem] sm:leading-[1.02] lg:text-[4rem]"
        >
          <BlurText as="span" text={HEADLINE[0]} trigger="load" delay={90} blur={8} distance={14} stepDuration={0.4} className="max-sm:inline" />{" "}
          <BlurText as="span" text={HEADLINE[1]} trigger="load" delay={90} blur={8} distance={14} stepDuration={0.4} className="max-sm:inline" />
        </h1>
        <p className="mt-6 max-w-[38rem] text-base leading-relaxed text-ink-2 sm:text-[1.0625rem]">
          Client accounting services run end to end by Grok Bot: bookkeeping, bill pay, receivables, payroll support and
          month-end close. A person signs off wherever judgment or money is involved.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <EnterButton busy={busy("employee")} disabled={entering !== null} onClick={() => onEnter("employee")}>
            Open the employee portal
          </EnterButton>
          <EnterButton variant="secondary" busy={busy("client")} disabled={entering !== null} onClick={() => onEnter("client")}>
            Open the client portal
          </EnterButton>
        </div>
        {error ? (
          <p role="alert" className="mt-4 flex max-w-[38rem] items-start gap-2 text-[0.8125rem] leading-5 text-danger-fg">
            <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {error.message}
          </p>
        ) : null}
        <p className="mt-5 text-xs leading-5 text-ink-3">
          Demo sign-in, no password. Fictional data
          {meta ? (
            <>
              , pinned to{" "}
              <time dateTime={meta.today} title="Demo date - all data is fictional and pinned to this day" className="tabular-nums">
                {dateFull(meta.today)}
              </time>
            </>
          ) : null}
          . No real money moves.
        </p>
      </div>

      <BlurFade delay={0.35} duration={0.6} offset={16} direction="up" blur="0px" className="mx-auto mt-14 w-full max-w-6xl px-5 sm:mt-20 sm:px-8">
        <CommandPreview />
      </BlurFade>
    </section>
  );
}
