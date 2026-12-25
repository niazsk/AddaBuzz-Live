import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

interface ThemeContextType {
  /** Resolved palette actually in effect ('light' | 'dark'). */
  theme: ResolvedTheme;
  /** Persisted user preference ('system' | 'light' | 'dark'). */
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  themeMode: 'system',
  setThemeMode: () => {},
  setTheme: () => {},
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('addabuzz-theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // fallback
    }
    return 'system';
  });

  const [systemDark, setSystemDark] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const theme: ResolvedTheme =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  const setThemeMode = (nextMode: ThemeMode) => {
    setThemeModeState(nextMode);
    try {
      localStorage.setItem('addabuzz-theme', nextMode);
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  };

  useEffect(() => {
    const root = document.documentElement;
    document.getElementById('addabuzz-light-theme')?.remove();

    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    root.setAttribute('data-theme', themeMode);

    // Sync Android status/navigation bar icon appearance (insets untouched).
    try {
      const bridge = (
        window as {
          AddaBuzzApp?: { setLightSystemBars?: (light: boolean) => void };
        }
      ).AddaBuzzApp;
      bridge?.setLightSystemBars?.(theme === 'light');
    } catch {
      // ignore non-native environments
    }
    window.dispatchEvent(
      new CustomEvent('addabuzz:theme-change', { detail: { themeMode, theme } })
    );
  }, [theme, themeMode]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themeMode,
        setThemeMode,
        setTheme: setThemeMode,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
