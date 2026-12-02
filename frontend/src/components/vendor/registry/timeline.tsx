"use client";

/*
 * Timeline (Aceternity UI, Manu Arora): a vertical timeline whose line is drawn by scrolling.
 * Listed on 21st.dev as @manuarora700/timeline (https://21st.dev/@manuarora700/components/timeline);
 * source taken from the author's own registry: Aceternity UI (ui.aceternity.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - removed the demo header that was hard-coded inside the component ("Changelog from my journey ..."). Put your
 *    own heading above it.
 *  - colours: white / black / neutral became tokens. The backing colour behind each dot is the variable
 *    --reg-timeline-bg (default var(--canvas)); on a card pass className="[--reg-timeline-bg:var(--surface)]".
 *    The progress line was a purple-to-blue gradient; it is var(--accent) fading out. Both lines are written as
 *    plain linear-gradients because `var(--tw-gradient-stops)` is not valid outside a Tailwind 4 gradient utility.
 *    Titles use the kit's ui-title (the theme's title font, weight and tracking) in ink-3.
 *  - added `scrollContainer`: the portals scroll an inner element, not the window, and useScroll has to be told.
 *  - added `compact` (off by default): small titles above the content and 24px rows, for an audit trail in a
 *    panel. The default layout is upstream's, at upstream's sizes.
 *  - added `className`.
 *  - the height is observed (ResizeObserver) instead of read once in an effect (react-hooks/set-state-in-effect).
 *  - prefers-reduced-motion: the line is fully drawn.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import {
  useScroll,
  useTransform,
  motion,
} from "motion/react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";
import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface TimelineEntry {
  title: string;
  content: React.ReactNode;
}

export interface TimelineProps {
  data: TimelineEntry[];
  className?: string;
  /** Tighter rows with small titles above the content, for panels (audit trail). Default: the roomy upstream layout. */
  compact?: boolean;
  /** The element that scrolls, when it is not the window. It needs a non-static position. */
  scrollContainer?: React.RefObject<HTMLElement | null>;
}

export const Timeline = ({
  data,
  className,
  compact = false,
  scrollContainer,
}: TimelineProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Upstream measured once on mount; observing keeps the line right when content loads or wraps.
    const observer = new ResizeObserver(() => {
      setHeight(el.getBoundingClientRect().height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    container: scrollContainer,
    offset: ["start 10%", "end 50%"],
  });

  const heightTransform = useTransform(scrollYProgress, [0, 1], [0, height]);
  const opacityTransform = useTransform(scrollYProgress, [0, 0.1], [0, 1]);

  return (
    <div
      className={cn(
        "w-full bg-[var(--reg-timeline-bg)] font-sans [--reg-timeline-bg:var(--canvas)]",
        !compact && "md:px-10",
        className
      )}
      ref={containerRef}
    >
      <div
        ref={ref}
        className={cn(
          "relative mx-auto max-w-7xl",
          compact ? "pb-6" : "pb-20"
        )}
      >
        {data.map((item, index) => (
          <div
            key={index}
            className={cn(
              "flex justify-start",
              compact ? "pt-6" : "pt-10 md:gap-10 md:pt-40"
            )}
          >
            <div
              className={cn(
                "sticky z-40 flex flex-col items-center self-start",
                compact
                  ? "top-4"
                  : "top-40 max-w-xs md:w-full md:flex-row lg:max-w-sm"
              )}
            >
              <div
                className={cn(
                  "absolute flex items-center justify-center rounded-full bg-[var(--reg-timeline-bg)]",
                  compact ? "left-1 size-6" : "left-3 h-10 w-10 md:left-3"
                )}
              >
                <div
                  className={cn(
                    "rounded-full border border-line-2 bg-well",
                    compact ? "size-2.5" : "h-4 w-4 p-2"
                  )}
                />
              </div>
              {!compact && (
                <h3 className="ui-title hidden text-xl text-ink-3 md:block md:pl-20 md:text-5xl">
                  {item.title}
                </h3>
              )}
            </div>

            <div
              className={cn(
                "relative w-full pr-4",
                compact ? "pl-11" : "pl-20 md:pl-4"
              )}
            >
              <h3
                className={cn(
                  "block text-left",
                  compact
                    ? "mb-1.5 text-sm leading-6 font-medium text-ink"
                    : "ui-title mb-4 text-2xl text-ink-3 md:hidden"
                )}
              >
                {item.title}
              </h3>
              {item.content}{" "}
            </div>
          </div>
        ))}
        <div
          style={{
            height: height + "px",
          }}
          className={cn(
            "absolute top-0 w-[2px] overflow-hidden bg-[linear-gradient(to_bottom,transparent_0%,var(--line-2)_50%,transparent_99%)] [mask-image:linear-gradient(to_bottom,transparent_0%,black_10%,black_90%,transparent_100%)]",
            compact ? "left-[15px]" : "left-8 md:left-8"
          )}
        >
          <motion.div
            style={{
              height: reduceMotion ? height : heightTransform,
              opacity: reduceMotion ? 1 : opacityTransform,
            }}
            className="absolute inset-x-0 top-0 w-[2px] rounded-full bg-[linear-gradient(to_top,var(--accent)_0%,var(--accent)_10%,transparent_100%)]"
          />
        </div>
      </div>
    </div>
  );
};
