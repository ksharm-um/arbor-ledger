"use client";

/*
 * NoticeCard
 * Adapted from Uiverse.io by seyed-mohsen-mousavi (wicked-chipmunk-81),
 * https://uiverse.io/seyed-mohsen-mousavi/wicked-chipmunk-81, MIT licence. Re-implemented for Arbor Ledger:
 *   - React component: icon chip, title, body and a dismiss button, as in the original alert
 *   - the Tailwind stock palette (gray-500, #232531, #2b9875) is gone: surfaces and ink come from tokens and the
 *     chip takes one of the product's five tones, which say whose move it is
 *   - a receipt stub was added: a perforated rule with a mono meta line (ids, time, amount) and an action slot
 *   - lucide icons per tone, overridable; the dismiss control is a real <button> with an aria-label and focus ring
 *   - scoped uv-notice-* classes
 */
import type { HTMLAttributes, ReactNode } from "react";
import { Bell, Check, Hourglass, OctagonAlert, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** neutral = nothing to do · ok = the machine handled it · warn = waiting on the firm · info = waiting on the client · danger = blocked */
export type NoticeTone = "neutral" | "ok" | "warn" | "info" | "danger";

export type NoticeCardProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title: ReactNode;
  /** the message; `children` works too */
  body?: ReactNode;
  /** mono line on the stub: ids, time, amount */
  meta?: ReactNode;
  tone?: NoticeTone;
  /** replaces the tone's default icon (a lucide element) */
  icon?: ReactNode;
  /** right side of the stub: a small button or link */
  action?: ReactNode;
  /** renders the dismiss button */
  onDismiss?: () => void;
  dismissLabel?: string;
};

const TONE_ICON: Record<NoticeTone, ReactNode> = {
  neutral: <Bell />,
  ok: <Check />,
  warn: <UserRound />,
  info: <Hourglass />,
  danger: <OctagonAlert />,
};

export function NoticeCard({
  title,
  body,
  meta,
  tone = "neutral",
  icon,
  action,
  onDismiss,
  dismissLabel = "Dismiss",
  className,
  children,
  ...rest
}: NoticeCardProps) {
  const message = body ?? children;
  const hasStub = (meta !== undefined && meta !== null) || (action !== undefined && action !== null);
  return (
    <article {...rest} className={cn("uv-notice", className)} data-tone={tone}>
      <span className="uv-notice-icon" aria-hidden="true">
        {icon ?? TONE_ICON[tone]}
      </span>
      <div className="uv-notice-main">
        <p className="uv-notice-title">{title}</p>
        {message ? <div className="uv-notice-body">{message}</div> : null}
      </div>
      {onDismiss ? (
        <button type="button" className="uv-notice-close" aria-label={dismissLabel} onClick={onDismiss}>
          <X aria-hidden="true" />
        </button>
      ) : null}
      {hasStub ? (
        <div className="uv-notice-foot">
          {meta !== undefined && meta !== null ? <span className="uv-notice-meta">{meta}</span> : null}
          {action !== undefined && action !== null ? <span className="uv-notice-action">{action}</span> : null}
        </div>
      ) : null}
    </article>
  );
}
