/**
 * Backlight (Magic UI)
 * Source: https://magicui.design/r/backlight.json (repo magicuidesign/magicui, registry/magicui/backlight.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - None to the code. It has no colours of its own: the glow is the child's own pixels, blurred and saturated by an
 *   svg filter, so it is whatever colour the media is. No animation.
 */
import { useId, type ReactElement } from "react"

type BacklightProps = {
  children?: ReactElement
  className?: string
  blur?: number
}

export function Backlight({ blur = 20, children, className }: BacklightProps) {
  const id = useId()

  return (
    <div className={className}>
      <svg width="0" height="0" aria-hidden="true">
        <filter id={id} y="-50%" x="-50%" width="200%" height="200%">
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation={blur}
            result="blurred"
          ></feGaussianBlur>
          <feColorMatrix
            type="saturate"
            in="blurred"
            values="4"
          ></feColorMatrix>
          <feComposite in="SourceGraphic" operator="over"></feComposite>
        </filter>
      </svg>

      <div style={{ filter: `url(#${id})` }}>{children}</div>
    </div>
  )
}
