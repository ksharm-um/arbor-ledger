/*
 * PaperStack
 * Adapted from Uiverse.io by Spacious74 (black-dragon-31), https://uiverse.io/Spacious74/black-dragon-31, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React component: the top card holds any content and sizes itself; the sheets behind are decorative
 *   - the neon-on-black look (glow text, radial gradient, grey border) is gone: sheets are the surface token
 *     stepped towards the canvas, with the kit's hairline and card radius
 *   - sheets peek out below by default (a pile of documents) or above (`edge="top"`, as in the original)
 *   - fixed 340 x 120 px boxes and negative margins replaced by fluid insets; 0, 1 or 2 sheets
 *   - `interactive` loosens the pile on hover / focus-within; scoped uv-stack-* classes
 */
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PaperStackProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  children: ReactNode;
  /** how many sheets show behind the card (say "there is more than one document here") */
  sheets?: 0 | 1 | 2;
  /** which edge the sheets peek out from */
  edge?: "bottom" | "top";
  /** loosen the pile on hover / keyboard focus; use it when the card contains a link or is itself clickable */
  interactive?: boolean;
  /** classes for the top card (padding, layout); `className` goes on the outer wrapper */
  cardClassName?: string;
};

export function PaperStack({ children, sheets = 2, edge = "bottom", interactive = false, className, cardClassName, style, ...rest }: PaperStackProps) {
  return (
    <div
      {...rest}
      className={cn("uv-stack", className)}
      data-edge={edge}
      data-interactive={interactive || undefined}
      style={{ ...style, "--uv-stack-n": sheets } as CSSProperties}
    >
      {sheets >= 2 ? <span className="uv-stack-sheet uv-stack-sheet-2" aria-hidden="true" /> : null}
      {sheets >= 1 ? <span className="uv-stack-sheet uv-stack-sheet-1" aria-hidden="true" /> : null}
      <div className={cn("uv-stack-top", cardClassName)}>{children}</div>
    </div>
  );
}
