/**
 * Dot Pattern (Magic UI)
 * Source: https://magicui.design/r/dot-pattern.json (repo magicuidesign/magicui, registry/magicui/dot-pattern.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colour: text-ink-4 by default (upstream: text-neutral-400/80). Dots are drawn in currentColor, so any token
 *   text class recolours them (text-accent, text-line-2 ...).
 * - Measures itself with a ResizeObserver instead of a window resize listener, so it follows its container.
 * - Without `glow` each dot is a plain <circle> (upstream mounted an idle motion component per dot).
 * - prefers-reduced-motion: `glow` dots are drawn static, no pulsing.
 */
"use client"

import React, { useEffect, useId, useRef, useState } from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

/**
 *  DotPattern Component Props
 *
 * @param {number} [width=16] - The horizontal spacing between dots
 * @param {number} [height=16] - The vertical spacing between dots
 * @param {number} [x=0] - The x-offset of the entire pattern
 * @param {number} [y=0] - The y-offset of the entire pattern
 * @param {number} [cx=1] - The x-offset of individual dots
 * @param {number} [cy=1] - The y-offset of individual dots
 * @param {number} [cr=1] - The radius of each dot
 * @param {string} [className] - Additional CSS classes to apply to the SVG container
 * @param {boolean} [glow=false] - Whether dots should have a glowing animation effect
 */
interface DotPatternProps extends React.SVGProps<SVGSVGElement> {
  width?: number
  height?: number
  x?: number
  y?: number
  cx?: number
  cy?: number
  cr?: number
  className?: string
  glow?: boolean
  [key: string]: unknown
}

function Dot({
  cx,
  cy,
  r,
  glow,
  still,
  gradientId,
}: {
  cx: number
  cy: number
  r: number
  glow: boolean
  still: boolean
  gradientId: string
}) {
  const [timing] = useState(() => ({
    delay: Math.random() * 5,
    duration: Math.random() * 3 + 2,
  }))

  if (!glow || still) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={glow ? `url(#${gradientId})` : "currentColor"}
        opacity={glow ? 0.7 : undefined}
      />
    )
  }

  return (
    <motion.circle
      cx={cx}
      cy={cy}
      r={r}
      fill={glow ? `url(#${gradientId})` : "currentColor"}
      initial={glow ? { opacity: 0.4, scale: 1 } : {}}
      animate={
        glow
          ? {
              opacity: [0.4, 1, 0.4],
              scale: [1, 1.5, 1],
            }
          : {}
      }
      transition={
        glow
          ? {
              duration: timing.duration,
              repeat: Infinity,
              repeatType: "reverse",
              delay: timing.delay,
              ease: "easeInOut",
            }
          : {}
      }
    />
  )
}

/**
 * DotPattern Component
 *
 * A React component that creates an animated or static dot pattern background using SVG.
 * The pattern automatically adjusts to fill its container and can optionally display glowing dots.
 *
 * @component
 *
 * @see DotPatternProps for the props interface.
 *
 * @example
 * // Basic usage
 * <DotPattern />
 *
 * // With glowing effect and custom spacing
 * <DotPattern
 *   width={20}
 *   height={20}
 *   glow={true}
 *   className="opacity-50"
 * />
 *
 * @notes
 * - The component is client-side only ("use client")
 * - Automatically responds to container size changes
 * - When glow is enabled, dots will animate with random delays and durations
 * - Uses Motion for animations
 * - Dots color can be controlled via the text color utility classes
 */

export function DotPattern({
  width = 16,
  height = 16,
  x = 0,
  y = 0,
  cx = 1,
  cy = 1,
  cr = 1,
  className,
  glow = false,
  ...props
}: DotPatternProps) {
  const id = useId()
  const containerRef = useRef<SVGSVGElement>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const element = containerRef.current
    if (!element) return

    const updateDimensions = () => {
      const { width, height } = element.getBoundingClientRect()
      setDimensions((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height }
      )
    }

    // Fires once on observe (the first measure) and again whenever the svg's box changes
    const resizeObserver = new ResizeObserver(updateDimensions)
    resizeObserver.observe(element)
    return () => resizeObserver.disconnect()
  }, [])

  const dots = Array.from(
    {
      length:
        Math.ceil(dimensions.width / width) *
        Math.ceil(dimensions.height / height),
    },
    (_, i) => {
      const col = i % Math.ceil(dimensions.width / width)
      const row = Math.floor(i / Math.ceil(dimensions.width / width))
      return {
        x: col * width + cx + x,
        y: row * height + cy + y,
      }
    }
  )

  return (
    <svg
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "text-ink-4 pointer-events-none absolute inset-0 h-full w-full",
        className
      )}
      {...props}
    >
      <defs>
        <radialGradient id={`${id}-gradient`}>
          <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {dots.map((dot) => (
        <Dot
          key={`${dot.x}-${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={cr}
          glow={glow}
          still={reducedMotion}
          gradientId={`${id}-gradient`}
        />
      ))}
    </svg>
  )
}
