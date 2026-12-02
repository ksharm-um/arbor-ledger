/**
 * Word Rotate (Magic UI)
 * Source: https://magicui.design/r/word-rotate.json (repo magicuidesign/magicui, registry/magicui/word-rotate.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - New `as` prop ("h1" by default, as upstream; also "h2", "h3", "p", "span", "div") so the rotating word can sit
 *   inside an existing heading without nesting a second <h1>.
 * - prefers-reduced-motion: words still change, but swap in place with no slide or fade.
 * - No colour changes (the component has none).
 */
"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion, type MotionProps } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

const motionElements = {
  div: motion.div,
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
  p: motion.p,
  span: motion.span,
} as const

const stillMotionProps: MotionProps = {
  initial: false,
  animate: { opacity: 1 },
  exit: { opacity: 1 },
  transition: { duration: 0 },
}

interface WordRotateProps {
  words: string[]
  duration?: number
  motionProps?: MotionProps
  className?: string
  /** Element rendered for the word. @default "h1" */
  as?: keyof typeof motionElements
}

export function WordRotate({
  words,
  duration = 2500,
  motionProps = {
    initial: { opacity: 0, y: -50 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 50 },
    transition: { duration: 0.25, ease: "easeOut" },
  },
  className,
  as = "h1",
}: WordRotateProps) {
  const [index, setIndex] = useState(0)
  const reducedMotion = usePrefersReducedMotion()
  const MotionWord = motionElements[as]

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prevIndex) => (prevIndex + 1) % words.length)
    }, duration)

    // Clean up interval on unmount
    return () => clearInterval(interval)
  }, [words, duration])

  return (
    <div
      // remount when the reduced-motion preference is known / changes, so the still version never slides in
      key={reducedMotion ? "still" : "motion"}
      className="overflow-hidden py-2"
    >
      <AnimatePresence mode="wait">
        <MotionWord
          key={words[index]}
          className={cn(className)}
          {...(reducedMotion ? stillMotionProps : motionProps)}
        >
          {words[index]}
        </MotionWord>
      </AnimatePresence>
    </div>
  )
}
