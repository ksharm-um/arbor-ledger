"use client";

/**
 * The one "Ask Grok" button for pages, drawers and dialogs. It looks exactly like the toggle in the top bar (a bordered
 * secondary button with Grok's small signal-colour square), so every way into the assistant reads the same.
 */
import type { ReactNode } from "react";
import { useAssistant } from "@/components/providers/portal";
import { Button, type ButtonSize } from "@/components/ui";
import { GrokMarker } from "./parts";

export interface AskGrokButtonProps {
  /** a question placed in the Ask Grok box (never sent automatically) */
  prefill?: string;
  /** the label; keep "Ask Grok" in it ("Ask Grok", "Ask Grok why", "Ask Grok about this") */
  children?: ReactNode;
  size?: ButtonSize;
  /** full width */
  block?: boolean;
  /** runs first: close a drawer or dialog that would otherwise cover the panel */
  before?: () => void;
  className?: string;
  title?: string;
  "aria-label"?: string;
}

/** Opens the Ask Grok panel, optionally with a question already typed in. */
export function AskGrokButton({
  prefill,
  children = "Ask Grok Bot",
  size = "md",
  block,
  before,
  className,
  title,
  "aria-label": ariaLabel,
}: AskGrokButtonProps) {
  const assistant = useAssistant();
  return (
    <Button
      variant="secondary"
      size={size}
      block={block}
      title={title}
      aria-label={ariaLabel}
      icon={<GrokMarker />}
      className={className}
      onClick={() => {
        before?.();
        assistant.open(prefill);
      }}
    >
      {children}
    </Button>
  );
}
