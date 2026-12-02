'use client';

/*
 * Spotlight (Motion Primitives, Julien Thibeaut): a soft light that follows the cursor inside its parent.
 * Exported here as CursorSpotlight, because Aceternity's Spotlight (./spotlight.tsx) has the same name.
 * Listed on 21st.dev as @ibelick/spotlight (https://21st.dev/@ibelick/components/spotlight);
 * source taken from the author's own registry: Motion Primitives (motion-primitives.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - renamed Spotlight -> CursorSpotlight and SpotlightProps -> CursorSpotlightProps (name clash, see above).
 *  - colour: the zinc gradient stops became one hue, var(--accent) fading out, written as a plain radial-gradient.
 *    Upstream went through `var(--tw-gradient-stops)`, which is not valid outside a Tailwind 4 gradient utility.
 *    Recolour with className, e.g. "[--reg-spot:var(--ink)]".
 *  - the parent element is found and wired up in one effect instead of being copied into state first
 *    (react-hooks/set-state-in-effect). As upstream, the parent gets position: relative and overflow: hidden.
 *  - aria-hidden: decoration only.
 *  - prefers-reduced-motion: the light jumps to the cursor instead of springing after it.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import React, { useRef, useState, useEffect } from 'react';
import {
  motion,
  useSpring,
  useTransform,
  type SpringOptions,
} from 'motion/react';
import { usePrefersReducedMotion } from './use-prefers-reduced-motion';
import { cn } from '@/lib/utils';

export type CursorSpotlightProps = {
  className?: string;
  size?: number;
  springOptions?: SpringOptions;
};

export function CursorSpotlight({
  className,
  size = 200,
  springOptions = { bounce: 0 },
}: CursorSpotlightProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const reduceMotion = usePrefersReducedMotion();

  const mouseX = useSpring(0, springOptions);
  const mouseY = useSpring(0, springOptions);

  const spotlightLeft = useTransform(mouseX, (x) => `${x - size / 2}px`);
  const spotlightTop = useTransform(mouseY, (y) => `${y - size / 2}px`);

  useEffect(() => {
    const parentElement = containerRef.current?.parentElement;
    if (!parentElement) return;

    parentElement.style.position = 'relative';
    parentElement.style.overflow = 'hidden';

    const handleMouseMove = (event: MouseEvent) => {
      const { left, top } = parentElement.getBoundingClientRect();
      if (reduceMotion) {
        mouseX.jump(event.clientX - left);
        mouseY.jump(event.clientY - top);
      } else {
        mouseX.set(event.clientX - left);
        mouseY.set(event.clientY - top);
      }
    };

    const abortController = new AbortController();

    parentElement.addEventListener('mousemove', handleMouseMove, {
      signal: abortController.signal,
    });
    parentElement.addEventListener('mouseenter', () => setIsHovered(true), {
      signal: abortController.signal,
    });
    parentElement.addEventListener('mouseleave', () => setIsHovered(false), {
      signal: abortController.signal,
    });

    return () => {
      abortController.abort();
    };
  }, [mouseX, mouseY, reduceMotion]);

  return (
    <motion.div
      ref={containerRef}
      aria-hidden='true'
      className={cn(
        'pointer-events-none absolute rounded-full blur-xl transition-opacity duration-200 [--reg-spot:var(--accent)]',
        'bg-[radial-gradient(circle_at_center,color-mix(in_oklab,var(--reg-spot)_32%,transparent),color-mix(in_oklab,var(--reg-spot)_12%,transparent)_45%,transparent_80%)]',
        isHovered ? 'opacity-100' : 'opacity-0',
        className
      )}
      style={{
        width: size,
        height: size,
        left: spotlightLeft,
        top: spotlightTop,
      }}
    />
  );
}
