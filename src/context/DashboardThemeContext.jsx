import { createContext, useContext, useMemo } from 'react';

/*
 * The dashboard is light only (owner, 13 Dec 2026: "remove dark mode").
 *
 * There is one palette, so there is one thing to get right: status colours
 * mean the same on every screen, and nothing is designed twice. The provider
 * stays so the shell and the CSS keep their `data-dash-theme="light"` hook;
 * any old stored choice ('tradeguardx-dash-theme') is simply never read.
 */
const DashboardThemeContext = createContext(null);
const VALUE = { theme: 'light' };

export function DashboardThemeProvider({ children }) {
  const value = useMemo(() => VALUE, []);
  return <DashboardThemeContext.Provider value={value}>{children}</DashboardThemeContext.Provider>;
}

export function useDashboardTheme() {
  const ctx = useContext(DashboardThemeContext);
  if (!ctx) throw new Error('useDashboardTheme must be used within DashboardThemeProvider');
  return ctx;
}
