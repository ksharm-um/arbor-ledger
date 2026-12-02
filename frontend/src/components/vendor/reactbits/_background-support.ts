'use client';

/*
 * Arbor Ledger glue shared by the vendored React Bits WebGL backgrounds
 * (DotField, DotGrid, FaultyTerminal, DarkVeil, PixelBlast, SoftAurora, Grainient, CursorGrid, LightRays).
 * Not vendored code: it is the one place where those components meet the design tokens.
 *
 *   useBackgroundTheme()  theme of the nearest <ThemeScope> plus the concrete token colours, so a
 *                         background re-colours itself when the theme changes.
 *   hexOf() / mixHex()    token or prop colour -> "#rrggbb", the only form the shaders' parsers all accept.
 *   tint()                a translucent CSS colour for the no-WebGL fallback layer.
 *   BACKGROUND_ROOT       root classes: decorative (pointer-events-none), fills its parent, and shows the
 *                         CSS fallback (--rb-bg-fallback) when the canvas could not get a WebGL2 context.
 *   setGlState()          flips that fallback on or off from inside an effect, without a re-render.
 */
import type { CSSProperties } from 'react';
import { useTheme, type ThemeName } from '@/lib/theme';
import { toHex, useTokenColors, type TokenColors } from '@/lib/theme-colors';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#rrggbb" for any CSS colour string. Hex passes straight through (no canvas probe, identical on the server). */
export const hexOf = (value: string): string => {
  const text = String(value ?? '').trim();
  const match = HEX.exec(text);
  if (match) return match[1].length === 3 ? `#${match[1].replace(/./g, digit => digit + digit)}` : text;
  return toHex(text);
};

const channels = (hex: string): number[] => [1, 3, 5].map(index => parseInt(hexOf(hex).slice(index, index + 2), 16));

/** Straight sRGB mix of two colours: amount 0 gives `from`, 1 gives `to`. Used to derive quiet shades from tokens. */
export const mixHex = (from: string, to: string, amount: number): string => {
  const a = channels(from);
  const b = channels(to);
  const t = Math.min(1, Math.max(0, amount));
  return `#${a
    .map((value, index) =>
      Math.round(value + (b[index] - value) * t)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
};

/** `color` at `percent`% opacity, as a CSS value (works for hex, rgb() and var(--token) alike). */
export const tint = (color: string, percent: number): string =>
  `color-mix(in srgb, ${color} ${Math.round(Math.min(100, Math.max(0, percent)))}%, transparent)`;

export interface BackgroundTheme {
  theme: ThemeName;
  /** true inside the paper theme: components default their `lightMode` from it. */
  light: boolean;
  tokens: TokenColors;
}

export const useBackgroundTheme = (): BackgroundTheme => {
  const theme = useTheme();
  const tokens = useTokenColors();
  return { theme, light: theme === 'paper', tokens };
};

/**
 * Root classes for every background. `pointer-events-none` is safe because the components listen for the
 * pointer on `window`; pass `pointer-events-auto` in `className` only if the layer itself must take clicks.
 */
export const BACKGROUND_ROOT =
  'pointer-events-none relative h-full w-full overflow-hidden data-[gl=off]:[background:var(--rb-bg-fallback)] data-[gl=off]:[&>canvas]:invisible';

/** Adds the fallback layer's CSS value to a style object. */
export const withFallback = (style: CSSProperties | undefined, fallback: string): CSSProperties =>
  ({ ...style, '--rb-bg-fallback': fallback }) as CSSProperties;

/** Call from the mount effect: `false` when WebGL2 or the shaders are unavailable (shows the CSS fallback). */
export const setGlState = (container: HTMLElement | null, ok: boolean): void => {
  if (!container) return;
  if (ok) delete container.dataset.gl;
  else container.dataset.gl = 'off';
};
