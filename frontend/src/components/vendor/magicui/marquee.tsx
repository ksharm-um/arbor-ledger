/**
 * Marquee (Magic UI)
 * Source: https://magicui.design/r/marquee.json (repo magicuidesign/magicui, registry/magicui/marquee.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Keyframes renamed magicui-marquee / magicui-marquee-vertical in styles/vendor-magicui.css; the utilities are
 *   still `animate-marquee` and `animate-marquee-vertical`.
 * - Accessibility: the repeated copies (2..n) are aria-hidden so a screen reader hears the strip once, and
 *   `pauseOnHover` also pauses while keyboard focus is inside the strip.
 * - prefers-reduced-motion: handled by the global rule in app/globals.css (the strip rests at its start position).
 * - No colour changes (the component has none).
 */
import { type ComponentPropsWithoutRef } from "react"

import { cn } from "@/lib/utils"

interface MarqueeProps extends ComponentPropsWithoutRef<"div"> {
  /**
   * Optional CSS class name to apply custom styles
   */
  className?: string
  /**
   * Whether to reverse the animation direction
   * @default false
   */
  reverse?: boolean
  /**
   * Whether to pause the animation on hover
   * @default false
   */
  pauseOnHover?: boolean
  /**
   * Content to be displayed in the marquee
   */
  children: React.ReactNode
  /**
   * Whether to animate vertically instead of horizontally
   * @default false
   */
  vertical?: boolean
  /**
   * Number of times to repeat the content
   * @default 4
   */
  repeat?: number
}

export function Marquee({
  className,
  reverse = false,
  pauseOnHover = false,
  children,
  vertical = false,
  repeat = 4,
  ...props
}: MarqueeProps) {
  return (
    <div
      {...props}
      className={cn(
        "group flex gap-(--gap) overflow-hidden p-2 [--duration:40s] [--gap:1rem]",
        {
          "flex-row": !vertical,
          "flex-col": vertical,
        },
        className
      )}
    >
      {Array(repeat)
        .fill(0)
        .map((_, i) => (
          <div
            key={i}
            aria-hidden={i > 0 ? true : undefined}
            className={cn("flex shrink-0 justify-around gap-(--gap)", {
              "animate-marquee flex-row": !vertical,
              "animate-marquee-vertical flex-col": vertical,
              "group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]":
                pauseOnHover,
              "[animation-direction:reverse]": reverse,
            })}
          >
            {children}
          </div>
        ))}
    </div>
  )
}
