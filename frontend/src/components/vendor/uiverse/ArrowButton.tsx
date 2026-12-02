"use client";

/*
 * ArrowButton
 * Adapted from Uiverse.io by satyamchaudharydev (modern-sheep-10), https://uiverse.io/satyamchaudharydev/modern-sheep-10,
 * MIT licence. Re-implemented for Arbor Ledger:
 *   - React component over a native <button>; renders a link (next/link or <a>) when `href` is given
 *   - the CSS-border arrow is now an inline SVG (chevron + shaft) so it stays crisp at every size
 *   - brand purple / black hover replaced by the --btn-* tokens; `secondary` and `plain` variants added
 *   - three sizes matching the kit's control heights, scoped uv-arrow-* classes (styles/vendor-uiverse.css)
 *   - the arrow also plays on :focus-visible; visible focus ring; disabled state; transitions stop under reduced motion
 */
import { cn } from "@/lib/utils";
import { Pressable, type PressableProps } from "./pressable";

export type ArrowButtonProps = PressableProps & {
  /** "primary": the theme's main button colours. "secondary": surface + hairline. "plain": text link in the accent. */
  variant?: "primary" | "secondary" | "plain";
  size?: "sm" | "md" | "lg";
  /** full width */
  block?: boolean;
};

export function ArrowButton({ variant = "primary", size = "md", block = false, className, children, ...rest }: ArrowButtonProps) {
  return (
    <Pressable
      {...rest}
      className={cn("uv-arrow", `uv-arrow-${variant}`, size !== "md" && `uv-arrow-${size}`, block && "uv-arrow-block", className)}
    >
      <span>{children}</span>
      <span className="uv-arrow-icon" aria-hidden="true">
        <svg viewBox="0 0 16 10">
          <path className="uv-arrow-shaft" d="M2 5h11" />
          <path className="uv-arrow-tip" d="M9.5 1.5 13 5 9.5 8.5" />
        </svg>
      </span>
    </Pressable>
  );
}
