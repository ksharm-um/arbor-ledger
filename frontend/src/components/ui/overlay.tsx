"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { Button, IconButton } from "./button";

// ───────────────────────────── shared overlay behaviour ─────────────────────────────
// One module-level stack so that with nested overlays (a ConfirmDialog over a Drawer) only the top one
// reacts to Esc / Tab, and the body scroll lock is released only when the last one closes.

interface OverlayEntry {
  id: number;
  close: () => void;
  dismissible: () => boolean;
  panel: () => HTMLElement | null;
}

const stack: OverlayEntry[] = [];
let nextOverlayId = 1;
let savedOverflow = "";
let savedPaddingRight = "";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapTab(event: KeyboardEvent, panel: HTMLElement | null): void {
  if (!panel) return;
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
  if (items.length === 0) {
    event.preventDefault();
    panel.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement as HTMLElement | null;
  if (!active || !panel.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && (active === first || active === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

function onDocumentKeyDown(event: KeyboardEvent): void {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (event.key === "Escape") {
    if (event.defaultPrevented) return;
    if (top.dismissible()) {
      event.preventDefault();
      top.close();
    }
  } else if (event.key === "Tab") {
    trapTab(event, top.panel());
  }
}

function pushOverlay(entry: OverlayEntry): void {
  stack.push(entry);
  if (stack.length !== 1) return;
  const body = document.body;
  savedOverflow = body.style.overflow;
  savedPaddingRight = body.style.paddingRight;
  const scrollbar = window.innerWidth - document.documentElement.clientWidth;
  body.style.overflow = "hidden";
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  document.addEventListener("keydown", onDocumentKeyDown);
}

function popOverlay(id: number): void {
  const index = stack.findIndex((entry) => entry.id === id);
  if (index >= 0) stack.splice(index, 1);
  if (stack.length !== 0) return;
  document.body.style.overflow = savedOverflow;
  document.body.style.paddingRight = savedPaddingRight;
  document.removeEventListener("keydown", onDocumentKeyDown);
}

function useOverlay(
  open: boolean,
  onClose: () => void,
  dismissible: boolean,
): { panelRef: RefObject<HTMLDivElement | null>; requestClose: () => void } {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);

  useEffect(() => {
    closeRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  useEffect(() => {
    if (!open) return;
    const id = nextOverlayId++;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pushOverlay({
      id,
      close: () => closeRef.current(),
      dismissible: () => dismissibleRef.current,
      panel: () => panelRef.current,
    });
    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const preferred = panel.querySelector<HTMLElement>("[data-autofocus], [autofocus]");
      (preferred ?? panel).focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      popOverlay(id);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const requestClose = useCallback(() => {
    if (dismissibleRef.current) closeRef.current();
  }, []);

  return { panelRef, requestClose };
}

/** Overlays render under <body>, outside the page's theme scope, so they carry the theme with them. */
function OverlayPortal({ children }: { children: ReactNode }) {
  const theme = useTheme();
  if (typeof document === "undefined") return null;
  return createPortal(
    <div data-theme={theme} className="contents">
      {children}
    </div>,
    document.body,
  );
}

// ───────────────────────────── Modal ─────────────────────────────
const MODAL_WIDTH: Record<"sm" | "md" | "lg" | "xl", string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** pinned under the scrolling body; put the action buttons here */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  /** false disables Esc / backdrop / close button (use while a mutation is in flight). Default true. */
  dismissible?: boolean;
  className?: string;
}

/** Centered dialog (bottom sheet on phones). Esc and backdrop click close it; body scroll is locked while open. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  dismissible = true,
  className,
}: ModalProps) {
  const { panelRef, requestClose } = useOverlay(open, onClose, dismissible);
  const titleId = useId();
  const descriptionId = useId();
  if (!open) return null;

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-fade-in bg-scrim backdrop-blur-[3px]"
          onMouseDown={requestClose}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          tabIndex={-1}
          className={cn(
            "relative flex max-h-[92dvh] w-full animate-slide-up flex-col rounded-t-2xl border border-line bg-raised text-ink shadow-float outline-none sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl",
            MODAL_WIDTH[size],
            className,
          )}
        >
          <div className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-[0.9375rem] font-semibold leading-6 tracking-tight text-ink">
                {title}
              </h2>
              {description ? (
                <div id={descriptionId} className="mt-1 text-[0.8125rem] leading-5 text-ink-3">
                  {description}
                </div>
              ) : null}
            </div>
            <IconButton
              label="Close"
              size="sm"
              icon={<X />}
              onClick={requestClose}
              disabled={!dismissible}
              className="-mr-1.5 -mt-0.5"
            />
          </div>
          {children !== undefined && children !== null && children !== false ? (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
          ) : null}
          {footer ? (
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-well/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-end sm:rounded-b-2xl">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </OverlayPortal>
  );
}

// ───────────────────────────── Drawer ─────────────────────────────
const DRAWER_WIDTH: Record<"md" | "lg" | "xl", string> = {
  md: "sm:max-w-[28rem]",
  lg: "sm:max-w-[40rem]",
  xl: "sm:max-w-[56rem]",
};

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  /** sticky footer under the scroll area */
  footer?: ReactNode;
  width?: "md" | "lg" | "xl";
  /** false disables Esc / backdrop / close button. Default true. */
  dismissible?: boolean;
  /** padding around the scroll area. Default true. */
  padded?: boolean;
  /** rendered in the header, left of the close button (badges, small actions) */
  headerAction?: ReactNode;
  className?: string;
}

/** Right-hand side panel with its own scroll area and a sticky footer. Full width on phones. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = "md",
  dismissible = true,
  padded = true,
  headerAction,
  className,
}: DrawerProps) {
  const { panelRef, requestClose } = useOverlay(open, onClose, dismissible);
  const titleId = useId();
  const footRef = useRef<HTMLDivElement | null>(null);
  const hasFooter = Boolean(footer);

  // The toast stack sits just above this footer when there is no room beside the panel (globals.css,
  // [data-toast-stack]): its height is published as --drawer-foot while the drawer is open.
  useEffect(() => {
    const foot = footRef.current;
    if (!open || !hasFooter || !foot) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty("--drawer-foot", `${Math.ceil(foot.getBoundingClientRect().height)}px`);
    write();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(write);
    observer?.observe(foot);
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--drawer-foot");
    };
  }, [open, hasFooter]);

  if (!open) return null;

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-50 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-fade-in bg-scrim backdrop-blur-[2px]"
          onMouseDown={requestClose}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-drawer={width}
          className={cn(
            "absolute inset-y-0 right-0 flex w-full animate-slide-in-right flex-col border-l border-line bg-raised text-ink shadow-float outline-none",
            DRAWER_WIDTH[width],
            className,
          )}
        >
          <div className="flex shrink-0 items-start gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-[0.9375rem] font-semibold leading-6 tracking-tight text-ink">
                {title}
              </h2>
              {subtitle ? <div className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{subtitle}</div> : null}
            </div>
            {headerAction ? <div className="flex shrink-0 items-center gap-2">{headerAction}</div> : null}
            <IconButton
              label="Close panel"
              size="sm"
              icon={<X />}
              onClick={requestClose}
              disabled={!dismissible}
              className="-mr-1.5"
            />
          </div>
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", padded && "px-4 py-4 sm:px-5")}>{children}</div>
          {footer ? (
            // ui-drawer-foot: on a phone the buttons share each row evenly (globals.css); classes on them still win
            <div ref={footRef} className="ui-drawer-foot flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-well/60 px-4 py-3 sm:px-5">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </OverlayPortal>
  );
}

// ───────────────────────────── ConfirmDialog ─────────────────────────────
export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  /**
   * Receives the note ("" when there is no note field). May be async: the dialog shows a spinner until it
   * settles, then closes itself by calling onClose. If it throws, the dialog stays open and shows the message.
   */
  onConfirm: (note: string) => void | Promise<void>;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  /** shows a note field with this label */
  noteLabel?: string;
  notePlaceholder?: string;
  /** the confirm button stays disabled until a note is typed; a line under the field says a note is required */
  noteRequired?: boolean;
  /** external in-flight flag (e.g. useAction().busy); the dialog stays open and locked while true */
  busy?: boolean;
  /** extra content between the description and the note field */
  children?: ReactNode;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  // The inner component mounts with the dialog, so the note / pending state resets on every open.
  if (!props.open) return null;
  return <ConfirmDialogInner {...props} />;
}

function ConfirmDialogInner({
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  noteLabel,
  notePlaceholder,
  noteRequired = false,
  busy = false,
  children,
}: ConfirmDialogProps) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();
  const noteHintId = useId();
  const confirmId = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef(onClose);
  const working = pending || busy;
  const showNote = Boolean(noteLabel) || noteRequired;
  const missingNote = noteRequired && note.trim().length === 0;

  useEffect(() => {
    closeRef.current = onClose;
  });

  // Close once the confirm handler has finished AND any external busy flag has cleared.
  useEffect(() => {
    if (submitted && !working) closeRef.current();
  }, [submitted, working]);

  // A failed confirm leaves the dialog open with its message. The confirm button was disabled while the request ran,
  // so focus may have dropped to <body>: put it back on the note (or the confirm button) inside the dialog.
  useEffect(() => {
    if (!error || working) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target = noteRef.current ?? document.getElementById(confirmId);
    target?.focus({ preventScroll: true });
  }, [error, working, confirmId]);

  const confirm = async () => {
    if (working || missingNote) return;
    setError(null);
    try {
      const result = onConfirm(note.trim());
      if (result && typeof (result as Promise<void>).then === "function") {
        setPending(true);
        await result;
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "That didn't go through. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      dismissible={!working}
      // no icon tile: the title's words and the danger button carry the warning
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={working} data-autofocus={tone === "danger" && !showNote ? "" : undefined}>
            {cancelLabel}
          </Button>
          <Button
            id={confirmId}
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={() => void confirm()}
            loading={working}
            disabled={missingNote}
            data-autofocus={tone !== "danger" && !showNote ? "" : undefined}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children || showNote || error ? (
        <div className="space-y-3">
          {children}
          {showNote ? (
            <div>
              <label htmlFor={noteId} className="mb-1.5 flex items-baseline justify-between gap-2 text-[0.8125rem] font-medium text-ink-2">
                <span>
                  {noteLabel ?? "Note"}
                  {noteRequired ? <span className="ml-0.5 text-danger-fg" aria-hidden="true">*</span> : null}
                </span>
                {noteRequired ? null : <span className="ui-label">Optional</span>}
              </label>
              <textarea
                ref={noteRef}
                id={noteId}
                className="ui-input"
                rows={3}
                value={note}
                placeholder={notePlaceholder}
                required={noteRequired}
                aria-required={noteRequired || undefined}
                aria-describedby={missingNote ? noteHintId : undefined}
                // read-only (not disabled) while the request runs, so it keeps focus if the request fails
                readOnly={working}
                aria-disabled={working || undefined}
                data-autofocus=""
                onChange={(event) => setNote(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    void confirm();
                  }
                }}
              />
              {missingNote ? (
                <p id={noteHintId} className="mt-1.5 text-xs leading-4 text-ink-3">
                  A note is required.
                </p>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-fg">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
