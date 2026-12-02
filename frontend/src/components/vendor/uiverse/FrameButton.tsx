"use client";

/*
 * FrameButton
 * Adapted from Uiverse.io by garerim (odd-dragonfly-16), https://uiverse.io/garerim/odd-dragonfly-16, MIT licence.
 * Re-implemented for Arbor Ledger:
 *   - React component over a native <button>; renders a link (next/link or <a>) when `href` is given
 *   - the two scaled pseudo-element corners are now one SVG <rect> whose stroke-dasharray grows from two corner
 *     marks into the full frame, so the line keeps a constant weight and follows the control radius
 *   - a hairline base frame keeps the resting state readable as a button
 *   - #333 replaced by tokens; tone "ink" | "accent" | "danger"; three sizes; scoped uv-frame-* classes
 *   - the frame also draws on :focus-visible; visible focus ring; disabled state; transitions stop under reduced motion
 */
import { cn } from "@/lib/utils";
import { Pressable, type PressableProps } from "./pressable";

export type FrameButtonProps = PressableProps & {
  /** colour of the drawn frame and the label */
  tone?: "ink" | "accent" | "danger";
  size?: "sm" | "md" | "lg";
  /** full width */
  block?: boolean;
};

export function FrameButton({ tone = "ink", size = "md", block = false, className, children, ...rest }: FrameButtonProps) {
  return (
    <Pressable
      {...rest}
      className={cn("uv-frame", tone !== "ink" && `uv-frame-${tone}`, size !== "md" && `uv-frame-${size}`, block && "uv-frame-block", className)}
    >
      <svg className="uv-frame-svg" aria-hidden="true" focusable="false">
        <rect className="uv-frame-base" />
        <rect className="uv-frame-draw" pathLength={100} />
      </svg>
      <span className="uv-frame-label">{children}</span>
    </Pressable>
  );
}
