'use client';

/*
 * Animated Number (Motion Primitives, Julien Thibeaut).
 * Listed on 21st.dev as @ibelick/animated-number (https://21st.dev/@ibelick/components/animated-number);
 * source taken from the author's own registry: Motion Primitives (motion-primitives.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - added an optional `format` prop. Upstream always printed Math.round(n).toLocaleString(), which cannot show
 *    cents or a currency sign; the default is unchanged except that the locale is pinned to "en-US" so the server
 *    render and the browser agree.
 *  - the motion component is resolved once per tag at module level instead of calling motion.create() on every
 *    render (React Compiler lint), and JSX is imported as a type (React 19 has no global JSX namespace).
 *  - prefers-reduced-motion: the value jumps to its target instead of springing.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import { cn } from '@/lib/utils';
import {
  motion,
  type MotionValue,
  type SpringOptions,
  useSpring,
  useTransform,
} from 'motion/react';
import { usePrefersReducedMotion } from './use-prefers-reduced-motion';
import {
  useEffect,
  type ComponentType,
  type ElementType,
  type JSX,
} from 'react';

export type AnimatedNumberProps = {
  value: number;
  className?: string;
  springOptions?: SpringOptions;
  as?: ElementType;
  /** Turns the in-between value into text. Default: whole number with en-US grouping. */
  format?: (value: number) => string;
};

type MotionTag = ComponentType<{
  className?: string;
  children?: MotionValue<string>;
}>;
const motionTags = new Map<ElementType, MotionTag>();

/** One motion component per tag, created on first use and reused. */
function motionTag(tag: ElementType): MotionTag {
  let found = motionTags.get(tag);
  if (!found) {
    found = motion.create(
      tag as keyof JSX.IntrinsicElements
    ) as unknown as MotionTag;
    motionTags.set(tag, found);
  }
  return found;
}

const defaultFormat = (value: number) =>
  Math.round(value).toLocaleString('en-US');

export function AnimatedNumber({
  value,
  className,
  springOptions,
  as = 'span',
  format = defaultFormat,
}: AnimatedNumberProps) {
  const reduceMotion = usePrefersReducedMotion();

  const spring = useSpring(value, springOptions);
  const display = useTransform(spring, (current) => format(current));

  useEffect(() => {
    if (reduceMotion) {
      spring.jump(value);
    } else {
      spring.set(value);
    }
  }, [spring, value, reduceMotion]);

  // The MotionValue is the child: motion writes its text straight to the DOM, with no React re-render per frame.
  const MotionComponent = motionTag(as);
  return (
    // eslint-disable-next-line react-hooks/static-components -- motionTag() returns the cached module-level component for this tag, never a new one per render
    <MotionComponent className={cn('tabular-nums', className)}>
      {display}
    </MotionComponent>
  );
}
