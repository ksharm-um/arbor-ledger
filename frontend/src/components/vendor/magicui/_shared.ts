/**
 * Helpers shared by the vendored Magic UI components in this folder. Not part of Magic UI: written for Arbor Ledger.
 */
"use client"

import { useSyncExternalStore } from "react"

import { parseCssColor } from "@/lib/theme-colors"

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}
const getReducedMotion = () => window.matchMedia(REDUCED_MOTION_QUERY).matches
const getReducedMotionOnServer = () => false

/**
 * True when the visitor asked for reduced motion. Hydration safe: the server render and the first client render
 * both see `false`, then the component re-renders with the real value (and again whenever the setting changes).
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getReducedMotionOnServer)
}

/**
 * Any CSS colour, including `var(--token)` and `color-mix(...)`, resolved in the theme scope of `scope`
 * to [r, g, b, a] (r/g/b 0..255, a 0..1). For canvas components, which cannot read CSS variables themselves.
 */
export function resolveCssColor(scope: Element, value: string): [number, number, number, number] {
  let resolved = value
  if (value.includes("var(")) {
    const probe = document.createElement("span")
    probe.style.display = "none"
    probe.style.color = value
    scope.appendChild(probe)
    resolved = getComputedStyle(probe).color
    probe.remove()
  }
  return parseCssColor(resolved)
}
