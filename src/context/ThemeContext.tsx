'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

interface ThemeContextValue {
  darkMode: boolean;
  toggleTheme: () => void;
  setDarkMode: (enabled: boolean) => void;
  buttonText: string;
}

const ThemeContext = createContext<ThemeContextValue>({
  darkMode: false,
  toggleTheme: () => {},
  setDarkMode: () => {},
  buttonText: '🌙  Dark Mode',
});

const STORAGE_KEY = 'rockpizza_dark_mode';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = useState(false);

  const applyThemeClass = (enabled: boolean) => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', enabled);
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) === 'true';
      setDarkModeState(saved);
      applyThemeClass(saved);
    } catch {
      // ignore storage errors
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue === 'true';
        setDarkModeState(next);
        applyThemeClass(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setDarkMode = (enabled: boolean) => {
    setDarkModeState(enabled);
    applyThemeClass(enabled);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  };

  const toggleTheme = () => {
    setDarkMode(!darkMode);
  };

  const buttonText = darkMode ? '☀  Light Mode' : '🌙  Dark Mode';

  return (
    <ThemeContext.Provider
      value={{ darkMode, toggleTheme, setDarkMode, buttonText }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
