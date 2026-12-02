"use client";

/**
 * A section of the landing page below the hero: a small label, the title, one line of description, then the content.
 * `split` puts the heading in a narrow column beside the content on wide screens. The whole section fades in once as
 * it scrolls into view (Magic UI BlurFade); with reduced motion it is simply there.
 */
import type { ReactNode } from "react";
import { BlurFade } from "@/components/vendor/magicui/blur-fade";
import { cn } from "@/lib/utils";

export function LandingSection({
  id,
  label,
  title,
  description,
  layout = "stack",
  children,
  className,
}: {
  id: string;
  label: string;
  title: ReactNode;
  description?: ReactNode;
  layout?: "stack" | "split";
  children: ReactNode;
  className?: string;
}) {
  const split = layout === "split";
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("scroll-mt-16 py-16 sm:py-20", className)}>
      <BlurFade
        inView
        inViewMargin="-80px"
        direction="up"
        offset={12}
        blur="4px"
        duration={0.45}
        className={split ? "grid gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16" : undefined}
      >
        <header className="max-w-2xl">
          <p className="ui-label">{label}</p>
          <h2
            id={`${id}-title`}
            className="mt-3 text-balance text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[2.125rem]"
          >
            {title}
          </h2>
          {description ? <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-2">{description}</p> : null}
        </header>
        <div className={split ? "min-w-0 lg:pt-1" : "mt-10 sm:mt-12"}>{children}</div>
      </BlurFade>
    </section>
  );
}
