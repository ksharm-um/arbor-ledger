"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/format";

/** Page title block: optional eyebrow, h1, subtitle and right-aligned actions (wraps under the title on mobile). */
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** a small plain label above the title (a period, a section); no marker, which would read as a status */
  eyebrow?: string;
  className?: string;
}) {
  return (
    <header className={cn("mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-6", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="ui-label mb-2.5">{eyebrow}</p> : null}
        <h1 className="ui-title text-[calc(1.375rem*var(--title-scale))] sm:text-[calc(1.75rem*var(--title-scale))]">{title}</h1>
        {/* pretty wrapping: no one-word last line */}
        {subtitle ? <div className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-ink-3">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
