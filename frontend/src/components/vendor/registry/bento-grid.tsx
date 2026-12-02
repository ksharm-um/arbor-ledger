/*
 * Bento Grid (Aceternity UI, Manu Arora).
 * Listed on 21st.dev as @manuarora700/bento-grid (https://21st.dev/@manuarora700/components/bento-grid);
 * source taken from the author's own registry: Aceternity UI (ui.aceternity.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - colours: border-neutral-200 / bg-white / dark:bg-black / dark:border-white/[0.2] became border-line /
 *    bg-surface; titles text-ink, descriptions text-ink-3 (one definition, both themes).
 *  - shape and depth: rounded-xl became rounded-[var(--r-card)]; `shadow-input` (an Aceternity theme shadow that
 *    does not exist here) and hover:shadow-xl became shadow-card and hover:shadow-pop, with the border stepping
 *    up to line-2 on hover.
 *  - the hover nudge of the text block is switched off under prefers-reduced-motion.
 *  - no hooks, no "use client": usable from Server Components too.
 */
import { cn } from "@/lib/utils";

export const BentoGrid = ({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        "mx-auto grid max-w-7xl grid-cols-1 gap-4 md:auto-rows-[18rem] md:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem = ({
  className,
  title,
  description,
  header,
  icon,
}: {
  className?: string;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  header?: React.ReactNode;
  icon?: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        "group/bento shadow-card row-span-1 flex flex-col justify-between space-y-4 rounded-[var(--r-card)] border border-line bg-surface p-4 transition duration-200 hover:border-line-2 hover:shadow-pop",
        className,
      )}
    >
      {header}
      <div className="transition duration-200 group-hover/bento:translate-x-2 motion-reduce:transform-none">
        {icon}
        <div className="mt-2 mb-2 font-sans font-bold text-ink">
          {title}
        </div>
        <div className="font-sans text-xs font-normal text-ink-3">
          {description}
        </div>
      </div>
    </div>
  );
};
