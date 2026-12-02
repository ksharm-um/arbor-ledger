/**
 * Number Ticker (Magic UI)
 * Source: https://magicui.design/r/number-ticker.json (repo magicuidesign/magicui, registry/magicui/number-ticker.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colour: text-ink (upstream: text-black / dark:text-white). Dropped upstream's tracking-wider so the tight
 *   tracking of `ui-figure` / `font-mono` on the caller applies.
 * - The first paint is formatted like every later frame (same decimals and grouping), so the width does not jump.
 * - prefers-reduced-motion: no ticking; the value is written once when the number scrolls into view.
 */
"use client"

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react"
import { useInView, useMotionValue, useSpring } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

const formatNumber = (value: number, decimalPlaces: number) =>
  Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(Number(value.toFixed(decimalPlaces)))

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  value: number
  startValue?: number
  direction?: "up" | "down"
  delay?: number
  decimalPlaces?: number
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const motionValue = useMotionValue(direction === "down" ? value : startValue)
  const springValue = useSpring(motionValue, {
    damping: 60,
    stiffness: 100,
  })
  const isInView = useInView(ref, { once: true, margin: "0px" })
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null

    if (isInView) {
      const target = direction === "down" ? startValue : value
      if (reducedMotion) {
        motionValue.jump(target)
        springValue.jump(target)
        if (ref.current) {
          ref.current.textContent = formatNumber(target, decimalPlaces)
        }
      } else {
        timer = setTimeout(() => {
          motionValue.set(target)
        }, delay * 1000)
      }
    }

    return () => {
      if (timer !== null) {
        clearTimeout(timer)
      }
    }
  }, [
    motionValue,
    springValue,
    isInView,
    delay,
    value,
    direction,
    startValue,
    reducedMotion,
    decimalPlaces,
  ])

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current) {
          ref.current.textContent = formatNumber(latest, decimalPlaces)
        }
      }),
    [springValue, decimalPlaces]
  )

  return (
    <span
      ref={ref}
      className={cn("text-ink inline-block tabular-nums", className)}
      {...props}
    >
      {formatNumber(direction === "down" ? value : startValue, decimalPlaces)}
    </span>
  )
}
