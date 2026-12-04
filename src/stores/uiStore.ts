import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '@/i18n';
import { setLocale } from '@/i18n';

export type Theme = 'light' | 'dark';

interface UIState {
  theme: Theme;
  locale: Locale;
  sidebarCollapsed: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
  toggleSidebar: () => void;
}

/**
 * UI preferences persisted to localStorage. Engine/game settings that must be
 * durable across machines live in SQLite; these are lightweight view prefs.
 */
export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      locale: 'es',
      sidebarCollapsed: false,
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
      setLocale: (locale) => {
        setLocale(locale);
        set({ locale });
      },
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    }),
    {
      name: 'chess-sagnelli-ui',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyTheme(state.theme);
          setLocale(state.locale);
        }
      },
    },
  ),
);

export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
}
