"use client";

/** Building blocks shared by ClientShell and EmployeeShell. */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { MotionConfig, motion, type Transition } from "motion/react";
import { ArrowLeft, ArrowRight, Bell, ChevronsUpDown, ExternalLink, LogOut, Menu, Monitor, X, type LucideIcon } from "lucide-react";
import { ErrorState, Spinner } from "@/components/ui";
import { clearSession } from "@/lib/api";
import { BOTS, isBotId, actorLabel } from "@/lib/bots";
import { DRIVERS, isDriverKey } from "@/lib/drivers";
import { dateFull, dateShort, dateTime, readableText, timeAgo } from "@/lib/format";
import { setSystemAppearance, useSystemAppearance } from "@/lib/theme";
import type { ActivityEvent, AiMode, Portal, User } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Kept for call sites written against the first shell. The look now comes from the surrounding <ThemeScope>. */
export type ShellTheme = "light" | "dark";

/** The glide of the active-navigation indicator. Reduced motion turns it into a plain swap (see MotionConfig). */
export const NAV_GLIDE: Transition = { type: "tween", ease: "easeOut", duration: 0.22 };

// ───────────────────────────── helpers ─────────────────────────────

/** Calls onDismiss on an outside press or Escape while `active`. */
export function useDismiss(ref: RefObject<HTMLElement | null>, active: boolean, onDismiss: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onDismiss();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, active, onDismiss]);
}

/** Whether a CSS media query matches (false during the server render). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Makes `ref` behave as a modal layer while `active`: Tab and Shift+Tab cycle through its controls (focus that has
 * wandered outside is brought back), and Escape anywhere calls `onEscape`. Keys aimed at another modal dialog on top
 * (a kit dialog, the search palette) are left to it.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void): void {
  const escapeRef = useRef(onEscape);
  useEffect(() => {
    escapeRef.current = onEscape;
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const panel = ref.current;
      if (!panel || (event.key !== "Tab" && event.key !== "Escape")) return;
      const target = event.target instanceof Element ? event.target : null;
      const otherModal = target?.closest('[aria-modal="true"]');
      if (otherModal && otherModal !== panel && !panel.contains(otherModal)) return;
      if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        escapeRef.current();
        return;
      }
      const stops = Array.from(panel.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => el.getClientRects().length > 0);
      if (stops.length === 0) {
        event.preventDefault();
        return;
      }
      const first = stops[0];
      const last = stops[stops.length - 1];
      const current = document.activeElement;
      if (!current || !panel.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ref, active]);
}

/**
 * While `active`, remembers what had focus when it became active. When it stops being active and focus has been lost
 * (it was in the layer that just closed, so it fell to <body> or is still inside the hidden `layer`), focus goes back
 * to that element, or to `fallback()` when the element is gone.
 */
export function useReturnFocus(
  active: boolean,
  { layer, fallback }: { layer?: RefObject<HTMLElement | null>; fallback?: () => HTMLElement | null } = {},
): void {
  const fallbackRef = useRef(fallback);
  useEffect(() => {
    fallbackRef.current = fallback;
  });
  useEffect(() => {
    if (!active) return;
    const focused = document.activeElement;
    const opener = focused instanceof HTMLElement && focused !== document.body ? focused : null;
    const node = layer?.current ?? null;
    return () => {
      window.requestAnimationFrame(() => {
        const now = document.activeElement;
        const lost = !now || now === document.body || !now.isConnected || !!node?.contains(now);
        if (!lost) return; // focus moved somewhere on purpose
        const target = opener && opener.isConnected && !node?.contains(opener) ? opener : (fallbackRef.current?.() ?? null);
        target?.focus({ preventScroll: true });
      });
    };
  }, [active, layer]);
}

export function isActivePath(pathname: string, href: string, exact = false): boolean {
  if (exact) return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A ref for the scroll container of a shell: it jumps back to the top whenever the route changes. */
export function useScrollReset<T extends HTMLElement>(): RefObject<T | null> {
  const pathname = usePathname();
  const ref = useRef<T | null>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [pathname]);
  return ref;
}

function readStored(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) - the unread marker simply resets next visit */
  }
}

function ts(value: string | null | undefined): number {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

// ───────────────────────────── small marks ─────────────────────────────

export type MarkerTone = "accent" | "ok" | "warn" | "info" | "danger" | "idle";

const MARKER_TONE: Record<MarkerTone, string> = {
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  info: "bg-info",
  danger: "bg-danger",
  idle: "bg-ink-4",
};

/** The small square status marker of the design system. Always pair it with words. */
export function Marker({ tone = "accent", pulse = false, className }: { tone?: MarkerTone; pulse?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]", MARKER_TONE[tone], pulse && "animate-pulse-dot", className)}
    />
  );
}

/**
 * The count beside a destination. Its colour says whose move the items are:
 * "info" the client (To-do), "warn" the firm's employee (Workflows). Renders nothing for 0 / null.
 */
export function NavCount({
  count,
  label,
  tone = "info",
  className,
}: {
  count: number | null | undefined;
  /** read by screen readers after the number, e.g. "pending to-dos" */
  label?: string;
  tone?: "info" | "warn";
  className?: string;
}) {
  if (typeof count !== "number" || count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-[1.125rem] min-w-[1.125rem] shrink-0 items-center justify-center rounded-[5px] px-1 font-mono text-[0.65625rem] font-medium leading-none tabular-nums",
        tone === "warn" ? "bg-warn-soft text-warn-fg" : "bg-info-soft text-info-fg",
        className,
      )}
    >
      {count}
      <span className="sr-only"> {label ?? "pending"}</span>
    </span>
  );
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full border border-line-2 bg-well text-[0.6875rem] font-medium leading-none text-ink-2",
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** Ruled label / value rows: the status block of the employee rail and of the client account menu. */
export function StatusRows({
  rows,
  className,
}: {
  rows: { label: string; value: ReactNode; title?: string }[];
  className?: string;
}) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {rows.map((row) => (
        <div key={row.label} title={row.title} className="flex h-8 items-center justify-between gap-3">
          <dt className="ui-label shrink-0">{row.label}</dt>
          <dd className="flex min-w-0 items-center justify-end text-xs text-ink-2">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ───────────────────────────── navigation rail (employee) ─────────────────────────────

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** match only the exact path (portal home) instead of nested routes */
  exact?: boolean;
  /** shown beside the label; hidden when 0 / null / undefined */
  count?: number | null;
  /** accessible description of the count, e.g. "pending to-dos" */
  countLabel?: string;
  /** whose move the counted items are: "info" the client (default), "warn" the firm's employee */
  countTone?: "info" | "warn";
  /** rail only: consecutive items with the same group share a small label */
  group?: string;
}

/** The navigation rail: a fixed column from `lg` up, a slide-over below it (opened by <MenuButton>). */
export function Sidebar({
  open,
  onClose,
  label,
  children,
  className,
}: {
  /** accepted for compatibility; ignored */
  theme?: ShellTheme;
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  // Below lg the rail is a slide-over and behaves as a modal layer: focus moves to the current page's link, Tab stays
  // inside, Escape closes it, and focus goes back to the menu button.
  const panelRef = useRef<HTMLElement | null>(null);
  const wide = useMediaQuery("(min-width: 64rem)");
  const overlay = open && !wide;
  useFocusTrap(panelRef, overlay, onClose);
  useReturnFocus(overlay, { layer: panelRef });
  useEffect(() => {
    if (!overlay) return;
    // The slide-over is `visibility: hidden` until its transition starts, so keep trying for a few frames.
    let frame = 0;
    let tries = 0;
    const focusLink = () => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const link = panel.querySelector<HTMLElement>('nav a[aria-current="page"]') ?? panel.querySelector<HTMLElement>("nav a[href]");
      link?.focus({ preventScroll: true });
      if (!panel.contains(document.activeElement) && ++tries < 12) frame = window.requestAnimationFrame(focusLink);
    };
    frame = window.requestAnimationFrame(focusLink);
    return () => window.cancelAnimationFrame(frame);
  }, [overlay]);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-scrim backdrop-blur-[2px] transition-opacity duration-200 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        ref={panelRef}
        aria-label={label}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[17rem] shrink-0 flex-col border-r border-line bg-canvas text-ink transition-[transform,visibility] duration-200 ease-out",
          "lg:visible lg:static lg:z-auto lg:w-60 lg:translate-x-0 lg:shadow-none",
          open ? "visible translate-x-0 shadow-float" : "invisible -translate-x-full",
          className,
        )}
      >
        <button type="button" onClick={onClose} aria-label="Close menu" className="ui-iconbtn ui-iconbtn-sm absolute right-2.5 top-2.5 lg:hidden">
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        {children}
      </aside>
    </>
  );
}

function groupNav(items: NavItem[]): { label: string | null; items: NavItem[] }[] {
  const groups: { label: string | null; items: NavItem[] }[] = [];
  for (const item of items) {
    const label = item.group ?? null;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** The links of the rail. The active one has a wash and a 2px accent bar that glides between items. */
export function SidebarNav({
  items,
  onNavigate,
}: {
  items: NavItem[];
  /** accepted for compatibility; ignored */
  theme?: ShellTheme;
  onNavigate: () => void;
}) {
  const pathname = usePathname() ?? "";
  const baseId = useId();
  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
        {groupNav(items).map((group, groupIndex) => {
          const labelId = `${baseId}-g${groupIndex}`;
          return (
            <div key={group.label ?? groupIndex} className={groupIndex > 0 ? "mt-5" : undefined}>
              {group.label ? (
                <p id={labelId} className="ui-label mb-1 px-2.5">
                  {group.label}
                </p>
              ) : null}
              <ul aria-labelledby={group.label ? labelId : undefined} className="space-y-px">
                {group.items.map((item) => {
                  const active = isActivePath(pathname, item.href, item.exact);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex h-10 items-center gap-2.5 rounded-[var(--r-ctl)] px-2.5 text-[0.8125rem] font-medium outline-offset-[-2px] transition-colors",
                          active ? "bg-accent-soft text-accent-fg" : "text-ink-2 hover:bg-hover hover:text-ink",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="arbor-rail-active"
                            aria-hidden="true"
                            transition={NAV_GLIDE}
                            className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent"
                          />
                        ) : null}
                        <Icon
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className={cn("h-4 w-4 shrink-0 transition-colors", active ? "text-ink" : "text-ink-3 group-hover:text-ink-2")}
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        <NavCount count={item.count} label={item.countLabel} tone={item.countTone ?? "warn"} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </MotionConfig>
  );
}

// ───────────────────────────── account menu ─────────────────────────────

const MENU_ITEM =
  "flex w-full items-center gap-2.5 rounded-[calc(var(--r-ctl)-2px)] px-2.5 py-2 text-left text-[0.8125rem] text-ink-2 outline-offset-[-2px] transition-colors hover:bg-hover hover:text-ink focus-visible:bg-hover focus-visible:text-ink";

/** The items of an open account menu, in order. */
function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]') ?? []);
}

/**
 * The account menu: who is signed in, then "open the other portal", "back to start" and "sign out".
 * `variant="row"` (default) is the full-width row at the foot of the rail, with the menu opening above it;
 * `variant="avatar"` is the initials button of the client top bar, with the menu opening below it.
 * `children` are extra blocks shown between the identity and the menu items (a function receives `close`).
 */
export function UserMenu({
  portal,
  user,
  variant = "row",
  children,
}: {
  portal: Portal;
  user: User;
  /** accepted for compatibility; ignored */
  theme?: ShellTheme;
  variant?: "row" | "avatar";
  children?: ReactNode | ((close: () => void) => ReactNode);
}) {
  const useSystem = useSystemAppearance();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** the item that takes focus when the menu opens: the first (click, Enter, Space, ArrowDown) or the last (ArrowUp) */
  const [entry, setEntry] = useState<"first" | "last">("first");
  const ref = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const close = () => setOpen(false);
  useDismiss(ref, open, close);

  const other: Portal = portal === "client" ? "employee" : "client";

  const signOut = () => {
    setOpen(false);
    clearSession(portal);
    router.push("/");
  };

  // Focus moves into the menu when it opens (a menu button's contract); the arrow keys take it from there.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const list = menuItems(menuRef.current);
      (entry === "last" ? list[list.length - 1] : list[0])?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, entry]);

  const openWith = (where: "first" | "last") => {
    setEntry(where);
    setOpen(true);
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const where = event.key === "ArrowDown" ? "first" : "last";
    if (!open) {
      openWith(where);
      return;
    }
    // already open (focus came back to the button): go straight into the menu
    const list = menuItems(menuRef.current);
    (where === "last" ? list[list.length - 1] : list[0])?.focus();
  };

  // ArrowUp / ArrowDown move between the items (wrapping), Home / End jump to the ends, Escape closes the menu and
  // returns focus to the button. Tab leaves as usual; the menu closes once focus is outside it.
  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const list = menuItems(menuRef.current);
    if (list.length === 0) return;
    const index = list.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (event.key === "ArrowDown") next = list[(index + 1) % list.length];
    else if (event.key === "ArrowUp") next = list[index <= 0 ? list.length - 1 : index - 1];
    else if (event.key === "Home") next = list[0];
    else if (event.key === "End") next = list[list.length - 1];
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  const onWrapperBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const to = event.relatedTarget as Node | null;
    if (open && to && !event.currentTarget.contains(to)) setOpen(false);
  };

  const menu = open ? (
    <div
      className={cn(
        "absolute z-40 max-h-[calc(100dvh-5rem)] animate-fade-in overflow-y-auto rounded-[var(--r-card)] border border-line-2 bg-raised text-ink shadow-pop",
        variant === "avatar" ? "right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)]" : "bottom-full left-0 right-0 mb-2",
      )}
    >
      <div className="border-b border-line px-3.5 py-3">
        <p className="truncate text-[0.8125rem] font-medium leading-5 text-ink">{user.name}</p>
        <p className="truncate text-xs leading-[1.125rem] text-ink-3">{user.email}</p>
      </div>
      {typeof children === "function" ? children(close) : children}
      <div ref={menuRef} id={menuId} role="menu" aria-label="Account" onKeyDown={onMenuKeyDown} className="p-1">
        <Link role="menuitem" tabIndex={-1} href={`/${other}`} target="_blank" rel="noopener" onClick={close} className={MENU_ITEM}>
          <ExternalLink className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">Open {other} portal</span>
          <span className="text-[0.6875rem] text-ink-3">new tab</span>
        </Link>
        <button type="button" role="menuitemcheckbox" aria-checked={useSystem} tabIndex={-1}
          onClick={() => setSystemAppearance(!useSystem)} className={MENU_ITEM}>
          <Monitor className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1 text-left">Match system appearance</span>
          <span className="text-xs text-ink-3">{useSystem ? "On" : "Off"}</span>
        </button>
        <Link role="menuitem" tabIndex={-1} href="/" onClick={close} className={MENU_ITEM}>
          <ArrowLeft className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          Back to start
        </Link>
        <button role="menuitem" tabIndex={-1} type="button" onClick={signOut} className={MENU_ITEM}>
          <LogOut className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  ) : null;

  const triggerProps = {
    ref: triggerRef,
    type: "button" as const,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
    onKeyDown: onTriggerKeyDown,
    onClick: () => (open ? setOpen(false) : openWith("first")),
  };

  // The menu sits where it opens: after the avatar (it drops down), before the rail row (it opens upward).
  if (variant === "avatar") {
    return (
      <div ref={ref} onBlur={onWrapperBlur} className="relative">
        <button
          {...triggerProps}
          aria-label={`${user.name}, ${user.title}`}
          title={user.name}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full transition-shadow hover:shadow-[0_0_0_3px_var(--hover)]",
            open && "shadow-[0_0_0_3px_var(--hover)]",
          )}
        >
          <Avatar initials={user.initials} />
        </button>
        {menu}
      </div>
    );
  }

  return (
    <div ref={ref} onBlur={onWrapperBlur} className="relative">
      {menu}
      <button
        {...triggerProps}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-[var(--r-ctl)] px-2 py-1.5 text-left outline-offset-[-2px] transition-colors hover:bg-hover",
          open && "bg-hover",
        )}
      >
        <Avatar initials={user.initials} className="h-7 w-7 text-[0.625rem]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.8125rem] font-medium leading-[1.125rem] text-ink">{user.name}</span>
          <span className="block truncate text-xs leading-4 text-ink-3">{user.title}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

// ───────────────────────────── top bar ─────────────────────────────

/** The bar above the content. It is the positioned ancestor of the notification panel on phones. */
export function TopBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <header className={cn("relative z-20 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-canvas px-3 sm:px-5 lg:px-8", className)}>
      {children}
    </header>
  );
}

export function MenuButton({ onClick, expanded }: { onClick: () => void; expanded: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label="Open menu" aria-expanded={expanded} className="ui-iconbtn h-8 w-8 sm:-ml-1.5 lg:hidden">
      <Menu className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/** The demo "today" (all business data is fictional and pinned to this date). `short` drops the weekday and year. */
export function DateChip({ today, short = false, className }: { today: string; short?: boolean; className?: string }) {
  return (
    <span
      title={`Demo date${short ? ` (${dateFull(today)})` : ""}: all data is fictional and pinned to this day`}
      className={cn("shrink-0 whitespace-nowrap text-xs tabular-nums text-ink-3", className)}
    >
      {short ? dateShort(today) : dateFull(today)}
    </span>
  );
}

/**
 * How the bots are being driven right now, as a marker plus words: the marker carries the signal colour when Grok
 * is live (Grok Bot routines / Grok API) and is neutral in the simulation. The words are the API's own label
 * (`meta.ai.label`, e.g. "Simulation (no API key)"), or with `compact` the driver's short name from `@/lib/drivers`;
 * the tooltip says what the mode means, in the same words. With `href` it is a link.
 */
export function AiModeChip({
  ai,
  href,
  compact = false,
  className,
}: {
  ai: AiMode;
  href?: string;
  /** show the driver's short name ("Grok Bot", "Grok API", "Simulation"); the full label stays in the tooltip */
  compact?: boolean;
  className?: string;
}) {
  const driver = isDriverKey(ai.driver) ? DRIVERS[ai.driver] : null;
  const live = ai.driver === "native" || ai.driver === "api";
  const classes = cn(
    "inline-flex min-w-0 max-w-[15rem] items-center gap-1.5 text-xs text-ink-2",
    // as a link it gets a 32px-tall hit area without changing the row's height
    href && "-my-2 rounded-[4px] py-2 transition-colors hover:text-ink",
    className,
  );
  const title = `AI mode: ${ai.label}${live && ai.model ? ` (model ${ai.model})` : ""}.${driver ? ` ${driver.description}` : ""}`;
  const body = (
    <>
      <Marker tone={live ? "accent" : "idle"} />
      <span className="truncate">{compact ? (driver?.short ?? ai.label) : ai.label}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} title={`${title} Open integrations.`} className={classes}>
        {body}
      </Link>
    );
  }
  return (
    <span title={title} className={classes}>
      {body}
    </span>
  );
}

/** The marker every "Ask Grok" button carries: Grok is named in words, with the signal colour's small square. */
export function GrokMarker() {
  return <Marker tone="accent" />;
}

/**
 * The bar's "Ask Grok" toggle: pressed while the panel is open. Pages use `AskGrokButton` from `@/components/shell`,
 * which looks the same. Closing the panel hands focus back here when nothing else should have it.
 */
export function AskGrokToggle({ onClick, active }: { onClick: () => void; active: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ask Grok Bot"
      aria-pressed={active}
      data-ask-grok-toggle=""
      className={cn("ui-btn ui-btn-secondary ui-btn-sm h-8", active && "border-ink-4 bg-well")}
    >
      <GrokMarker />
      Ask Grok Bot
    </button>
  );
}

// ───────────────────────────── notifications ─────────────────────────────

export function NotificationsBell({
  title,
  items,
  loading,
  error,
  onRetry,
  storageKey,
  limit,
  hrefFor,
  footer,
  showClient = false,
  emptyText,
}: {
  title: string;
  items: ActivityEvent[] | undefined;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  /** localStorage key remembering the newest item seen when the panel was last opened */
  storageKey: string;
  limit: number;
  hrefFor: (event: ActivityEvent) => string;
  footer: { href: string; label: string };
  showClient?: boolean;
  emptyText: string;
}) {
  const [open, setOpen] = useState(false);
  /** the newest item this user had seen, kept with the key (one per portal and user) it was read from */
  const [seenState, setSeenState] = useState(() => ({ key: storageKey, value: readStored(storageKey) }));
  /** what "seen" was just before this open, so items that arrived since can be marked "new" */
  const [marker, setMarker] = useState<string>("");
  const ref = useRef<HTMLDivElement | null>(null);

  // A persona switch changes the key: start from that user's own "last seen" (nothing seen yet for a first visit).
  if (seenState.key !== storageKey) {
    setSeenState({ key: storageKey, value: readStored(storageKey) });
    setMarker("");
    setOpen(false);
  }
  const seen = seenState.value;

  const list = [...(items ?? [])].sort((a, b) => ts(b.ts) - ts(a.ts)).slice(0, limit);
  const newest = list[0]?.ts ?? "";
  const unread = !open && !!newest && ts(newest) > ts(seen);

  const markSeen = () => {
    if (newest && ts(newest) > ts(seen)) {
      setSeenState({ key: storageKey, value: newest });
      writeStored(storageKey, newest);
    }
  };
  const closeMenu = () => {
    markSeen();
    setOpen(false);
  };
  const toggle = () => {
    if (open) {
      closeMenu();
      return;
    }
    setMarker(seen);
    markSeen();
    setOpen(true);
  };
  useDismiss(ref, open, closeMenu);

  return (
    <div ref={ref} className="shrink-0 sm:relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `${title} (new activity)` : title}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn("ui-iconbtn relative h-8 w-8", open && "bg-hover text-ink")}
      >
        <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {/* unread is news, not a status: a neutral ink dot (the label carries it for screen readers) */}
        {unread && <span aria-hidden="true" className="absolute right-[0.4375rem] top-[0.4375rem] h-1.5 w-1.5 rounded-full bg-ink ring-2 ring-canvas" />}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={title}
          className="absolute inset-x-2 top-[calc(100%+0.375rem)] z-50 flex max-h-[min(32rem,calc(100dvh_-_5rem))] animate-fade-in flex-col overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-raised text-ink shadow-pop sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[23rem]"
        >
          <div className="flex shrink-0 items-baseline justify-between gap-3 border-b border-line px-3.5 py-2.5">
            <p className="text-[0.8125rem] font-semibold tracking-tight text-ink">{title}</p>
            {list.length > 0 && <p className="text-xs tabular-nums text-ink-3">Latest {list.length}</p>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {items === undefined && loading ? (
              <div className="flex items-center gap-2 px-3.5 py-7 text-[0.8125rem] text-ink-3">
                <Spinner className="h-3.5 w-3.5" /> Loading activity
              </div>
            ) : items === undefined && error ? (
              <div className="p-3">
                <ErrorState error={error} onRetry={onRetry} />
              </div>
            ) : list.length === 0 ? (
              <div className="px-3.5 py-6">
                <p className="text-[0.8125rem] font-medium text-ink">Nothing new yet</p>
                <p className="mt-0.5 text-xs leading-[1.125rem] text-ink-3">{emptyText}</p>
              </div>
            ) : (
              <ol className="py-1">
                {list.map((event, index) => {
                  const fresh = ts(event.ts) > ts(marker);
                  const target = isBotId(event.to_bot) ? ` to ${BOTS[event.to_bot].name}` : "";
                  return (
                    <li key={event.id}>
                      <Link
                        href={hrefFor(event)}
                        onClick={closeMenu}
                        className="flex gap-2.5 px-3.5 outline-offset-[-2px] transition-colors hover:bg-hover focus-visible:bg-hover"
                      >
                        <time
                          dateTime={event.ts}
                          title={dateTime(event.ts)}
                          className="w-12 shrink-0 pt-[0.6875rem] text-right text-[0.6875rem] leading-4 tabular-nums text-ink-3"
                        >
                          {timeAgo(event.ts)}
                        </time>
                        <span aria-hidden="true" className="flex w-1.5 shrink-0 flex-col items-center">
                          <span className={cn("h-[0.8125rem] w-px", index === 0 ? "bg-transparent" : "bg-line-2")} />
                          <span className={cn("my-[3px] h-1.5 w-1.5 shrink-0 rounded-[2px]", fresh ? "bg-ink" : "bg-ink-4")} />
                          <span className={cn("w-px flex-1", index === list.length - 1 ? "bg-transparent" : "bg-line-2")} />
                        </span>
                        {/* titles and details are API prose: their ISO dates read as "Nov 24", like every date here */}
                        <span className="min-w-0 flex-1 py-2.5">
                          <span className="line-clamp-2 text-[0.8125rem] font-medium leading-[1.125rem] text-ink">
                            {readableText(event.title)}
                          </span>
                          {event.detail && (
                            <span className="mt-0.5 line-clamp-2 text-xs leading-[1.125rem] text-ink-3">{readableText(event.detail)}</span>
                          )}
                          <span className="mt-1 block truncate text-[0.6875rem] leading-4 text-ink-3">
                            {fresh && <span className="font-medium text-ink">New · </span>}
                            {event.actor_type === "bot" ? actorLabel(event.actor_label || event.actor) : event.actor_label}
                            {target}
                            {showClient && event.client_name ? ` · ${event.client_name}` : ""}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          <Link
            href={footer.href}
            onClick={closeMenu}
            className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-3.5 py-2.5 text-xs font-medium text-ink-2 outline-offset-[-2px] transition-colors hover:bg-hover hover:text-ink focus-visible:bg-hover"
          >
            {footer.label}
            <ArrowRight className="h-3.5 w-3.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}

// ───────────────────────────── content frame ─────────────────────────────

/**
 * Scrollable page area of the employee shell (the window itself never scrolls). It jumps back to the top whenever
 * the route changes. `--shell-top` is the height of anything pinned over the top of the scroll area (none here).
 */
export function ShellContent({
  children,
  className,
  innerClassName,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  const ref = useScrollReset<HTMLElement>();
  return (
    <main
      ref={ref}
      data-shell-scroll=""
      className={cn("relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden [--shell-top:0px]", className)}
    >
      <div className={cn("@container mx-auto w-full max-w-[80rem] px-5 py-7 sm:px-8 lg:px-10 lg:py-10", innerClassName)}>{children}</div>
    </main>
  );
}
