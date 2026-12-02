'use client';

/*
 * Sliding Number (Motion Primitives, Julien Thibeaut).
 * Listed on 21st.dev as @ibelick/sliding-number (https://21st.dev/@ibelick/components/sliding-number);
 * source taken from the author's own registry: Motion Primitives (motion-primitives.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - upstream measured each glyph with the `react-use-measure` package, which is not installed here; replaced by a
 *    small local ResizeObserver hook (useMeasuredHeight) with the same result.
 *  - the spring starts from the number itself rather than from a MotionValue created on every render.
 *  - the spring config is `as const` (strict TypeScript); the digit glyph component is named DigitGlyph rather than
 *    `Number`, which shadowed the global.
 *  - accessibility: the ten stacked glyphs per digit are aria-hidden and the real value is given once to screen
 *    readers.
 *  - prefers-reduced-motion: the plain number is rendered, no rolling.
 *  - no colours upstream: the digits inherit `color` and font from the parent.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  type MotionValue,
  motion,
  useSpring,
  useTransform,
} from 'motion/react';
import { usePrefersReducedMotion } from './use-prefers-reduced-motion';

const TRANSITION = {
  type: 'spring',
  stiffness: 280,
  damping: 18,
  mass: 0.3,
} as const;

/** Height of the element the returned ref is attached to; follows resizes (font load, zoom). */
function useMeasuredHeight<T extends HTMLElement>() {
  const [height, setHeight] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((node: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    setHeight(node.getBoundingClientRect().height);
    observer.current = new ResizeObserver(() => {
      setHeight(node.getBoundingClientRect().height);
    });
    observer.current.observe(node);
  }, []);

  return [ref, height] as const;
}

function Digit({ value, place }: { value: number; place: number }) {
  const valueRoundedToPlace = Math.floor(value / place) % 10;
  const animatedValue = useSpring(valueRoundedToPlace, TRANSITION);

  useEffect(() => {
    animatedValue.set(valueRoundedToPlace);
  }, [animatedValue, valueRoundedToPlace]);

  return (
    <div className='relative inline-block w-[1ch] overflow-x-visible overflow-y-clip leading-none tabular-nums'>
      <div className='invisible'>0</div>
      {Array.from({ length: 10 }, (_, i) => (
        <DigitGlyph key={i} mv={animatedValue} number={i} />
      ))}
    </div>
  );
}

function DigitGlyph({
  mv,
  number,
}: {
  mv: MotionValue<number>;
  number: number;
}) {
  const uniqueId = useId();
  const [ref, height] = useMeasuredHeight<HTMLSpanElement>();

  const y = useTransform(mv, (latest) => {
    if (!height) return 0;
    const placeValue = latest % 10;
    const offset = (10 + number - placeValue) % 10;
    let memo = offset * height;

    if (offset > 5) {
      memo -= 10 * height;
    }

    return memo;
  });

  // don't render the animated number until we know the height
  if (!height) {
    return (
      <span ref={ref} className='invisible absolute'>
        {number}
      </span>
    );
  }

  return (
    <motion.span
      style={{ y }}
      layoutId={`${uniqueId}-${number}`}
      className='absolute inset-0 flex items-center justify-center'
      transition={TRANSITION}
      ref={ref}
    >
      {number}
    </motion.span>
  );
}

type SlidingNumberProps = {
  value: number;
  padStart?: boolean;
  decimalSeparator?: string;
};

export function SlidingNumber({
  value,
  padStart = false,
  decimalSeparator = '.',
}: SlidingNumberProps) {
  const reduceMotion = usePrefersReducedMotion();
  const absValue = Math.abs(value);
  const [integerPart, decimalPart] = absValue.toString().split('.');
  const integerValue = parseInt(integerPart, 10);
  const paddedInteger =
    padStart && integerValue < 10 ? `0${integerPart}` : integerPart;
  const integerDigits = paddedInteger.split('');
  const integerPlaces = integerDigits.map((_, i) =>
    Math.pow(10, integerDigits.length - i - 1)
  );

  const spoken = `${value < 0 ? '-' : ''}${paddedInteger}${
    decimalPart ? `${decimalSeparator}${decimalPart}` : ''
  }`;

  if (reduceMotion) {
    return <div className='flex items-center tabular-nums'>{spoken}</div>;
  }

  return (
    <div className='flex items-center'>
      <span className='sr-only'>{spoken}</span>
      <span aria-hidden='true' className='flex items-center'>
      {value < 0 && '-'}
      {integerDigits.map((_, index) => (
        <Digit
          key={`pos-${integerPlaces[index]}`}
          value={integerValue}
          place={integerPlaces[index]}
        />
      ))}
      {decimalPart && (
        <>
          <span>{decimalSeparator}</span>
          {decimalPart.split('').map((_, index) => (
            <Digit
              key={`decimal-${index}`}
              value={parseInt(decimalPart, 10)}
              place={Math.pow(10, decimalPart.length - index - 1)}
            />
          ))}
        </>
      )}
      </span>
    </div>
  );
}
