"use client";

/**
 * Data hooks shared by both portals.
 *
 *   const { data, error, loading, refresh } = useApi(() => clientApi.home(), { topics: ["workflows", "approvals"] });
 *   const { busy, run } = useAction();
 *   await run(() => clientApi.decideTodo(id, input), { success: "Payment authorized", onSuccess: () => refresh() });
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLive, useToast } from "@/components/providers/portal";

// ───────────────────────────── useApi ─────────────────────────────
export interface UseApiOptions {
  /** refetch when a live event carries one of these topics; omit to refetch on ANY live event; [] = never */
  topics?: string[];
  /** refetch when any of these values change (compared by value, like a query key) */
  deps?: unknown[];
  /** fallback polling interval in ms (default 8000); 0 turns polling off */
  pollMs?: number;
  /** false = do not fetch yet (default true) */
  enabled?: boolean;
  /** keep showing the previous result while new deps load (default true); false clears to the loading state */
  keepPrevious?: boolean;
}

export interface UseApiResult<T> {
  data: T | undefined;
  /** set only when there is nothing valid to show; background refresh failures keep the last good data */
  error: Error | null;
  /** true only while there is no data yet (first load, or a retry after an error) */
  loading: boolean;
  /** true while refetching after refresh() or a deps change, with data still on screen */
  refreshing: boolean;
  /** refetch now; resolves when the request settles and never rejects */
  refresh: () => Promise<void>;
  /** replace the data locally (optimistic update, or the result of a mutation) */
  setData: (next: T) => void;
}

interface ApiState<T> {
  data: T | undefined;
  /** deps key the data was fetched for; null until the first successful load */
  dataKey: string | null;
  error: { key: string; value: Error } | null;
  loading: boolean;
  refreshing: boolean;
}

type FetchReason = "deps" | "manual" | "background";

const DEFAULT_POLL_MS = 8000;
const LIVE_DEBOUNCE_MS = 250;

function depsKeyOf(deps: unknown[] | undefined): string {
  if (!deps || deps.length === 0) return "";
  try {
    return JSON.stringify(deps, (_key, value) => (value === undefined ? "__undefined__" : value));
  } catch {
    return deps.map((value) => String(value)).join("|");
  }
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  return new Error(typeof err === "string" && err ? err : "Something went wrong.");
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function useApi<T>(fetcher: () => Promise<T>, opts: UseApiOptions = {}): UseApiResult<T> {
  const { topics, deps, pollMs = DEFAULT_POLL_MS, enabled = true, keepPrevious = true } = opts;
  const depsKey = depsKeyOf(deps);

  const [state, setState] = useState<ApiState<T>>({
    data: undefined,
    dataKey: null,
    error: null,
    loading: false,
    refreshing: false,
  });

  const fetcherRef = useRef(fetcher);
  const depsKeyRef = useRef(depsKey);
  const enabledRef = useRef(enabled);
  const keepPreviousRef = useRef(keepPrevious);
  /** id of the newest request; older responses are dropped */
  const requestId = useRef(0);
  const inFlight = useRef(0);
  const mounted = useRef(false);
  const debounceTimer = useRef<number | null>(null);

  useEffect(() => {
    fetcherRef.current = fetcher;
    depsKeyRef.current = depsKey;
    enabledRef.current = enabled;
    keepPreviousRef.current = keepPrevious;
  });

  const load = useCallback(async (reason: FetchReason): Promise<void> => {
    if (!enabledRef.current) return;
    const id = ++requestId.current;
    const key = depsKeyRef.current;

    if (reason !== "background") {
      setState((prev) => {
        const usable = prev.data !== undefined && (prev.dataKey === key || keepPreviousRef.current);
        if (usable) return prev.refreshing ? prev : { ...prev, refreshing: true };
        // nothing valid to show: back to the skeleton (also the path a "Try again" button takes)
        return { data: undefined, dataKey: null, error: null, loading: true, refreshing: false };
      });
    }

    inFlight.current += 1;
    try {
      const result = await fetcherRef.current();
      if (!mounted.current || id !== requestId.current) return;
      setState((prev) => {
        // identical payload: keep the old reference so nothing downstream re-renders or resets
        const data = prev.data !== undefined && prev.dataKey === key && sameJson(prev.data, result) ? prev.data : result;
        if (data === prev.data && prev.dataKey === key && !prev.error && !prev.loading && !prev.refreshing) return prev;
        return { data, dataKey: key, error: null, loading: false, refreshing: false };
      });
    } catch (err) {
      if (!mounted.current || id !== requestId.current) return;
      setState((prev) => {
        if (prev.data !== undefined && prev.dataKey === key) {
          // a refresh failed but the data on screen is still the right data: keep it, stay quiet
          return prev.loading || prev.refreshing ? { ...prev, loading: false, refreshing: false } : prev;
        }
        const error = toError(err);
        if (prev.error?.key === key && prev.error.value.message === error.message && !prev.loading) return prev;
        return { data: undefined, dataKey: null, error: { key, value: error }, loading: false, refreshing: false };
      });
    } finally {
      inFlight.current -= 1;
    }
  }, []);

  // mount / unmount
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (debounceTimer.current !== null) {
        window.clearTimeout(debounceTimer.current);
        debounceTimer.current = null;
      }
    };
  }, []);

  // first load, and again whenever the deps or `enabled` change
  useEffect(() => {
    if (!enabled) {
      requestId.current += 1; // drop any in-flight response
      return;
    }
    // the ref-sync effect above has already run (same commit, declared earlier), so load() sees the new deps
    void load("deps");
  }, [depsKey, enabled, load]);

  /** Coalesces bursts (several SSE events, focus + visibilitychange) into one background refetch. */
  const scheduleBackground = useCallback(() => {
    if (!enabledRef.current) return;
    // hidden tab: skip now - the visibilitychange / focus handler below refetches when the user comes back
    if (typeof document !== "undefined" && document.hidden) return;
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      debounceTimer.current = null;
      void load("background");
    }, LIVE_DEBOUNCE_MS);
  }, [load]);

  // live server events (topic-filtered by useLive; `topics` omitted = every event, [] = none)
  useLive(scheduleBackground, topics);

  // polling fallback (paused while the tab is hidden) + refetch on focus / when the tab becomes visible again
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (!document.hidden) scheduleBackground();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    const timer =
      pollMs > 0
        ? window.setInterval(() => {
            if (document.hidden || inFlight.current > 0) return;
            void load("background");
          }, pollMs)
        : null;
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [enabled, pollMs, load, scheduleBackground]);

  const refresh = useCallback(() => load("manual"), [load]);

  const setData = useCallback((next: T) => {
    requestId.current += 1; // an older in-flight response must not overwrite the local value
    setState({ data: next, dataKey: depsKeyRef.current, error: null, loading: false, refreshing: false });
  }, []);

  // Derived flags, so the very first render (before any effect has run) already reports `loading`.
  const stale = state.data !== undefined && state.dataKey !== depsKey;
  // with keepPrevious=false the previous result is hidden as soon as the deps change
  const hidePrevious = enabled && stale && !keepPrevious;
  // A failed request belongs to its own deps, even before the next load effect runs.
  const error = state.error?.key === depsKey ? state.error.value : null;
  const nothingYet = state.dataKey === null && error === null;
  const loading = enabled && (hidePrevious || state.loading || nothingYet);

  return {
    data: hidePrevious ? undefined : state.data,
    error,
    loading,
    refreshing: enabled && !loading && (state.refreshing || stale),
    refresh,
    setData,
  };
}

// ───────────────────────────── useAction ─────────────────────────────
export interface RunOptions<T> {
  /** toast title on success */
  success?: string;
  /** called with the result after a successful run (refresh data, close a dialog …) */
  onSuccess?: (result: T) => void;
  /** toast title on failure (the error message becomes the description). Default "That didn't work" */
  error?: string;
  onError?: (error: Error) => void;
  /** identifies this run so one hook can drive several buttons: `loading={isBusy(row.id)}` */
  key?: string;
}

export interface UseActionResult {
  /** true while any run started by this hook is in flight */
  busy: boolean;
  /** key of the run in flight (when it was started with a key) */
  busyKey: string | null;
  isBusy: (key: string) => boolean;
  /** runs the mutation; resolves to its result, or undefined if it failed (the error is toasted, never thrown) */
  run: <T>(fn: () => Promise<T>, opts?: RunOptions<T>) => Promise<T | undefined>;
}

export function useAction(): UseActionResult {
  const { toast } = useToast();
  const [running, setRunning] = useState<{ count: number; keys: string[] }>({ count: 0, keys: [] });
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts: RunOptions<T> = {}): Promise<T | undefined> => {
      const key = opts.key;
      setRunning((prev) => ({ count: prev.count + 1, keys: key ? [...prev.keys, key] : prev.keys }));
      try {
        const result = await fn();
        if (opts.success) toast({ title: opts.success, tone: "success" });
        try {
          opts.onSuccess?.(result);
        } catch (callbackError) {
          // the mutation itself succeeded; a throwing callback must not be reported as a failed action
          console.error("useAction onSuccess callback failed", callbackError);
        }
        return result;
      } catch (err) {
        const error = toError(err);
        toast({ title: opts.error ?? "That didn't work", description: error.message, tone: "error" });
        try {
          opts.onError?.(error);
        } catch {
          /* a failing error callback must not turn into an unhandled rejection */
        }
        return undefined;
      } finally {
        if (mounted.current) {
          setRunning((prev) => {
            let keys = prev.keys;
            if (key) {
              const index = keys.indexOf(key);
              if (index >= 0) keys = [...keys.slice(0, index), ...keys.slice(index + 1)];
            }
            return { count: Math.max(0, prev.count - 1), keys };
          });
        }
      }
    },
    [toast],
  );

  const isBusy = useCallback((key: string) => running.keys.includes(key), [running.keys]);

  return {
    busy: running.count > 0,
    busyKey: running.keys.length > 0 ? running.keys[running.keys.length - 1] : null,
    isBusy,
    run,
  };
}

// ───────────────────────────── useDebounced ─────────────────────────────
/** Returns `value` after it has stopped changing for `ms` (default 300). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
