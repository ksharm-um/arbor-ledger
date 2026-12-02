"use client";

/**
 * The three places where the interface moves by itself or answers the pointer.
 *   WorkingBorder  a light travelling a border = a bot is working on this now   (Magic UI BorderBeam)
 *   ScanOverlay    a slow line over a document = it is being read
 *   GlowCard       a border that lights near the pointer, for the one card that matters   (React Bits SpotlightCard)
 * All three stand still with reduced motion (a resting light, a "Reading…" line, no glow) and never carry the meaning
 * alone: say it in words next to them.
 */
import { AnimatePresence, motion } from "motion/react";
import { useId, type HTMLAttributes, type ReactNode } from "react";
import { usePrefersReducedMotion } from "@/components/vendor/magicui/_shared";
import { BorderBeam } from "@/components/vendor/magicui/border-beam";
import { SpotlightCard } from "@/components/vendor/reactbits/SpotlightCard";
import { cn } from "@/lib/utils";
import type { MeterTone } from "./meters";

const TONE_COLOR: Record<MeterTone, string> = {
  accent: "var(--accent)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  info: "var(--info)",
  danger: "var(--danger)",
  muted: "var(--ink-3)",
};

/** A stable number in 0..1 from an id, so each instance keeps its own place in a shared rhythm across renders. */
function phaseOf(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) % 997;
  return hash / 997;
}

// Note for both overlays below: <AnimatePresence> must not get `initial={false}`. That flag is inherited by every
// motion component inside it, so a light or a scan line that is already on when the page loads would never move.

// ───────────────────────────── WorkingBorder ─────────────────────────────
/**
 * Wraps one card (or tile). While `active`, a light travels its border. The light is an overlay, so switching it on
 * or off never moves anything. The wrapper needs the same corner radius as what it wraps: the card radius by
 * default, anything else through `className`.
 */
export function WorkingBorder({
  active,
  children,
  tone = "accent",
  className,
  label,
  size = 72,
  duration = 6,
}: {
  active: boolean;
  children: ReactNode;
  /** accent (the default) = a bot has it. Other tones only where the light marks whose move it is. */
  tone?: MeterTone;
  className?: string;
  /** read out while active, when the content does not already say it: "Accounting bot is working on this" */
  label?: string;
  /** length of the light in px. Default 72; about 20 for a small tile. */
  size?: number;
  /** seconds per lap. Default 6. */
  duration?: number;
}) {
  const color = TONE_COLOR[tone] ?? TONE_COLOR.accent;
  const lap = Math.max(1, Number.isFinite(duration) ? duration : 6);
  // Several cards working at once start their lights at different points of the lap instead of moving in step.
  const phase = phaseOf(useId());
  return (
    <div data-working={active ? "" : undefined} className={cn("relative rounded-[var(--r-card)]", className)}>
      {children}
      <AnimatePresence>
        {active ? (
          // overflow-hidden: the travelling light is a box centred on the border, so half of it hangs outside the
          // card. Unclipped it would add to the scrollable width of the page whenever the card touches an edge.
          <motion.span
            key="beam"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            <BorderBeam size={size} duration={lap} delay={phase * lap} colorFrom={color} colorTo={color} />
          </motion.span>
        ) : null}
      </AnimatePresence>
      {active && label ? <span className="sr-only">{label}</span> : null}
    </div>
  );
}

// ───────────────────────────── ScanOverlay ─────────────────────────────
/**
 * Covers its positioned parent (give the parent `relative` and a radius) with a slow scan line and a small label
 * while a document is being read. It lets clicks through, and it is announced once when it appears.
 * With reduced motion there is no line, so the label is always shown ("Reading…" when none is given).
 */
export function ScanOverlay({ active, label, className }: { active: boolean; label?: string; className?: string }) {
  const still = usePrefersReducedMotion();
  const shown = label || (still ? "Reading…" : null);
  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="scan"
          role="status"
          className={cn("pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]", className)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          {still ? null : (
            // The rail is as tall as the overlay and carries the line at its middle: sliding it from -50% to 50%
            // walks the line from the top edge to the bottom edge and back.
            <motion.div
              aria-hidden="true"
              className="absolute inset-0"
              initial={{ y: "-50%" }}
              animate={{ y: "50%" }}
              transition={{ duration: 2.8, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
            >
              <div className="absolute inset-x-0 top-1/2 h-20 -translate-y-1/2 bg-linear-to-b from-transparent via-accent/10 to-transparent" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-accent/70" />
            </motion.div>
          )}
          {shown ? (
            <span className="absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-[6px] border border-line bg-raised px-2 py-1 text-xs font-medium leading-4 text-ink-2 shadow-card">
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 animate-pulse-dot rounded-full bg-accent" />
              <span className="truncate">{shown}</span>
            </span>
          ) : (
            <span className="sr-only">Reading the document</span>
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

// ───────────────────────────── GlowCard ─────────────────────────────
/**
 * A card whose hairline softly lights near the pointer (and around a focused control inside it). For the landing
 * page and the single card on a view that needs a decision; at most one or two per view. It clips its content, so
 * menus and tooltips inside it must be portaled. With reduced motion the light is off: a light that follows the
 * pointer is motion, so the card rests as a plain card (same surface, hairline and radius).
 */
export function GlowCard({
  children,
  className,
  padded = true,
  ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, "children" | "className"> & {
  children: ReactNode;
  className?: string;
  /** inner padding, as on a card. Default true. */
  padded?: boolean;
}) {
  const still = usePrefersReducedMotion();
  return (
    <SpotlightCard
      {...rest}
      intensity={still ? 0 : 0.06}
      borderGlow={still ? 0 : 0.55}
      spotlightSize={220}
      proximity={still ? 0 : 56}
      flare={false}
      className={cn("min-w-0", padded ? "p-4 sm:p-5" : "p-0", className)}
    >
      {children}
    </SpotlightCard>
  );
}
