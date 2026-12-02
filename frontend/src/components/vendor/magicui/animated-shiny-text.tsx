/**
 * Animated Shiny Text (Magic UI)
 * Source: https://magicui.design/r/animated-shiny-text.json (repo magicuidesign/magicui, registry/magicui/animated-shiny-text.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Colour: the text rests at text-ink-2/70 and the glint is the ink token (via-ink/80), so it works in both themes
 *   (upstream: neutral-600 / neutral-400 text with a black / white glint behind a `dark:` switch).
 * - Keyframes renamed magicui-shiny-text in styles/vendor-magicui.css; the utility is still `animate-shiny-text`.
 * - prefers-reduced-motion: the glint is removed (motion-reduce:bg-none) and the text keeps its resting colour.
 */
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type FC,
} from "react"

import { cn } from "@/lib/utils"

export interface AnimatedShinyTextProps extends ComponentPropsWithoutRef<"span"> {
  shimmerWidth?: number
}

export const AnimatedShinyText: FC<AnimatedShinyTextProps> = ({
  children,
  className,
  shimmerWidth = 100,
  ...props
}) => {
  return (
    <span
      style={
        {
          "--shiny-width": `${shimmerWidth}px`,
        } as CSSProperties
      }
      className={cn(
        "text-ink-2/70 mx-auto max-w-md",

        // Shine effect
        "animate-shiny-text bg-size-[var(--shiny-width)_100%] bg-clip-text bg-position-[0_0] bg-no-repeat [transition:background-position_1s_cubic-bezier(.6,.6,0,1)_infinite]",

        // Shine gradient
        "via-ink/80 bg-linear-to-r from-transparent via-50% to-transparent motion-reduce:bg-none",

        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
