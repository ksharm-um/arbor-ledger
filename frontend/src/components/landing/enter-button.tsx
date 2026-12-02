"use client";

/**
 * The button that signs in as a demo persona and opens a portal: the Uiverse ArrowButton (the arrow slides on hover
 * and focus). While its sign-in runs it shows a spinner and "Signing in" instead of the arrow, and is not dimmed.
 */
import type { ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { ArrowButton } from "@/components/vendor/uiverse";
import { cn } from "@/lib/utils";

export function EnterButton({
  busy,
  disabled,
  onClick,
  children,
  variant = "primary",
  size = "lg",
  block = false,
  className,
}: {
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
  block?: boolean;
  className?: string;
}) {
  return (
    <ArrowButton
      variant={variant}
      size={size}
      block={block}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={cn(busy && "cursor-progress disabled:cursor-progress disabled:opacity-100 [&_.uv-arrow-icon]:hidden", className)}
    >
      {busy ? (
        <span className="inline-flex items-center gap-2">
          <Spinner className="size-4" />
          Signing in
        </span>
      ) : (
        children
      )}
    </ArrowButton>
  );
}
