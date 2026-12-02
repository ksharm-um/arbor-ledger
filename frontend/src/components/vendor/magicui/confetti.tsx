/**
 * Confetti (Magic UI)
 * Source: https://magicui.design/r/confetti.json (repo magicuidesign/magicui, registry/magicui/confetti.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colours: pieces default to the theme's accent, leaf and ink tokens, read with useTokenColors() and converted to
 *   hex (canvas-confetti only parses hex), so a burst matches whichever theme it fires in. Upstream used
 *   canvas-confetti's rainbow palette. `options.colors` / `fire({ colors })` still override.
 * - Removed the `ConfettiButton` export: it was built on shadcn's Button ("@/components/ui/button"), which this app
 *   does not have. Fire from any button with a ref: `confettiRef.current?.fire({ origin })`.
 * - prefers-reduced-motion: `disableForReducedMotion` is on by default, so nothing is drawn.
 * - The canvas is aria-hidden and gets `pointer-events-none` by default so it never blocks the page.
 */
"use client"

import type { ReactNode } from "react"
import React, {
  createContext,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react"
import type {
  GlobalOptions as ConfettiGlobalOptions,
  CreateTypes as ConfettiInstance,
  Options as ConfettiOptions,
} from "canvas-confetti"
import confetti from "canvas-confetti"

import { toHex, useTokenColors } from "@/lib/theme-colors"
import { cn } from "@/lib/utils"

export type ConfettiRef = {
  fire: (options?: ConfettiOptions) => Promise<void> | void
}

type Props = React.ComponentPropsWithRef<"canvas"> & {
  options?: ConfettiOptions
  globalOptions?: ConfettiGlobalOptions
  manualstart?: boolean
  children?: ReactNode
}

const ConfettiContext = createContext<ConfettiRef | null>(null)

const ConfettiComponent = forwardRef<ConfettiRef, Props>((props, ref) => {
  const {
    options,
    globalOptions = {
      resize: true,
      useWorker: true,
      disableForReducedMotion: true,
    },
    manualstart = false,
    children,
    className,
    ...rest
  } = props

  const canvasNodeRef = useRef<HTMLCanvasElement | null>(null)
  const instanceRef = useRef<ConfettiInstance | null>(null)
  const optionsRef = useRef(options)
  const globalOptionsRef = useRef(globalOptions)
  const tokens = useTokenColors(canvasNodeRef)
  // Theme palette for the pieces: accent, leaf and ink only. Updated in an effect so `fire` always reads the current theme.
  const themeColorsRef = useRef<string[] | undefined>(undefined)

  useEffect(() => {
    themeColorsRef.current = [
      toHex(tokens.accent),
      toHex(tokens.leaf),
      toHex(tokens.ink),
    ]
  }, [tokens])

  useEffect(() => {
    optionsRef.current = options
  }, [options])

  useEffect(() => {
    globalOptionsRef.current = globalOptions
  }, [globalOptions])

  useEffect(() => {
    if (canvasNodeRef.current && !instanceRef.current) {
      instanceRef.current = confetti.create(canvasNodeRef.current, {
        resize: true,
        useWorker: true,
        disableForReducedMotion: true,
        ...globalOptionsRef.current,
      })
    }

    return () => {
      instanceRef.current?.reset()
      instanceRef.current = null
    }
  }, [])

  const fire = useCallback(async (opts: ConfettiOptions = {}) => {
    try {
      await instanceRef.current?.({
        colors: themeColorsRef.current,
        ...optionsRef.current,
        ...opts,
      })
    } catch (error) {
      console.error("Confetti error:", error)
    }
  }, [])

  const api = useMemo<ConfettiRef>(() => ({ fire }), [fire])

  useImperativeHandle(ref, () => api, [api])

  useEffect(() => {
    if (!manualstart) {
      void fire()
    }
  }, [manualstart, fire])

  return (
    <ConfettiContext.Provider value={api}>
      <canvas
        ref={canvasNodeRef}
        aria-hidden="true"
        className={cn("pointer-events-none", className)}
        {...rest}
      />
      {children}
    </ConfettiContext.Provider>
  )
})

ConfettiComponent.displayName = "Confetti"

export const Confetti = ConfettiComponent
