"use client";

import { createContext, useContext, useSyncExternalStore, type HTMLAttributes, type ReactNode } from "react";
import type { Portal } from "./types";

export type ThemeName = "workspace" | "paper" | "console";

const ThemeContext = createContext<ThemeName>("workspace");
const AudienceContext = createContext<Portal>("client");

export const useTheme = () => useContext(ThemeContext);
export const useAudience = () => useContext(AudienceContext);

const appearanceKey = "arbor.appearance";

function readSystemAppearance(): boolean {
  try { return localStorage.getItem(appearanceKey) === "system"; }
  catch { return false; }
}

function subscribeAppearance(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(appearanceKey, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(appearanceKey, update);
  };
}

export function useSystemAppearance() {
  return useSyncExternalStore(subscribeAppearance, readSystemAppearance, () => false);
}

export function setSystemAppearance(enabled: boolean) {
  try { localStorage.setItem(appearanceKey, enabled ? "system" : "light"); }
  catch { return; }
  window.dispatchEvent(new Event(appearanceKey));
}

export function ThemeScope({
  theme,
  audience,
  root = false,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { theme: ThemeName; audience?: Portal; root?: boolean; children: ReactNode }) {
  const parent = useAudience();
  return (
    <ThemeContext.Provider value={theme}>
      <AudienceContext.Provider value={audience ?? (theme === "console" ? "employee" : parent)}>
        <div {...rest} data-theme={theme} data-theme-root={root ? theme : undefined}>{children}</div>
      </AudienceContext.Provider>
    </ThemeContext.Provider>
  );
}
