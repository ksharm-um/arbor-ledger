/**
 * Animated Beam (Magic UI)
 * Source: https://magicui.design/r/animated-beam.json (repo magicuidesign/magicui, registry/magicui/animated-beam.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colours default to tokens: the rail is var(--line-2), the beam is var(--accent) on both gradient stops
 *   (upstream: gray rail, orange -> violet beam). Colours are applied through `style` so var(--token) strings work.
 * - Measuring: coordinates are taken against the container's padding box and include its own scroll offset, so
 *   the beam stays attached when the container (or any ancestor) scrolls and when the container has a border.
 * - Re-measures when the container, either node or the window resizes, and once web fonts have loaded
 *   (upstream observed the container only).
 * - The light travels the path itself, from `fromRef` to `toRef` (`reverse` sends it back). Upstream swept the
 *   gradient across the whole container from left to right, so a short connection in a wide diagram only blinked
 *   and a vertical one lit up all at once. The sweep axis follows the path (new optional `vertical` prop to force
 *   it), and the light is at least 28px long. A connection that spans the full container looks as it did upstream.
 * - prefers-reduced-motion: no travelling light; the connection is drawn as a static accent line.
 * - New optional `straight` prop: the connection is a straight line between the two nodes. Upstream's control point
 *   sits at the start's height, so with `curvature` 0 a connection between nodes at different heights is a curve.
 * - The svg is aria-hidden (decorative).
 */
"use client"

import { useEffect, useId, useState, type RefObject } from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"

import { usePrefersReducedMotion } from "./_shared"

export interface AnimatedBeamProps {
  className?: string
  containerRef: RefObject<HTMLElement | null> // Container ref
  fromRef: RefObject<HTMLElement | null>
  toRef: RefObject<HTMLElement | null>
  curvature?: number
  /** A straight line from one node to the other (`curvature` is ignored). */
  straight?: boolean
  /** Send the light from `toRef` back to `fromRef`. */
  reverse?: boolean
  /**
   * Axis the light sweeps along. Left out, it is chosen from the path: the y axis when the two nodes are further
   * apart vertically than horizontally, the x axis otherwise.
   */
  vertical?: boolean
  pathColor?: string
  pathWidth?: number
  pathOpacity?: number
  gradientStartColor?: string
  gradientStopColor?: string
  delay?: number
  duration?: number
  repeat?: number
  repeatDelay?: number
  startXOffset?: number
  startYOffset?: number
  endXOffset?: number
  endYOffset?: number
}

type BeamSpan = { axis: "x" | "y"; from: number; to: number }

/** Shortest length of the travelling light, in px, so it stays visible on a short connection. */
const MIN_BAND = 28

export const AnimatedBeam: React.FC<AnimatedBeamProps> = ({
  className,
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  straight = false,
  reverse = false, // Include the reverse prop
  vertical,
  duration = 5,
  delay = 0,
  pathColor = "var(--line-2)",
  pathWidth = 2,
  pathOpacity = 1,
  gradientStartColor = "var(--accent)",
  gradientStopColor = "var(--accent)",
  repeat = Infinity,
  repeatDelay = 0,
  startXOffset = 0,
  startYOffset = 0,
  endXOffset = 0,
  endYOffset = 0,
}) => {
  const id = useId()
  const reducedMotion = usePrefersReducedMotion()
  const [pathD, setPathD] = useState("")
  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 })
  // Where the path runs along its sweep axis, in svg units: the light travels this span and nothing else.
  const [span, setSpan] = useState<BeamSpan | null>(null)

  // Calculate the gradient coordinates: from the path's own extent once it is measured (the light travels
  // from `fromRef` to `toRef`, or back when `reverse` is set), and upstream's container-wide sweep until then.
  let lead: Array<string | number>
  let tail: Array<string | number>
  const extent = span ? Math.abs(span.to - span.from) : 0
  if (span && extent >= 1) {
    const origin = reverse ? span.to : span.from
    const target = reverse ? span.from : span.to
    const band =
      Math.max(extent * 0.1, MIN_BAND) * (target >= origin ? 1 : -1)
    lead = [origin + band, target + band]
    tail = [origin, target]
  } else {
    lead = reverse ? ["90%", "-10%"] : ["10%", "110%"]
    tail = reverse ? ["100%", "0%"] : ["0%", "100%"]
  }
  const still = [0, 0]
  const gradientCoordinates =
    span?.axis === "y"
      ? { x1: still, x2: still, y1: lead, y2: tail }
      : { x1: lead, x2: tail, y1: still, y2: still }

  useEffect(() => {
    let cancelled = false

    const updatePath = () => {
      const container = containerRef.current
      if (cancelled || !container || !fromRef.current || !toRef.current) return

      const containerRect = container.getBoundingClientRect()
      const rectA = fromRef.current.getBoundingClientRect()
      const rectB = toRef.current.getBoundingClientRect()

      // The svg sits on the container's padding box and scrolls with its content: measure from that origin
      // (inside the border, plus the container's own scroll offset) so the path survives scrolling.
      const originX =
        containerRect.left + container.clientLeft - container.scrollLeft
      const originY =
        containerRect.top + container.clientTop - container.scrollTop

      const svgWidth = container.clientWidth
      const svgHeight = container.clientHeight
      setSvgDimensions((current) =>
        current.width === svgWidth && current.height === svgHeight
          ? current
          : { width: svgWidth, height: svgHeight }
      )

      const startX = rectA.left - originX + rectA.width / 2 + startXOffset
      const startY = rectA.top - originY + rectA.height / 2 + startYOffset
      const endX = rectB.left - originX + rectB.width / 2 + endXOffset
      const endY = rectB.top - originY + rectB.height / 2 + endYOffset

      // straight: the control point on the line itself (its midpoint)
      const controlY = straight ? (startY + endY) / 2 : startY - curvature
      const d = `M ${startX},${startY} Q ${
        (startX + endX) / 2
      },${controlY} ${endX},${endY}`
      setPathD(d)

      const axis =
        (vertical ?? Math.abs(endY - startY) > Math.abs(endX - startX))
          ? "y"
          : "x"
      const from = axis === "y" ? startY : startX
      const to = axis === "y" ? endY : endX
      setSpan((current) =>
        current &&
        current.axis === axis &&
        current.from === from &&
        current.to === to
          ? current
          : { axis, from, to }
      )
    }

    // Re-measure whenever the container or either node changes size, and when the window does
    const resizeObserver = new ResizeObserver(() => {
      updatePath()
    })
    for (const ref of [containerRef, fromRef, toRef]) {
      if (ref.current) resizeObserver.observe(ref.current)
    }
    window.addEventListener("resize", updatePath)

    // Call the updatePath initially to set the initial path
    updatePath()
    // Late font swaps move the nodes without resizing the container
    void document.fonts?.ready.then(updatePath)

    // Clean up the observer on component unmount
    return () => {
      cancelled = true
      resizeObserver.disconnect()
      window.removeEventListener("resize", updatePath)
    }
  }, [
    containerRef,
    fromRef,
    toRef,
    curvature,
    straight,
    vertical,
    startXOffset,
    startYOffset,
    endXOffset,
    endYOffset,
  ])

  return (
    <svg
      fill="none"
      width={svgDimensions.width}
      height={svgDimensions.height}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-0 left-0 transform-gpu overflow-visible stroke-2",
        className
      )}
      viewBox={`0 0 ${svgDimensions.width} ${svgDimensions.height}`}
    >
      <path
        d={pathD}
        style={{ stroke: pathColor }}
        strokeWidth={pathWidth}
        strokeOpacity={pathOpacity}
        strokeLinecap="round"
      />
      {reducedMotion ? (
        <path
          d={pathD}
          style={{ stroke: gradientStartColor }}
          strokeWidth={pathWidth}
          strokeOpacity="0.55"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={pathD}
          strokeWidth={pathWidth}
          stroke={`url(#${id})`}
          strokeOpacity="1"
          strokeLinecap="round"
        />
      )}
      {!reducedMotion && (
      <defs>
        <motion.linearGradient
          className="transform-gpu"
          id={id}
          gradientUnits={"userSpaceOnUse"}
          initial={{
            x1: gradientCoordinates.x1[0],
            x2: gradientCoordinates.x2[0],
            y1: gradientCoordinates.y1[0],
            y2: gradientCoordinates.y2[0],
          }}
          animate={{
            x1: gradientCoordinates.x1,
            x2: gradientCoordinates.x2,
            y1: gradientCoordinates.y1,
            y2: gradientCoordinates.y2,
          }}
          transition={{
            delay,
            duration,
            ease: [0.16, 1, 0.3, 1], // https://easings.net/#easeOutExpo
            repeat,
            repeatDelay,
          }}
        >
          <stop
            style={{ stopColor: gradientStartColor }}
            stopOpacity="0"
          ></stop>
          <stop style={{ stopColor: gradientStartColor }}></stop>
          <stop
            offset="32.5%"
            style={{ stopColor: gradientStopColor }}
          ></stop>
          <stop
            offset="100%"
            style={{ stopColor: gradientStopColor }}
            stopOpacity="0"
          ></stop>
        </motion.linearGradient>
      </defs>
      )}
    </svg>
  )
}
