/**
 * Ripple (Magic UI)
 * Source: https://magicui.design/r/ripple.json (repo magicuidesign/magicui, registry/magicui/ripple.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colour: the rings are drawn in currentColor (fill at 25%, 1px border), and the root defaults to text-ink.
 *   Recolour with a token text class, e.g. className="text-accent" behind a node the machine is listening on.
 *   Upstream used bg-foreground/25 and the raw var(--foreground), which does not exist here.
 * - Keyframes renamed magicui-ripple in styles/vendor-magicui.css; the utility is still `animate-ripple`. Its period
 *   reads `--ripple-duration` (default 2s) instead of the generic `--duration`.
 * - aria-hidden (decorative).
 * - prefers-reduced-motion: CSS animation; with the global rule in app/globals.css the rings rest at full size.
 */
import React, { type ComponentPropsWithoutRef, type CSSProperties } from "react"

import { cn } from "@/lib/utils"

interface RippleProps extends ComponentPropsWithoutRef<"div"> {
  mainCircleSize?: number
  mainCircleOpacity?: number
  numCircles?: number
}

export const Ripple = React.memo(function Ripple({
  mainCircleSize = 210,
  mainCircleOpacity = 0.24,
  numCircles = 8,
  className,
  ...props
}: RippleProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "text-ink pointer-events-none absolute inset-0 mask-[linear-gradient(to_bottom,white,transparent)] select-none",
        className
      )}
      {...props}
    >
      {Array.from({ length: numCircles }, (_, i) => {
        const size = mainCircleSize + i * 70
        const opacity = mainCircleOpacity - i * 0.03
        const animationDelay = `${i * 0.06}s`
        const borderStyle = "solid"

        return (
          <div
            key={i}
            className={`animate-ripple absolute rounded-full border bg-current/25 shadow-xl`}
            style={
              {
                "--i": i,
                width: `${size}px`,
                height: `${size}px`,
                opacity,
                animationDelay,
                borderStyle,
                borderWidth: "1px",
                borderColor: "currentColor",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%) scale(1)",
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
})

Ripple.displayName = "Ripple"
