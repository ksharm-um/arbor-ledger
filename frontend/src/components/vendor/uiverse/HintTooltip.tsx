"use client";

/*
 * HintTooltip
 * Adapted from Uiverse.io by Cksunandh (afraid-snail-51), https://uiverse.io/Cksunandh/afraid-snail-51, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React wrapper around any trigger; the bubble is a role="tooltip" element wired with aria-describedby
 *   - shows on hover AND on keyboard focus (:focus-visible), stays open while the pointer is on the bubble,
 *     and closes on Escape (WCAG 1.4.13)
 *   - the green pill became a compact bubble: ink on paper, raised panel on the console (read from useTheme())
 *   - `side` top / bottom and `align` start / center / end; scoped uv-hint-* classes
 *   - plain-text children get a focusable, dotted-underlined wrapper; transitions stop under reduced motion
 */
import { cloneElement, isValidElement, useId, useState, type ReactElement, type ReactNode } from "react";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export type HintTooltipProps = {
  /** the bubble; keep it to a sentence */
  content: ReactNode;
  /** the trigger: a focusable element (button, link, input) or plain text */
  children: ReactNode;
  side?: "top" | "bottom";
  /** which edge of the trigger the bubble lines up with; use "start" / "end" near the edge of a scroll container */
  align?: "start" | "center" | "end";
  /** make the wrapper itself keyboard-focusable; set it when the trigger is an element that cannot take focus (a badge, an icon) */
  focusable?: boolean;
  className?: string;
};

type Describable = { "aria-describedby"?: string };

export function HintTooltip({ content, children, side = "top", align = "center", focusable, className }: HintTooltipProps) {
  const id = useId();
  const theme = useTheme();
  const [dismissed, setDismissed] = useState(false);

  const isElement = isValidElement<Describable>(children);
  const wrapperFocusable = focusable ?? !isElement;
  const trigger =
    isElement && !wrapperFocusable
      ? cloneElement(children as ReactElement<Describable>, {
          "aria-describedby": [(children as ReactElement<Describable>).props["aria-describedby"], id].filter(Boolean).join(" "),
        })
      : children;

  return (
    <span
      className={cn("uv-hint", className)}
      data-side={side}
      data-align={align}
      data-tone={theme}
      data-plain={!isElement || undefined}
      data-dismissed={dismissed || undefined}
      tabIndex={wrapperFocusable ? 0 : undefined}
      aria-describedby={wrapperFocusable ? id : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDismissed(true);
      }}
      onPointerLeave={() => setDismissed(false)}
      onBlur={() => setDismissed(false)}
    >
      {trigger}
      <span id={id} role="tooltip" className="uv-hint-tip">
        {content}
      </span>
    </span>
  );
}
