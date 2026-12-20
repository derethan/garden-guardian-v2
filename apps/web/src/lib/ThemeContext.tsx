import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'gg_v2_theme';
export const DARK_THEME_COLOR = '#090d0b';
export const LIGHT_THEME_COLOR = '#f3f5f4';

export function readStoredTheme(
  storage?: Pick<Storage, 'getItem'> | null,
): ResolvedTheme | null {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    const raw = store?.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredTheme(
  preference: ThemePreference,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    if (!store) return;
    if (preference === 'system') {
      store.removeItem(THEME_STORAGE_KEY);
    } else {
      store.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Ignore storage errors (e.g. blocked site data); theme still applies in memory.
  }
}

export function detectSystemTheme(
  matchMediaFn?: (query: string) => Pick<MediaQueryList, 'matches'>,
): ResolvedTheme {
  const mm =
    matchMediaFn ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : undefined);

  if (!mm) return 'dark';
  if (mm('(prefers-color-scheme: light)').matches) return 'light';
  if (mm('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'dark';
}

export function resolveTheme(
  preference: ThemePreference,
  systemTheme: ResolvedTheme,
): ResolvedTheme {
  return preference === 'system' ? systemTheme : preference;
}

/**
 * Smart 2-state toggle logic: switches to the opposite of the currently
 * rendered theme. If that target matches the current OS preference, reverts
 * to `'system'` (clearing localStorage) rather than invisibly pinning it.
 */
export function computeSmartTogglePreference(
  resolvedTheme: ResolvedTheme,
  systemTheme: ResolvedTheme,
): ThemePreference {
  const target: ResolvedTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
  return target === systemTheme ? 'system' : target;
}

export function applyThemeToDocument(
  preference: ThemePreference,
  resolvedTheme: ResolvedTheme,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(resolvedTheme);

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute(
      'content',
      preference === 'system' ? 'dark light' : preference,
    );
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      'content',
      resolvedTheme === 'light' ? LIGHT_THEME_COLOR : DARK_THEME_COLOR,
    );
  }
}

interface ThemeContextValue {
  preference: ThemePreference;
  systemTheme: ResolvedTheme;
  resolvedTheme: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => readStoredTheme() ?? 'system',
  );
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() =>
    detectSystemTheme(),
  );

  const resolvedTheme = resolveTheme(preference, systemTheme);

  useEffect(() => {
    applyThemeToDocument(preference, resolvedTheme);
  }, [preference, resolvedTheme]);

  // Follow live OS color-scheme changes without removing explicit overrides
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const lightMq = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = () => {
      setSystemTheme(detectSystemTheme());
    };
    lightMq.addEventListener('change', handleChange);
    return () => lightMq.removeEventListener('change', handleChange);
  }, []);

  // Sync theme changes across tabs on the same device
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      const next =
        event.newValue === 'light' || event.newValue === 'dark'
          ? event.newValue
          : 'system';
      setPreferenceState(next);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    writeStoredTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = computeSmartTogglePreference(resolvedTheme, systemTheme);
    setPreferenceState(next);
    writeStoredTheme(next);
  }, [resolvedTheme, systemTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      systemTheme,
      resolvedTheme,
      setPreference,
      toggleTheme,
    }),
    [preference, systemTheme, resolvedTheme, setPreference, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
