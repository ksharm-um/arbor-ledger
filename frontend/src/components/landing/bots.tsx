"use client";

/**
 * The seven bots as a ruled roster (number tile, name and role, what it does, its scoped tools), then a quiet
 * marquee of the kinds of work they handle (Magic UI Marquee; it pauses on hover and stands still with reduced motion).
 */
import { BotAvatar } from "@/components/domain";
import { Marquee } from "@/components/vendor/magicui/marquee";
import { BOTS, BOT_ORDER } from "@/lib/bots";
import { BOT_COPY, WORK_HANDLED } from "./copy";
import { LandingSection } from "./landing-section";

export function Bots() {
  return (
    <LandingSection
      id="bots"
      label="The bots"
      title="Seven roles run by Grok Bot"
      description="Every bot runs from its own template with a scoped set of tools. The bot that prepares a payment cannot approve it, and the Controller Bot verifies but never approves."
    >
      <ol aria-label="The seven bots" className="divide-y divide-line border-y border-line">
        {BOT_ORDER.map((id) => {
          const bot = BOTS[id];
          const copy = BOT_COPY[id];
          return (
            <li
              key={id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 py-4 md:grid-cols-[auto_minmax(0,13rem)_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,13rem)_minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-x-6"
            >
              <span aria-hidden="true" className="row-span-3 md:row-span-2 lg:row-span-1">
                <BotAvatar bot={id} size="md" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-5 text-ink">{bot.name}</p>
                <p className="text-xs leading-4 text-ink-3">{bot.role}</p>
              </div>
              <p className="col-start-2 text-[0.8125rem] leading-5 text-ink-2 md:col-start-3">{copy.does}</p>
              <div className="col-start-2 md:col-start-3 lg:col-start-4">
                <span className="sr-only">Scoped tools:</span>
                <ul className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[0.71875rem] leading-5 text-ink-3">
                  {copy.tools.map((tool) => (
                    <li key={tool}>{tool}</li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-14">
        <p className="ui-label">The work they handle</p>
        <Marquee
          pauseOnHover
          repeat={3}
          role="list"
          aria-label="The work the bots handle"
          className="mt-4 px-0 py-1 [--duration:70s] [--gap:2.5rem] [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
        >
          {WORK_HANDLED.map((item) => (
            <span key={item} role="listitem" className="flex items-center gap-2.5 whitespace-nowrap text-[0.9375rem] text-ink-2">
              <span aria-hidden="true" className="size-1 rounded-[1px] bg-ink-4" />
              {item}
            </span>
          ))}
        </Marquee>
      </div>
    </LandingSection>
  );
}
