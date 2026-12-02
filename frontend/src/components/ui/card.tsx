"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/format";

// ───────────────────────────── Card ─────────────────────────────
export type CardProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "className"> & {
  className?: string;
  children: ReactNode;
  /** inner padding; pass false for edge-to-edge content such as tables. Default true. */
  padded?: boolean;
};

/** Themed surface with a hairline border. Any utility in `className` overrides the defaults. */
export function Card({ className, children, padded = true, ...rest }: CardProps) {
  return (
    <div {...rest} className={cn("ui-card", padded && "ui-card-pad", className)}>
      {children}
    </div>
  );
}

// ───────────────────────────── CardHeader ─────────────────────────────
/**
 * Title (+ subtitle, icon) with an optional action on the right. The title keeps at least 16rem: when the card is
 * too narrow for both on one row (phones, narrow columns), the action wraps under the title instead of squeezing it,
 * and a long action wraps its own buttons rather than overflow the card.
 */
export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
  inset,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
  /** use inside `<Card padded={false}>`: adds its own padding and a divider under the header */
  inset?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-4 gap-y-2",
        inset ? "border-b border-line px-4 py-3.5 sm:px-5" : "mb-4",
        className,
      )}
    >
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
        {icon ? (
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-ink-3 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-5 tracking-tight text-ink">{title}</h3>
          {subtitle ? <div className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{subtitle}</div> : null}
        </div>
      </div>
      {action ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
