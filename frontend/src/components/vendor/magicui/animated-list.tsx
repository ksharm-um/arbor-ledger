/**
 * Animated List (Magic UI)
 * Source: https://magicui.design/r/animated-list.json (repo magicuidesign/magicui, registry/magicui/animated-list.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - prefers-reduced-motion: every item is shown at once, with no scale / layout animation (upstream kept popping).
 * - No colour changes (the component has none; items bring their own token classes).
 */
"use client"

import React, {
  useEffect,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
} from "react"
import { AnimatePresence, motion, type MotionProps } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

export function AnimatedListItem({ children }: { children: React.ReactNode }) {
  const reducedMotion = usePrefersReducedMotion()
  const animations: MotionProps = reducedMotion
    ? {
        initial: false,
        animate: { scale: 1, opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { scale: 0, opacity: 0 },
        animate: { scale: 1, opacity: 1, originY: 0 },
        exit: { scale: 0, opacity: 0 },
        transition: { type: "spring", stiffness: 350, damping: 40 },
      }

  return (
    <motion.div
      {...animations}
      layout={!reducedMotion}
      className="mx-auto w-full"
    >
      {children}
    </motion.div>
  )
}

export interface AnimatedListProps extends ComponentPropsWithoutRef<"div"> {
  children: React.ReactNode
  delay?: number
}

export const AnimatedList = React.memo(
  ({ children, className, delay = 1000, ...props }: AnimatedListProps) => {
    const [index, setIndex] = useState(0)
    const reducedMotion = usePrefersReducedMotion()
    const childrenArray = useMemo(
      () => React.Children.toArray(children),
      [children]
    )

    useEffect(() => {
      let timeout: ReturnType<typeof setTimeout> | null = null

      if (index < childrenArray.length - 1) {
        timeout = setTimeout(() => {
          setIndex((prevIndex) => (prevIndex + 1) % childrenArray.length)
        }, delay)
      }

      return () => {
        if (timeout !== null) {
          clearTimeout(timeout)
        }
      }
    }, [index, delay, childrenArray.length])

    const itemsToShow = useMemo(() => {
      const result = (
        reducedMotion ? childrenArray.slice() : childrenArray.slice(0, index + 1)
      ).reverse()
      return result
    }, [index, childrenArray, reducedMotion])

    return (
      <div
        className={cn(`flex flex-col items-center gap-4`, className)}
        {...props}
      >
        <AnimatePresence>
          {itemsToShow.map((item) => (
            <AnimatedListItem key={(item as React.ReactElement).key}>
              {item}
            </AnimatedListItem>
          ))}
        </AnimatePresence>
      </div>
    )
  }
)

AnimatedList.displayName = "AnimatedList"
