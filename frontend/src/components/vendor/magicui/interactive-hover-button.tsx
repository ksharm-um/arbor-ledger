/**
 * Interactive Hover Button (Magic UI)
 * Source: https://magicui.design/r/interactive-hover-button.json (repo magicuidesign/magicui, registry/magicui/interactive-hover-button.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Tokens: bg-surface face, border-line-2 (Tailwind 4's bare `border` would be currentColor), text-ink, and the
 *   control radius var(--r-ctl) (upstream: bg-background, rounded-full). The fill that sweeps in is the primary
 *   button colour (bg-primary / text-primary-foreground = ink on paper, lime on the console), as upstream.
 * - Accessibility: the hover state also applies on keyboard focus (group-focus-visible), and the arrow is aria-hidden.
 *   The duplicated label used for the animation is aria-hidden so the name is read once.
 * - prefers-reduced-motion: CSS transitions only; the global rule in app/globals.css makes the swap instant.
 */
import { ArrowRight } from "lucide-react"

import { cn } from "@/lib/utils"

export function InteractiveHoverButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "group border-line-2 bg-surface text-ink relative w-auto cursor-pointer overflow-hidden rounded-[var(--r-ctl)] border p-2 px-6 text-center font-semibold",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-center gap-2">
        <div className="bg-primary h-2 w-2 rounded-full transition-all duration-300 group-hover:scale-[100.8] group-focus-visible:scale-[100.8]"></div>
        <span className="inline-block transition-all duration-300 group-hover:translate-x-12 group-hover:opacity-0 group-focus-visible:translate-x-12 group-focus-visible:opacity-0">
          {children}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="text-primary-foreground absolute top-0 z-10 flex h-full w-full translate-x-12 items-center justify-center gap-2 opacity-0 transition-all duration-300 group-hover:-translate-x-5 group-hover:opacity-100 group-focus-visible:-translate-x-5 group-focus-visible:opacity-100"
      >
        <span>{children}</span>
        <ArrowRight />
      </div>
    </button>
  )
}
