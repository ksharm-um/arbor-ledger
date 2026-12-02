/**
 * Border Beam (Magic UI)
 * Source: https://magicui.design/r/border-beam.json (repo magicuidesign/magicui, registry/magicui/border-beam.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colours default to the accent token: colorFrom and colorTo are var(--accent) (upstream: orange -> violet).
 * - prefers-reduced-motion: the light stands still at the point of its lap it would have reached (`initialOffset`
 *   plus `delay`), a short static highlight on the border, so the card is still marked without a loud full outline.
 * - The light is clipped to the box (an extra outer wrapper with overflow hidden and no border of its own). The
 *   travelling square is centred on the border, so half of it hangs outside; unclipped it added to the scrollable
 *   width of every ancestor, and a page scrolled sideways each time the light ran down a frame's right edge.
 * - The wrapper is aria-hidden (decorative).
 */
"use client"

import { motion, type MotionStyle, type Transition } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

interface BorderBeamProps {
  /**
   * The size of the border beam.
   */
  size?: number
  /**
   * The duration of the border beam.
   */
  duration?: number
  /**
   * The delay of the border beam.
   */
  delay?: number
  /**
   * The color of the border beam from.
   */
  colorFrom?: string
  /**
   * The color of the border beam to.
   */
  colorTo?: string
  /**
   * The motion transition of the border beam.
   */
  transition?: Transition
  /**
   * The class name of the border beam.
   */
  className?: string
  /**
   * The style of the border beam.
   */
  style?: React.CSSProperties
  /**
   * Whether to reverse the animation direction.
   */
  reverse?: boolean
  /**
   * The initial offset position (0-100).
   */
  initialOffset?: number
  /**
   * The border width of the beam.
   */
  borderWidth?: number
}

export const BorderBeam = ({
  className,
  size = 50,
  delay = 0,
  duration = 6,
  colorFrom = "var(--accent)",
  colorTo = "var(--accent)",
  transition,
  style,
  reverse = false,
  initialOffset = 0,
  borderWidth = 1,
}: BorderBeamProps) => {
  const reducedMotion = usePrefersReducedMotion()
  const light = cn(
    "absolute aspect-square",
    "bg-linear-to-l from-(--color-from) via-(--color-to) to-transparent",
    className
  )
  const lightStyle = {
    width: size,
    offsetPath: `rect(0 auto auto 0 round ${size}px)`,
    "--color-from": colorFrom,
    "--color-to": colorTo,
    ...style,
  }
  // Reduced motion: where the moving light would be after `delay` seconds, so several beams rest apart.
  const lap = duration > 0 ? duration : 6
  const travelled = ((delay % lap) / lap) * 100
  const rest = (((reverse ? 100 - initialOffset - travelled : initialOffset + travelled) % 100) + 100) % 100

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <div
        className="absolute inset-0 rounded-[inherit] border-(length:--border-beam-width) border-transparent mask-[linear-gradient(transparent,transparent),linear-gradient(#000,#000)] mask-intersect [mask-clip:padding-box,border-box]"
        style={
          {
            "--border-beam-width": `${borderWidth}px`,
          } as React.CSSProperties
        }
      >
        {reducedMotion ? (
          <div className={light} style={{ ...lightStyle, offsetDistance: `${rest}%` } as React.CSSProperties} />
        ) : (
          <motion.div
            className={light}
            style={lightStyle as MotionStyle}
            initial={{ offsetDistance: `${initialOffset}%` }}
            animate={{
              offsetDistance: reverse
                ? [`${100 - initialOffset}%`, `${-initialOffset}%`]
                : [`${initialOffset}%`, `${100 + initialOffset}%`],
            }}
            transition={{
              repeat: Infinity,
              ease: "linear",
              duration,
              delay: -delay,
              ...transition,
            }}
          />
        )}
      </div>
    </div>
  )
}
