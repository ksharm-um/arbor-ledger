/**
 * Shimmer Button (Magic UI)
 * Source: https://magicui.design/r/shimmer-button.json (repo magicuidesign/magicui, registry/magicui/shimmer-button.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Theme aware palette from useTheme() (upstream: black face, white spark, white text, for a dark page only).
 *   paper:   face var(--btn-bg) (ink), text on-invert, spark var(--leaf)
 *   console: face var(--raised), text ink, spark var(--accent)   (a lime face would swallow the lime spark)
 *   `background` and `shimmerColor` still override and accept var(--token).
 * - borderRadius defaults to the control radius var(--r-ctl) (upstream: 100px); the inner highlight follows it.
 * - Keyframes renamed magicui-shimmer-slide / magicui-spin-around in styles/vendor-magicui.css; the utilities are
 *   still `animate-shimmer-slide` and `animate-spin-around`.
 * - The decorative layers are aria-hidden.
 * - prefers-reduced-motion: CSS animation; the global rule in app/globals.css parks the spark.
 */
"use client"

import React, { type ComponentPropsWithoutRef, type CSSProperties } from "react"

import { useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

export interface ShimmerButtonProps extends ComponentPropsWithoutRef<"button"> {
  shimmerColor?: string
  shimmerSize?: string
  borderRadius?: string
  shimmerDuration?: string
  background?: string
  className?: string
  children?: React.ReactNode
}

export const ShimmerButton = React.forwardRef<
  HTMLButtonElement,
  ShimmerButtonProps
>(
  (
    {
      shimmerColor: shimmerColorProp,
      shimmerSize = "0.05em",
      shimmerDuration = "3s",
      borderRadius = "var(--r-ctl)",
      background: backgroundProp,
      className,
      children,
      ...props
    },
    ref
  ) => {
    const dark = useTheme() === "console"
    const shimmerColor =
      shimmerColorProp ?? (dark ? "var(--accent)" : "var(--leaf)")
    const background = backgroundProp ?? (dark ? "var(--raised)" : "var(--btn-bg)")

    return (
      <button
        style={
          {
            "--spread": "90deg",
            "--shimmer-color": shimmerColor,
            "--radius": borderRadius,
            "--speed": shimmerDuration,
            "--cut": shimmerSize,
            "--bg": background,
          } as CSSProperties
        }
        className={cn(
          "group text-on-invert dark:text-ink relative z-0 flex cursor-pointer items-center justify-center overflow-hidden [border-radius:var(--radius)] border border-white/10 px-6 py-3 whitespace-nowrap [background:var(--bg)]",
          "transform-gpu transition-transform duration-300 ease-in-out active:translate-y-px",
          className
        )}
        ref={ref}
        {...props}
      >
        {/* spark container */}
        <div
          aria-hidden="true"
          className={cn(
            "-z-30 blur-[2px]",
            "@container-[size] absolute inset-0 overflow-visible"
          )}
        >
          {/* spark */}
          <div className="animate-shimmer-slide absolute inset-0 aspect-[1] h-[100cqh] rounded-none [mask:none]">
            {/* spark before */}
            <div className="animate-spin-around absolute -inset-full w-auto [translate:0_0] rotate-0 [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))]" />
          </div>
        </div>
        {children}

        {/* Highlight */}
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 size-full",

            "[border-radius:var(--radius)] px-4 py-1.5 text-sm font-medium shadow-[inset_0_-8px_10px_rgb(255_255_255/0.12)]",

            // transition
            "transform-gpu transition-all duration-300 ease-in-out",

            // on hover
            "group-hover:shadow-[inset_0_-6px_10px_rgb(255_255_255/0.25)]",

            // on click
            "group-active:shadow-[inset_0_-10px_10px_rgb(255_255_255/0.25)]"
          )}
        />

        {/* backdrop */}
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-(--cut) -z-20 [border-radius:var(--radius)] [background:var(--bg)]"
          )}
        />
      </button>
    )
  }
)

ShimmerButton.displayName = "ShimmerButton"
