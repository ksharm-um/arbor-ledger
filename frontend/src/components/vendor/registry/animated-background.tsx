'use client';

/*
 * Animated Background (Motion Primitives, Julien Thibeaut). The 21st.dev listing calls it "Animated Tabs".
 * Listed on 21st.dev as @ibelick/animated-tabs (https://21st.dev/@ibelick/components/animated-tabs);
 * source taken from the author's own registry: Motion Primitives (motion-primitives.com), item
 * "animated-background"; licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - typed the children instead of `any` (strict TypeScript / no-explicit-any).
 *  - `defaultValue` is synced while rendering rather than in an effect (react-hooks/set-state-in-effect); the
 *    behaviour is the same: a changed `defaultValue` moves the pill.
 *  - wrapped in <MotionConfig reducedMotion="user">, so with prefers-reduced-motion the pill changes place
 *    without gliding.
 *  - no colours upstream: the pill takes its look from `className`. Use tokens (see docs/vendor/registry.md).
 */
import { cn } from '@/lib/utils';
import {
  AnimatePresence,
  MotionConfig,
  type Transition,
  motion,
} from 'motion/react';
import {
  Children,
  cloneElement,
  type ReactElement,
  type ReactNode,
  useState,
  useId,
} from 'react';

type AnimatedBackgroundChild = ReactElement<{
  'data-id': string;
  'data-checked'?: 'true' | 'false';
  className?: string;
  children?: ReactNode;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}>;

export type AnimatedBackgroundProps = {
  children: AnimatedBackgroundChild[] | AnimatedBackgroundChild;
  defaultValue?: string;
  onValueChange?: (newActiveId: string | null) => void;
  className?: string;
  transition?: Transition;
  enableHover?: boolean;
};

export function AnimatedBackground({
  children,
  defaultValue,
  onValueChange,
  className,
  transition,
  enableHover = false,
}: AnimatedBackgroundProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const uniqueId = useId();

  const handleSetActiveId = (id: string | null) => {
    setActiveId(id);

    if (onValueChange) {
      onValueChange(id);
    }
  };

  // Follow `defaultValue` when the parent changes it (upstream did this in an effect).
  const [syncedDefault, setSyncedDefault] = useState<string | undefined>(
    undefined
  );
  if (defaultValue !== syncedDefault) {
    setSyncedDefault(defaultValue);
    if (defaultValue !== undefined) {
      setActiveId(defaultValue);
    }
  }

  const items = Children.map(children, (child: AnimatedBackgroundChild, index) => {
    const id = child.props['data-id'];

    const interactionProps = enableHover
      ? {
          onMouseEnter: () => handleSetActiveId(id),
          onMouseLeave: () => handleSetActiveId(null),
        }
      : {
          onClick: () => handleSetActiveId(id),
        };

    return cloneElement(
      child,
      {
        key: index,
        className: cn('relative inline-flex', child.props.className),
        'data-checked': activeId === id ? 'true' : 'false',
        ...interactionProps,
      },
      <>
        <AnimatePresence initial={false}>
          {activeId === id && (
            <motion.div
              layoutId={`background-${uniqueId}`}
              className={cn('absolute inset-0', className)}
              transition={transition}
              initial={{ opacity: defaultValue ? 1 : 0 }}
              animate={{
                opacity: 1,
              }}
              exit={{
                opacity: 0,
              }}
            />
          )}
        </AnimatePresence>
        <div className='z-10'>{child.props.children}</div>
      </>
    );
  });

  return <MotionConfig reducedMotion='user'>{items}</MotionConfig>;
}
