/**
 * Orbiting Circles (Magic UI)
 * Source: https://magicui.design/r/orbiting-circles.json (repo magicuidesign/magicui, registry/magicui/orbiting-circles.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Orbit path: stroke-line-2 (upstream: stroke-black/10, dark:stroke-white/10). The path svg is aria-hidden.
 * - Each item carries the orbit's start transform inline, so when the animation is off (prefers-reduced-motion,
 *   or before the stylesheet loads) the items rest spread around the ring instead of stacked in the centre.
 * - Keyframes renamed magicui-orbit in styles/vendor-magicui.css; the utility is still `animate-orbit`.
 */
import React from "react"

import { cn } from "@/lib/utils"

export interface OrbitingCirclesProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
  children?: React.ReactNode
  reverse?: boolean
  duration?: number
  delay?: number
  radius?: number
  path?: boolean
  iconSize?: number
  speed?: number
}

export function OrbitingCircles({
  className,
  children,
  reverse,
  duration = 20,
  radius = 160,
  path = true,
  iconSize = 30,
  speed = 1,
  ...props
}: OrbitingCirclesProps) {
  const calculatedDuration = duration / speed
  return (
    <>
      {path && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          version="1.1"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <circle
            className="stroke-line-2 stroke-1"
            cx="50%"
            cy="50%"
            r={radius}
            fill="none"
          />
        </svg>
      )}
      {React.Children.map(children, (child, index) => {
        const angle = (360 / React.Children.count(children)) * index
        return (
          <div
            style={
              {
                "--duration": calculatedDuration,
                "--radius": radius,
                "--angle": angle,
                "--icon-size": `${iconSize}px`,
                transform:
                  "rotate(calc(var(--angle) * 1deg)) translateY(calc(var(--radius) * 1px)) rotate(calc(var(--angle) * -1deg))",
              } as React.CSSProperties
            }
            className={cn(
              `animate-orbit absolute flex size-(--icon-size) transform-gpu items-center justify-center rounded-full`,
              { "[animation-direction:reverse]": reverse },
              className
            )}
            {...props}
          >
            {child}
          </div>
        )
      })}
    </>
  )
}
