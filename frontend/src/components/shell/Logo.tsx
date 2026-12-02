"use client";

import { useId } from "react";
import { cn } from "@/lib/format";

/** Kept for call sites written against the first shell; the mark now takes its colour from the theme. */
export type LogoTone = "brand" | "client" | "employee";

/**
 * Arbor Ledger mark: a leaf drawn from ledger lines. The midrib splits the rows into two columns,
 * the way a ledger splits debits and credits. It is drawn in `currentColor` (the theme accent by default),
 * with no tile behind it.
 */
export function ArborMark({
  size = 28,
  className,
}: {
  size?: number;
  /** accepted for compatibility; ignored */
  tone?: LogoTone;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="Arbor Ledger"
      className={cn("shrink-0 text-accent-fg", className)}
    >
      <defs>
        <clipPath id={`c${uid}`}>
          <path
            transform="rotate(30 16 16)"
            d="M16 1.6C22.6 6.2 26 12 26 17.6c0 6-4.1 10.6-10 12.6-5.9-2-10-6.6-10-12.6C6 12 9.4 6.2 16 1.6Z"
          />
        </clipPath>
        {/* the midrib is cut out of the rows so it reads as negative space on any background */}
        <mask id={`m${uid}`}>
          <rect width="32" height="32" fill="#fff" />
          <line x1="16" y1="0" x2="16" y2="32" stroke="#000" strokeWidth="1.7" transform="rotate(30 16 16)" />
        </mask>
      </defs>
      <g clipPath={`url(#c${uid})`} mask={`url(#m${uid})`} stroke="currentColor" strokeWidth="2.1">
        <line x1="0" y1="3.4" x2="32" y2="3.4" />
        <line x1="0" y1="7" x2="32" y2="7" />
        <line x1="0" y1="10.6" x2="32" y2="10.6" />
        <line x1="0" y1="14.2" x2="32" y2="14.2" />
        <line x1="0" y1="17.8" x2="32" y2="17.8" />
        <line x1="0" y1="21.4" x2="32" y2="21.4" />
        <line x1="0" y1="25" x2="32" y2="25" />
        <line x1="0" y1="28.6" x2="32" y2="28.6" />
      </g>
      {/* stem */}
      <line
        x1="16"
        y1="29.4"
        x2="16"
        y2="31.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        transform="rotate(30 16 16)"
      />
    </svg>
  );
}

/** The name, in the interface typeface. */
export function Wordmark({ className }: { /** accepted for compatibility; ignored */ dark?: boolean; className?: string }) {
  return (
    <span className={cn("text-[0.9375rem] font-semibold leading-none tracking-[-0.02em] text-ink", className)}>Arbor Ledger</span>
  );
}

export function Logo({
  size = 22,
  className,
}: {
  /** accepted for compatibility; ignored */
  tone?: LogoTone;
  /** accepted for compatibility; ignored */
  dark?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <ArborMark size={size} />
      <Wordmark />
    </span>
  );
}
