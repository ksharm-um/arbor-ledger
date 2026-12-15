"use client";

/**
 * PortalProvider - session, firm meta, live events (one SSE connection), toasts and the Ask Grok drawer state
 * for one portal ("client" or "employee"). Mounted once per portal by the portal layout.
 *
 * Hooks: usePortal · useToast · useAssistant · useLive
 */
import { botMentions } from "@/lib/bots";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert, X } from "lucide-react";
import {
  API_BASE, ApiError, demoLogin, ensureSession, getSession, getSessionSnapshot,
  publicApi, sameOwner, SESSION_CHANGE, setSession, subscribe,
} from "@/lib/api";
import { demoNow, setDemoToday } from "@/lib/format";
import { ThemeScope, useSystemAppearance, useTheme, type ThemeName } from "@/lib/theme";
import type { Client, LiveEvent, Meta, Portal, Session, User, WaitingOn } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shell/Logo";
import { PageTitleProvider, routeTitle } from "@/components/shell/title";
import { Button, CopyButton, LinkButton, Spinner, TableScrollHints } from "@/components/ui";

// ───────────────────────────── toasts ─────────────────────────────
export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** auto-dismiss delay; default 4500 */
  durationMs?: number;
  /** compact, low-emphasis style (used for live activity) */
  subtle?: boolean;
  /**
   * subtle toasts only: whose move it is after the event, which colours the marker (bots = accent, employee = warn,
   * client = info, blocked = danger). Null or left out keeps the neutral marker.
   */
  waitingOn?: WaitingOn | null;
}

interface ToastItem extends Required<Pick<ToastInput, "title" | "tone" | "durationMs" | "subtle">> {
  id: number;
  description?: string;
  waitingOn: WaitingOn | null;
}

interface ToastContextValue {
  toast: (t: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

const MAX_TOASTS = 1;
const DEFAULT_TOAST_MS = 4500;

/**
 * Tone to look, straight onto the status tokens: success = ok, error = danger, warning = warn, info = info. `bar` colours
 * the left bar and the life hairline; the icon repeats the tone so it never rests on colour alone.
 */
const TOAST_STYLE: Record<ToastTone, { icon: ReactNode; iconClass: string; bar: string }> = {
  success: { icon: <CircleCheck aria-hidden="true" />, iconClass: "text-ok-fg", bar: "bg-ok" },
  error: { icon: <CircleAlert aria-hidden="true" />, iconClass: "text-danger-fg", bar: "bg-danger" },
  info: { icon: <Info aria-hidden="true" />, iconClass: "text-info-fg", bar: "bg-info" },
  warning: { icon: <TriangleAlert aria-hidden="true" />, iconClass: "text-warn-fg", bar: "bg-warn" },
};

/**
 * The marker of a live (subtle) toast says whose move it is now, in the status colours (DESIGN_SYSTEM 2.2): the bots
 * are on it (accent, pulsing like every running state), the firm's employee (warn), the client (info), blocked
 * (danger). An event that leaves nobody in particular to act keeps the neutral marker.
 */
const LIVE_MARKER: Record<WaitingOn, string> = {
  bots: "animate-pulse-dot bg-accent",
  employee: "bg-warn",
  client: "bg-info",
  blocked: "bg-danger",
};
const NEUTRAL_MARKER = "bg-ink-4";

function isWaitingOn(value: unknown): value is WaitingOn {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(LIVE_MARKER, value);
}

/** Toasts drop in from the top edge of the stack (instant with reduced motion, like every animation). */
const TOAST_KEYFRAMES =
  "@keyframes arbor-toast-in{from{transform:translateY(-4px)}to{transform:none}}";

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.durationMs);
  const style = TOAST_STYLE[item.tone];

  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => onDismiss(item.id), Math.max(600, remaining.current));
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused, item.id, onDismiss]);

  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{ animation: "arbor-toast-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both" }}
      className={cn(
        "pointer-events-auto relative w-full overflow-hidden rounded-[var(--r-card)] border border-line-2 bg-raised text-ink shadow-pop",
        item.subtle ? "py-2 pl-3.5 pr-2" : "py-3 pl-4 pr-2.5",
      )}
    >
      {item.subtle ? null : (
        <span aria-hidden="true" className={cn("absolute bottom-2.5 left-0 top-2.5 w-0.5 rounded-r-full", style.bar)} />
      )}
      <div className="flex items-start gap-2.5">
        {item.subtle ? (
          <span
            className={cn("mt-[0.4375rem] h-1.5 w-1.5 shrink-0 rounded-[2px]", item.waitingOn ? LIVE_MARKER[item.waitingOn] : NEUTRAL_MARKER)}
            aria-hidden="true"
          />
        ) : (
          <span className={cn("mt-0.5 flex shrink-0 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]", style.iconClass)}>{style.icon}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn("break-words text-[0.8125rem] leading-5", item.subtle ? "text-ink-2" : "font-medium text-ink")}>{item.title}</p>
          {item.description ? (
            <p className="mt-0.5 break-words text-[0.8125rem] leading-5 text-ink-2">{item.description}</p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(item.id)}
          className="ui-iconbtn ui-iconbtn-sm min-h-11 min-w-11 sm:min-h-7 sm:min-w-7"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      {item.subtle ? null : (
        <span
          aria-hidden="true"
          className={cn("absolute inset-x-0 bottom-0 h-px origin-left opacity-70", style.bar)}
          style={{
            animation: `ui-toast-life ${item.durationMs}ms linear forwards`,
            animationPlayState: paused ? "paused" : "running",
          }}
        />
      )}
    </div>
  );
}

/**
 * Toast stack (top right, under the bar, newest first). PortalProvider already includes it; wrap pages that live outside a portal
 * (the landing page) in <ToastProvider> if they need toasts. The stack takes the theme of the <ThemeScope>
 * the provider sits in; pass `theme` when the provider is outside the scope of the page it serves.
 */
export function ToastProvider({ children, theme }: { children: ReactNode; theme?: ThemeName }) {
  const scopeTheme = useTheme();
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    if (!input || !input.title) return;
    const item: ToastItem = {
      id: nextId.current++,
      title: String(input.title),
      description: input.description ? String(input.description) : undefined,
      tone: input.tone ?? "info",
      durationMs: input.durationMs ?? (input.tone === "error" ? 6500 : DEFAULT_TOAST_MS),
      subtle: input.subtle ?? false,
      waitingOn: isWaitingOn(input.waitingOn) ? input.waitingOn : null,
    };
    setItems((current) => {
      // the same message again replaces the one on screen instead of stacking
      const rest = current.filter(
        (existing) =>
          !(existing.title === item.title && existing.description === item.description && existing.tone === item.tone),
      );
      return [...rest, item].slice(-MAX_TOASTS);
    });
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <style>{TOAST_KEYFRAMES}</style>
      {/*
        The stack sits at the top right just under the bar, newest first. The bottom edge is where the actions live
        (message composers, drawer and dialog footers, the decision bar, the phone tab bar), so a toast never covers
        them. Inside a portal it also moves left of the Ask Grok Bot panel while that is open. While a drawer is open it
        never covers the drawer's header and status either: it moves into the page beside the panel when there is
        room, and otherwise sits just above the drawer's footer (globals.css, [data-toast-stack]).
      */}
      <div
        aria-label="Notifications"
        data-toast-stack=""
        data-theme={theme ?? scopeTheme}
        className={cn(
          "pointer-events-none fixed inset-x-3 top-[4.25rem] z-[100] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-5 sm:w-[22.5rem]",
          // the employee command bar is 3rem tall; the client bar and the landing bar are 3.5rem
          "group-data-[portal=employee]/portal:top-[3.75rem]",
          "md:group-has-[[data-grok-panel]]/portal:right-[27.25rem] md:group-has-[[data-grok-panel]]/portal:w-[min(22.5rem,calc(100vw_-_28.5rem))]",
          "xl:group-has-[[data-grok-panel]]/portal:right-[26.25rem]",
        )}
      >
        {[...items].reverse().map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

// ───────────────────────────── live events ─────────────────────────────
type LiveListener = (event: LiveEvent) => void;

interface LiveBus {
  subscribe: (listener: LiveListener) => () => void;
  emit: (event: LiveEvent) => void;
}

function createLiveBus(): LiveBus {
  const listeners = new Set<LiveListener>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(event) {
      for (const listener of Array.from(listeners)) {
        try {
          listener(event);
        } catch (err) {
          console.error("Live event handler failed", err);
        }
      }
    },
  };
}

const LiveContext = createContext<LiveBus | null>(null);

/** Every topic the backend can publish; used to tell all data views to refetch after a session change. */
const ALL_TOPICS = [
  "workflows",
  "approvals",
  "documents",
  "finance",
  "bots",
  "messages",
  "knowledge",
  "activity",
  "admin",
  "meetings",
  "billing",
  "connections",
];

/**
 * Run `handler` for every live server event whose topics intersect `topics`
 * (every event when `topics` is omitted). Safe to call outside a PortalProvider (it does nothing there).
 */
export function useLive(handler: (e: LiveEvent) => void, topics?: string[]): void {
  const bus = useContext(LiveContext);
  const handlerRef = useRef(handler);
  const topicsRef = useRef(topics);

  useEffect(() => {
    handlerRef.current = handler;
    topicsRef.current = topics;
  });

  useEffect(() => {
    if (!bus) return;
    return bus.subscribe((event) => {
      const wanted = topicsRef.current;
      if (wanted) {
        const have = Array.isArray(event.topics) ? event.topics : [];
        if (!wanted.some((topic) => have.includes(topic))) return;
      }
      handlerRef.current(event);
    });
  }, [bus]);
}

// ───────────────────────────── assistant (Ask Grok drawer state) ─────────────────────────────
interface AssistantContextValue {
  isOpen: boolean;
  /** opens the drawer; a string argument prefills the question box */
  open: (prefill?: string) => void;
  close: () => void;
  prefill: string | null;
}

const AssistantContext = createContext<AssistantContextValue>({
  isOpen: false,
  open: () => {},
  close: () => {},
  prefill: null,
});

export function useAssistant(): AssistantContextValue {
  return useContext(AssistantContext);
}

// ───────────────────────────── portal context ─────────────────────────────
interface PortalContextValue {
  portal: Portal;
  session: Session;
  loginId: string;
  user: User;
  client: Client | null;
  meta: Meta;
  refreshMeta: () => Promise<void>;
  changeDemoMode: (mode: "sim" | "native") => Promise<void>;
  /** re-reads the signed-in user / client from the API (e.g. after onboarding steps change) */
  refreshSession: () => Promise<void>;
  /** demo persona switch: signs in as another seed user of this portal and refreshes every data view */
  switchUser: (userId?: string) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function usePortal(): PortalContextValue {
  const value = useContext(PortalContext);
  if (!value) {
    throw new Error("usePortal() must be used inside <PortalProvider> (the /client and /employee layouts provide it).");
  }
  return value;
}

type Boot =
  | { status: "loading" }
  | { status: "error"; error: unknown; retrying: boolean }
  | { status: "ready"; meta: Meta };

const PORTAL_LABEL: Record<Portal, string> = { client: "client portal", employee: "employee portal" };
const PORTAL_TITLE: Record<Portal, string> = { client: "Client portal", employee: "Employee portal" };
const LIVE_TOAST_GAP_MS = 2500;

/**
 * The command that starts the control plane on the port this browser is configured to call (API_BASE). PORT is set
 * to the same port, so the backend also gives the bots (and its own routine runner) that address to call back on.
 */
function backendCommand(apiBase: string): string {
  let port = "8000";
  try {
    const url = new URL(apiBase);
    port = url.port || (url.protocol === "https:" ? "443" : "80");
  } catch {
    /* not a URL: keep the default port */
  }
  return `cd backend && PORT=${port} uv run uvicorn app.main:app --port ${port}`;
}

const BACKEND_COMMAND = backendCommand(API_BASE);

/**
 * The live echo of the reader's own action. The page that made the change has already confirmed it with its own
 * toast, so this one is not shown. The firm's titles of human actions start with the person's name ("Jordan Reyes
 * approved …"); the client's own actions reach the client portal in the second person ("You authorized $4,024.00 to …").
 */
function isOwnAction(title: string, userName: string | null, portal: Portal): boolean {
  if (portal === "client" && title.startsWith("You ")) return true;
  return !!userName && (title === userName || title.startsWith(`${userName} `));
}

function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

// Validate the token that owns the identity. If another tab switches during /me,
// validate its session from scratch. A sign-out must not start another login.
async function loadSession(portal: Portal): Promise<void> {
  let stored = getSession(portal);
  while (stored) {
    try {
      const fresh = await publicApi.me(portal);
      const current = getSession(portal);
      if (current?.token === fresh.token) {
        if (!sameJson(fresh, current)) setSession(portal, fresh);
        return;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) throw err;
      if (!(err instanceof ApiError) || err.status !== 409) return;
    }
    const next = getSession(portal);
    if (next === stored) return;
    stored = next;
  }
}

function watchSession(check: () => void) {
  const timer = window.setInterval(check, 3000);
  window.addEventListener("focus", check);
  window.addEventListener("storage", check);
  window.addEventListener(SESSION_CHANGE, check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
    window.removeEventListener("storage", check);
    window.removeEventListener(SESSION_CHANGE, check);
  };
}

export function PortalProvider({ portal, children }: { portal: Portal; children: ReactNode }) {
  const useSystem = useSystemAppearance();
  // The scope owns the route (`root`), so the <html> background follows it. Overlays portalled to <body> carry
  // the theme themselves (useTheme), so nothing is written to document.body any more.
  return (
    <ThemeScope theme="workspace" audience={portal} root data-portal={portal} data-appearance={useSystem ? "system" : "light"} className="group/portal min-h-dvh bg-canvas">
      <ToastProvider>
        <PortalRuntime portal={portal}>{children}</PortalRuntime>
      </ToastProvider>
      <TableScrollHints />
    </ThemeScope>
  );
}

function PortalRuntime({ portal, children }: { portal: Portal; children: ReactNode }) {
  const { toast } = useToast();
  const pathname = usePathname() ?? "";
  const [boot, setBoot] = useState<Boot>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [bus] = useState(createLiveBus);
  const [assistant, setAssistant] = useState<{ isOpen: boolean; prefill: string | null }>({ isOpen: false, prefill: null });

  // ── boot: session, then firm meta ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        try {
          await ensureSession(portal);
        } catch (err) {
          // A newer sign-in or sign-out superseded the default login.
          if (!(err instanceof ApiError && err.status === 409)) throw err;
        }
        if (cancelled) return;
        await loadSession(portal);
        const meta = await publicApi.meta();
        // the demo clock is set before the first page renders, so its first relative times are already right
        setDemoToday(meta.demo_today);
        if (!cancelled) setBoot({ status: "ready", meta });
      } catch (error) {
        if (!cancelled) setBoot({ status: "error", error, retrying: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [portal, attempt]);

  const retry = useCallback(() => {
    setBoot((current) => (current.status === "error" ? { ...current, retrying: true } : current));
    setAttempt((value) => value + 1);
  }, []);

  // While the error page is up, keep trying quietly so the portal comes alive as soon as the API does.
  const failed = boot.status === "error";
  useEffect(() => {
    if (!failed) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setAttempt((value) => value + 1);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [failed]);

  // ── meta ──
  const changeDemoMode = useCallback(async (mode: "sim" | "native") => {
    const ai = await publicApi.setDemoMode(portal, mode);
    setBoot((current) => current.status === "ready" ? { ...current, meta: { ...current.meta, ai } } : current);
  }, [portal]);

  const refreshMeta = useCallback(() => {
    return publicApi
      .meta()
      .then((meta) => {
        setDemoToday(meta.demo_today);
        // `now` moves on every read; only a real change of the firm's meta re-renders the portal
        setBoot((current) =>
          current.status === "ready" && !sameJson({ ...current.meta, now: null }, { ...meta, now: null }) ? { ...current, meta } : current,
        );
      })
      .catch(() => {
        /* keep the last known meta; data views surface connectivity problems themselves */
      });
  }, []);

  // Read one snapshot for the entire tree, including changes made in this window
  // by automatic recovery. Never keep a second copy of the session in boot state.
  const subscribeSession = useCallback((onChange: () => void) => {
    let previous = getSessionSnapshot(portal);
    return watchSession(() => {
      const next = getSessionSnapshot(portal);
      if (next === previous) return;
      // The client shell remounts on a new login. Do not queue refreshes on the departing shell.
      const ownerChanged = portal === "employee" && next && (!previous || !sameOwner(previous.session, next.session));
      previous = next;
      if (ownerChanged) {
        bus.emit({
          type: "session.changed",
          topics: ALL_TOPICS,
          client_id: null,
          workflow_id: null,
          at: demoNow().toISOString(),
          title: null,
        });
      }
      onChange();
    });
  }, [bus, portal]);
  const stored = useSyncExternalStore(subscribeSession, () => getSessionSnapshot(portal), () => null);
  const session = boot.status === "ready" ? stored?.session : null;
  const loginId = stored?.loginId;
  const currentToken = session?.token;

  const refreshSession = useCallback(async () => {
    try {
      await loadSession(portal);
    } catch {
      /* keep the current session */
    }
  }, [portal]);

  const switchUser = useCallback(
    async (userId?: string) => {
      await demoLogin(portal, userId);
    },
    [portal],
  );

  // ── live events: ONE SSE connection per portal, fanned out to useLive subscribers ──
  const liveToast = useRef<{
    lastAt: number;
    lastTitle: string;
    timer: number | null;
    pending: { title: string; waitingOn: WaitingOn | null } | null;
  }>({
    lastAt: 0,
    lastTitle: "",
    timer: null,
    pending: null,
  });
  const metaTimer = useRef<number | null>(null);
  const userName = session?.user.name ?? null;
  const userNameRef = useRef(userName);
  useEffect(() => {
    userNameRef.current = userName;
  }, [userName]);

  const showLiveToast = useCallback(
    (title: string, waitingOn: WaitingOn | null) => {
      const state = liveToast.current;
      const emit = (text: string, move: WaitingOn | null) => {
        state.lastAt = Date.now();
        state.lastTitle = text;
        toast({ title: text, tone: "info", subtle: true, durationMs: 4000, waitingOn: move });
      };
      const now = Date.now();
      const wait = LIVE_TOAST_GAP_MS - (now - state.lastAt);
      if (title === state.lastTitle && now - state.lastAt < 10_000) return;
      if (wait <= 0 && state.timer === null) {
        emit(title, waitingOn);
        return;
      }
      // inside the quiet window: remember only the newest title and show it when the window ends
      state.pending = { title, waitingOn };
      if (state.timer === null) {
        state.timer = window.setTimeout(
          () => {
            state.timer = null;
            const next = state.pending;
            state.pending = null;
            if (next && next.title !== state.lastTitle) emit(next.title, next.waitingOn);
          },
          Math.max(50, wait),
        );
      }
    },
    [toast],
  );

  const onLiveEvent = useCallback(
    (event: LiveEvent) => {
      if (!event || typeof event !== "object") return;
      const topics = Array.isArray(event.topics) ? event.topics : [];
      bus.emit({ ...event, topics });
      if (topics.includes("admin") || topics.includes("bots")) {
        if (metaTimer.current !== null) window.clearTimeout(metaTimer.current);
        metaTimer.current = window.setTimeout(() => {
          metaTimer.current = null;
          refreshMeta();
        }, 300);
      }
      const title = typeof event.title === "string" ? botMentions(event.title.trim()) : "";
      // the data views still refresh (above); only the echo of the user's own action is not toasted twice
      if (title && (topics.includes("approvals") || topics.includes("workflows")) && !isOwnAction(title, userNameRef.current, portal)) {
        showLiveToast(title, isWaitingOn(event.waiting_on) ? event.waiting_on : null);
      }
    },
    [bus, portal, refreshMeta, showLiveToast],
  );

  const onLiveEventRef = useRef(onLiveEvent);
  useEffect(() => {
    onLiveEventRef.current = onLiveEvent;
  });

  const lastRevision = useRef<{ loginId: string; id: string } | null>(null);
  useEffect(() => {
    if (!currentToken) return;
    // A new EventSource after renewal has no Last-Event-ID. Skip its replay,
    // but always forward unnumbered events and the first revision of a new login.
    return subscribe(portal, (event, id) => {
      if (portal === "client" && loginId && id) {
        const last = lastRevision.current;
        if (last?.loginId === loginId && last.id === id) return;
        lastRevision.current = { loginId, id };
      }
      onLiveEventRef.current(event);
    });
  }, [portal, currentToken, loginId]);

  useEffect(() => {
    const toastState = liveToast.current;
    return () => {
      if (toastState.timer !== null) window.clearTimeout(toastState.timer);
      if (metaTimer.current !== null) window.clearTimeout(metaTimer.current);
    };
  }, []);

  // ── assistant ──
  const openAssistant = useCallback((prefill?: string) => {
    // `open` is often passed straight to onClick, so ignore anything that is not a string (e.g. the click event)
    const text = typeof prefill === "string" && prefill.trim() ? prefill : null;
    setAssistant({ isOpen: true, prefill: text });
  }, []);
  const closeAssistant = useCallback(() => {
    setAssistant((current) => (current.isOpen || current.prefill ? { isOpen: false, prefill: null } : current));
  }, []);
  const assistantValue = useMemo<AssistantContextValue>(
    () => ({ isOpen: assistant.isOpen, prefill: assistant.prefill, open: openAssistant, close: closeAssistant }),
    [assistant, openAssistant, closeAssistant],
  );

  const meta = boot.status === "ready" ? boot.meta : null;
  const portalValue = useMemo<PortalContextValue | null>(
    () =>
      session && meta && loginId
        ? {
            portal,
            session,
            loginId,
            user: session.user,
            client: session.client ?? null,
            meta,
            refreshMeta,
            changeDemoMode,
            refreshSession,
            switchUser,
          }
        : null,
    [portal, session, loginId, meta, refreshMeta, changeDemoMode, refreshSession, switchUser],
  );

  // Every route gets its own browser tab title ("AI Workforce · Arbor Ledger"), from the first paint of the boot screen.
  const title = routeTitle(portal, pathname);

  if (boot.status === "loading") {
    return (
      <PageTitleProvider title={title}>
        <BootScreen portal={portal} />
      </PageTitleProvider>
    );
  }
  if (boot.status === "ready" && !session) {
    return (
      <PageTitleProvider title={title}>
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
          <p>You signed out of the {PORTAL_LABEL[portal]}.</p>
          <LinkButton href="/">Sign in</LinkButton>
        </div>
      </PageTitleProvider>
    );
  }
  if (boot.status === "error" || !portalValue) {
    return (
      <PageTitleProvider title={title}>
        <BootError
          portal={portal}
          error={boot.status === "error" ? boot.error : null}
          retrying={boot.status === "error" ? boot.retrying : false}
          onRetry={retry}
        />
      </PageTitleProvider>
    );
  }

  return (
    <PageTitleProvider title={title}>
      <PortalContext.Provider value={portalValue}>
        <LiveContext.Provider value={bus}>
          <AssistantContext.Provider value={assistantValue}>{children}</AssistantContext.Provider>
        </LiveContext.Provider>
      </PortalContext.Provider>
    </PageTitleProvider>
  );
}

// ───────────────────────────── boot screens ─────────────────────────────
function BootScreen({ portal }: { portal: Portal }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas px-6 text-center">
      <Logo size={26} className="animate-fade-in" />
      <p className="flex items-center justify-center gap-2 text-[0.8125rem] text-ink-3">
        <Spinner className="h-3.5 w-3.5" />
        Opening the {PORTAL_LABEL[portal]}…
      </p>
    </div>
  );
}

function BootError({
  portal,
  error,
  retrying,
  onRetry,
}: {
  portal: Portal;
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
}) {
  const unreachable = error instanceof ApiError ? error.status === 0 : !(error instanceof Error);
  const message = error instanceof Error && error.message ? error.message : "The API did not respond.";
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg animate-slide-up">
        <Logo size={24} />
        <div role="alert" className="ui-card mt-6 p-6 sm:p-7">
          <p className="ui-label flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-danger" />
            {PORTAL_TITLE[portal]} · {unreachable ? "API unreachable" : "sign-in failed"}
          </p>
          <h1 className="ui-title mt-2.5 text-xl">
            {unreachable ? "We can't reach the Arbor Ledger API" : "The portal couldn't start"}
          </h1>

          <p className="mt-3 text-pretty text-sm leading-6 text-ink-2">
            {unreachable
              ? "Everything in this portal is loaded live from the Arbor Ledger control plane, and it isn't answering right now. Nothing is lost. Start the backend with the command below and this page picks up where it left off."
              : "The control plane answered, but signing in to the demo failed. The details below usually point to the cause."}
          </p>

          {unreachable ? null : (
            <p className="mt-3 break-words rounded-[var(--r-ctl)] border border-danger-line bg-danger-soft px-3 py-2 text-[0.8125rem] leading-5 text-danger-fg">
              {message}
            </p>
          )}

          <dl className="mt-5 space-y-4">
            <div>
              <dt className="ui-label">API address</dt>
              <dd className="mt-1.5 flex items-center gap-2 rounded-[var(--r-ctl)] border border-line bg-well py-1 pl-3 pr-1">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{API_BASE}</code>
                <CopyButton value={API_BASE} aria-label="Copy the API address" />
              </dd>
            </div>
            <div>
              <dt className="ui-label">Start the backend</dt>
              <dd className="mt-1.5 flex items-center gap-2 rounded-[var(--r-ctl)] border border-line bg-well py-1 pl-3 pr-1">
                <code className="no-scrollbar min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1 font-mono text-xs text-ink">
                  {BACKEND_COMMAND}
                </code>
                <CopyButton value={BACKEND_COMMAND} aria-label="Copy the backend start command" />
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-line pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button variant="primary" icon={<RefreshCw />} loading={retrying} onClick={onRetry}>
                Retry
              </Button>
              <LinkButton variant="ghost" href="/">
                Back to start
              </LinkButton>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-ink-3">
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 animate-pulse-dot rounded-[2px] bg-ink-4" />
              Retrying automatically every few seconds.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
