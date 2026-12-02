/**
 * Scroll Progress (Magic UI)
 * Source: https://magicui.design/r/scroll-progress.json (repo magicuidesign/magicui, registry/magicui/scroll-progress.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colour: a solid bg-accent bar (upstream: a violet -> pink -> peach gradient).
 * - New optional `container` prop: the ref of the element that scrolls. The portals scroll an inner container, not
 *   the window, and upstream could only follow the window.
 * - aria-hidden (decorative; the scrollbar already carries the information).
 * - prefers-reduced-motion: unchanged. The bar is tied directly to the reader's own scrolling.
 */
"use client"

import { motion, useScroll, type MotionProps } from "motion/react"

import { cn } from "@/lib/utils"

interface ScrollProgressProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  keyof MotionProps
> {
  ref?: React.Ref<HTMLDivElement>
  /** The scrolling element, when the page does not scroll the window. */
  container?: React.RefObject<HTMLElement | null>
}

export function ScrollProgress({
  className,
  ref,
  container,
  ...props
}: ScrollProgressProps) {
  const { scrollYProgress } = useScroll({ container })

  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      className={cn(
        "bg-accent fixed inset-x-0 top-0 z-50 h-px origin-left",
        className
      )}
      style={{
        scaleX: scrollYProgress,
      }}
      {...props}
    />
  )
}
