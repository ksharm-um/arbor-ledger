'use client';

/*
 * Text Shimmer (Motion Primitives, Julien Thibeaut).
 * Listed on 21st.dev as @ibelick/text-shimmer (https://21st.dev/@ibelick/components/text-shimmer);
 * source taken from the author's own registry: Motion Primitives (motion-primitives.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - colours: the zinc / black / white hexes became tokens (--base-color: var(--ink-3), --base-gradient-color:
 *    var(--ink)), so one definition serves both themes and the `dark:` duplicates are gone. Override either
 *    variable through className, e.g. "[--base-gradient-color:var(--accent-fg)]".
 *  - the motion component is resolved once per tag at module level instead of calling motion.create() on every
 *    render (React Compiler lint: no components created during render).
 *  - prefers-reduced-motion: renders the plain text in the base colour, no sweep.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import React, { useMemo, type JSX } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from './use-prefers-reduced-motion';
import { cn } from '@/lib/utils';

export type TextShimmerProps = {
  children: string;
  as?: React.ElementType;
  className?: string;
  duration?: number;
  spread?: number;
};

type MotionTag = React.ComponentType<Record<string, unknown>>;
const motionTags = new Map<React.ElementType, MotionTag>();

/** One motion component per tag, created on first use and reused. */
function motionTag(tag: React.ElementType): MotionTag {
  let found = motionTags.get(tag);
  if (!found) {
    found = motion.create(
      tag as keyof JSX.IntrinsicElements
    ) as unknown as MotionTag;
    motionTags.set(tag, found);
  }
  return found;
}

function TextShimmerComponent({
  children,
  as: Component = 'p',
  className,
  duration = 2,
  spread = 2,
}: TextShimmerProps) {
  const reduceMotion = usePrefersReducedMotion();

  const dynamicSpread = useMemo(() => {
    return children.length * spread;
  }, [children, spread]);

  if (reduceMotion) {
    return React.createElement(
      Component,
      { className: cn('relative inline-block text-ink-3', className) },
      children
    );
  }

  return React.createElement(
    motionTag(Component),
    {
      className: cn(
        'relative inline-block bg-[length:250%_100%,auto] bg-clip-text',
        'text-transparent [--base-color:var(--ink-3)] [--base-gradient-color:var(--ink)]',
        '[background-repeat:no-repeat,padding-box] [--bg:linear-gradient(90deg,#0000_calc(50%-var(--spread)),var(--base-gradient-color),#0000_calc(50%+var(--spread)))]',
        className
      ),
      initial: { backgroundPosition: '100% center' },
      animate: { backgroundPosition: '0% center' },
      transition: {
        repeat: Infinity,
        duration,
        ease: 'linear',
      },
      style: {
        '--spread': `${dynamicSpread}px`,
        backgroundImage: `var(--bg), linear-gradient(var(--base-color), var(--base-color))`,
      } as React.CSSProperties,
    },
    children
  );
}

export const TextShimmer = React.memo(TextShimmerComponent);
