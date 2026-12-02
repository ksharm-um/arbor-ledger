"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { TONE_CLASS, type Tone } from "./tone";

export type BadgeTone = Tone;

/** Small status pill. Always pair the tone with a label (never color alone). */
export function Badge({
  tone = "slate",
  children,
  icon,
  dot,
  className,
  title,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  icon?: ReactNode;
  /** leading colored dot */
  dot?: boolean;
  className?: string;
  /** native tooltip */
  title?: string;
}) {
  return (
    <span title={title} className={cn("ui-badge", TONE_CLASS[tone] ?? TONE_CLASS.slate, className)}>
      {dot ? <span aria-hidden="true" className="ui-badge-dot" /> : null}
      {icon ? (
        <span aria-hidden="true" className="ui-badge-icon">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
