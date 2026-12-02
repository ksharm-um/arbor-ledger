"use client";

import { createContext, useContext, type HTMLAttributes, type ReactNode } from "react";

/**
 * The two visual themes (tokens live in app/globals.css):
 *   "paper"   - warm ledger paper, ink-black controls, evergreen accent (client portal)
 *   "console" - near-black instrument console, leaf-lime signal (employee portal, landing)
 */
export type ThemeName = "paper" | "console";

const ThemeContext = createContext<ThemeName>("paper");

/** The theme of the nearest <ThemeScope>. Overlays use it so content portaled to <body> keeps its theme. */
export function useTheme(): ThemeName {
  return useContext(ThemeContext);
}

/**
 * Sets the theme for everything inside it. Scopes can nest (a paper preview inside the console).
 * `root` marks the scope that owns the route, so the <html> background and native colour scheme follow it.
 */
export function ThemeScope({
  theme,
  root = false,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, "children"> & { theme: ThemeName; root?: boolean; children: ReactNode }) {
  return (
    <ThemeContext.Provider value={theme}>
      <div {...rest} data-theme={theme} data-theme-root={root ? theme : undefined}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
