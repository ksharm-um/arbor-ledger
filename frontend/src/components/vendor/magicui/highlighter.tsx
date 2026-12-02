/**
 * Highlighter (Magic UI)
 * Source: https://magicui.design/r/highlighter.json (repo magicuidesign/magicui, registry/magicui/highlighter.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Theme aware defaults, read from useTheme(): on paper a marker `highlight` in var(--leaf); on the console an
 *   `underline` in var(--accent) (a lime marker behind light text would be unreadable there). Upstream: a pink
 *   (#ffd1dc) highlight everywhere. `action` and `color` still override; var(--token) colours work.
 * - Layout shifts: upstream redrew (and replayed the drawing animation) every time <body> changed size. Now the
 *   mark is only redrawn when the marked text actually moved or resized, and that redraw is instant.
 * - prefers-reduced-motion: the mark is drawn at once, not animated.
 */
"use client"

import { useLayoutEffect, useRef } from "react"
import type React from "react"
import { useInView } from "motion/react"
import { annotate } from "rough-notation"
import { type RoughAnnotation } from "rough-notation/lib/model"

import { useTheme } from "@/lib/theme"

import { usePrefersReducedMotion } from "./_shared"

type AnnotationAction =
  | "highlight"
  | "underline"
  | "box"
  | "circle"
  | "strike-through"
  | "crossed-off"
  | "bracket"

interface HighlighterProps {
  children: React.ReactNode
  action?: AnnotationAction
  color?: string
  strokeWidth?: number
  animationDuration?: number
  iterations?: number
  padding?: number
  multiline?: boolean
  isView?: boolean
}

export function Highlighter({
  children,
  action: actionProp,
  color: colorProp,
  strokeWidth = 1.5,
  animationDuration = 600,
  iterations = 2,
  padding = 2,
  multiline = true,
  isView = false,
}: HighlighterProps) {
  const elementRef = useRef<HTMLSpanElement>(null)
  const theme = useTheme()
  const reducedMotion = usePrefersReducedMotion()
  const action = actionProp ?? (theme === "console" ? "underline" : "highlight")
  const color =
    colorProp ?? (theme === "console" ? "var(--accent)" : "var(--leaf)")

  const isInView = useInView(elementRef, {
    once: true,
    margin: "-10%",
  })

  // If isView is false, always show. If isView is true, wait for inView
  const shouldShow = !isView || isInView

  useLayoutEffect(() => {
    const element = elementRef.current
    let annotation: RoughAnnotation | null = null
    let resizeObserver: ResizeObserver | null = null

    if (shouldShow && element) {
      const annotationConfig = {
        type: action,
        color,
        strokeWidth,
        animationDuration,
        iterations,
        padding,
        multiline,
        animate: !reducedMotion,
      }

      const currentAnnotation = annotate(element, annotationConfig)
      annotation = currentAnnotation
      currentAnnotation.show()

      // Where the marked text sits in its offset parent. The mark only has to be redrawn when this changes.
      const measure = () =>
        `${element.offsetLeft},${element.offsetTop},${element.offsetWidth},${element.offsetHeight}`
      let lastBox = measure()

      resizeObserver = new ResizeObserver(() => {
        const box = measure()
        if (box === lastBox) return
        lastBox = box
        // a correction after a layout shift, not a new mark: redraw without replaying the animation
        currentAnnotation.animate = false
        currentAnnotation.hide()
        currentAnnotation.show()
      })

      resizeObserver.observe(element)
      resizeObserver.observe(document.body)
    }

    return () => {
      annotation?.remove()
      if (resizeObserver) {
        resizeObserver.disconnect()
      }
    }
  }, [
    reducedMotion,
    shouldShow,
    action,
    color,
    strokeWidth,
    animationDuration,
    iterations,
    padding,
    multiline,
  ])

  return (
    <span ref={elementRef} className="relative inline-block bg-transparent">
      {children}
    </span>
  )
}
