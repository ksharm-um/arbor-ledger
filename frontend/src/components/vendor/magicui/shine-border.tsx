/**
 * Shine Border (Magic UI)
 * Source: https://magicui.design/r/shine-border.json (repo magicuidesign/magicui, registry/magicui/shine-border.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - shineColor defaults to var(--warn), "waiting on the firm's employee" (upstream: #000000). Pass var(--info) for
 *   "waiting on the client" or var(--danger) for "blocked".
 * - The gradient is handed to CSS through custom properties so that prefers-reduced-motion can swap it for a flat,
 *   softened border in the same colour (upstream simply stopped animating and left the border almost invisible).
 * - Keyframes renamed magicui-shine in styles/vendor-magicui.css; the utility is still `animate-shine`.
 * - aria-hidden (decorative).
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

interface ShineBorderProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Width of the border in pixels
   * @default 1
   */
  borderWidth?: number
  /**
   * Duration of the animation in seconds
   * @default 14
   */
  duration?: number
  /**
   * Color of the border, can be a single color or an array of colors
   * @default "var(--warn)"
   */
  shineColor?: string | string[]
}

/**
 * Shine Border
 *
 * An animated background border effect component with configurable properties.
 */
export function ShineBorder({
  borderWidth = 1,
  duration = 14,
  shineColor = "var(--warn)",
  className,
  style,
  ...props
}: ShineBorderProps) {
  const restColor = Array.isArray(shineColor) ? shineColor[0] : shineColor
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--border-width": `${borderWidth}px`,
          "--duration": `${duration}s`,
          "--shine-image": `radial-gradient(transparent,transparent, ${
            Array.isArray(shineColor) ? shineColor.join(",") : shineColor
          },transparent,transparent)`,
          "--shine-rest": `linear-gradient(color-mix(in srgb, ${restColor} 65%, transparent) 0 0)`,
          backgroundSize: "300% 300%",
          mask: `linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)`,
          WebkitMask: `linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)`,
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          padding: "var(--border-width)",
          ...style,
        } as React.CSSProperties
      }
      className={cn(
        "motion-safe:animate-shine pointer-events-none absolute inset-0 size-full rounded-[inherit] [background-image:var(--shine-image)] will-change-[background-position] motion-reduce:[background-image:var(--shine-rest)]",
        className
      )}
      {...props}
    />
  )
}
