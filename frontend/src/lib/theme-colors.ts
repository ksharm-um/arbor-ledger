"use client";

import { useCallback, useSyncExternalStore, type RefObject } from "react";
import { useTheme } from "./theme";

/** The semantic tokens a canvas / WebGL component may need as concrete colours. */
export const TOKEN_NAMES = [
  "canvas",
  "surface",
  "raised",
  "well",
  "ink",
  "ink-2",
  "ink-3",
  "ink-4",
  "line",
  "line-2",
  "accent",
  "accent-fg",
  "on-accent",
  "leaf",
  "ok",
  "warn",
  "info",
  "danger",
] as const;

export type TokenName = (typeof TOKEN_NAMES)[number];
export type TokenColors = Record<TokenName, string>;

/** Static fallbacks (the console theme) so server render and first paint have real colours. */
const FALLBACK: Record<"paper" | "console", TokenColors> = {
  paper: {
    canvas: "#f6f6f4",
    surface: "#ffffff",
    raised: "#ffffff",
    well: "#f1f1ef",
    ink: "#111312",
    "ink-2": "#434845",
    "ink-3": "#666a67",
    "ink-4": "#a4a8a4",
    line: "#e2e2e0",
    "line-2": "#d1d2d0",
    accent: "#1d6e45",
    "accent-fg": "#175a39",
    "on-accent": "#ffffff",
    leaf: "#bdef55",
    ok: "#1f7a4a",
    warn: "#d99211",
    info: "#2f55e0",
    danger: "#d6402a",
  },
  console: {
    canvas: "#090b0a",
    surface: "#0f1211",
    raised: "#171b19",
    well: "#0b0d0c",
    ink: "#e8ebe7",
    "ink-2": "#a6ada8",
    "ink-3": "#808983",
    "ink-4": "#49504c",
    line: "#1e201f",
    "line-2": "#2e302f",
    accent: "#c3f251",
    "accent-fg": "#c3f251",
    "on-accent": "#0c1205",
    leaf: "#c3f251",
    ok: "#c3f251",
    warn: "#f3b341",
    info: "#6db5ff",
    danger: "#ff6b57",
  },
};

let probe: CanvasRenderingContext2D | null = null;

/** Any CSS colour string (hex, rgb(), rgb(r g b / a), named) to [r, g, b, a] with r/g/b in 0..255 and a in 0..1. */
export function parseCssColor(value: string): [number, number, number, number] {
  if (typeof document === "undefined") return [0, 0, 0, 1];
  if (!probe) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    probe = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!probe) return [0, 0, 0, 1];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

/** "#rrggbb" for any CSS colour string (alpha is dropped). */
export function toHex(value: string): string {
  const [r, g, b] = parseCssColor(value);
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/** [r, g, b] in 0..1, the form shader uniforms want. */
export function toUnitRgb(value: string): [number, number, number] {
  const [r, g, b] = parseCssColor(value);
  return [r / 255, g / 255, b / 255];
}

const tokenCache = new Map<string, TokenColors>();
const noSubscription = () => () => {};

/**
 * Concrete values of the theme tokens for canvas / WebGL components, which cannot read CSS variables.
 * Reads the computed variables from `ref` (or the nearest element of the current theme) and re-reads them whenever
 * the surrounding theme changes. The server render and hydration use the static values above. Tokens that are
 * translucent in CSS (line, line-2) come back as the CSS string; pass them through `toHex` if the consumer needs an
 * opaque value.
 */
export function useTokenColors(ref?: RefObject<Element | null>): TokenColors {
  const theme = useTheme();
  const fallback = FALLBACK[theme === "console" ? "console" : "paper"];
  const getSnapshot = useCallback((): TokenColors => {
    const el = ref?.current ?? document.querySelector(`[data-theme="${theme}"]`) ?? document.body;
    const style = getComputedStyle(el);
    const values = TOKEN_NAMES.map((name) => style.getPropertyValue(`--${name}`).trim() || fallback[name]);
    const key = `${theme}|${values.join("|")}`;
    let colors = tokenCache.get(key);
    if (!colors) {
      colors = Object.fromEntries(TOKEN_NAMES.map((name, i) => [name, values[i]])) as TokenColors;
      tokenCache.set(key, colors);
    }
    return colors;
  }, [theme, ref, fallback]);
  const getServerSnapshot = useCallback((): TokenColors => fallback, [fallback]);
  return useSyncExternalStore(noSubscription, getSnapshot, getServerSnapshot);
}
