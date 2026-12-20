import { describe, expect, it } from 'vitest';
import {
  THEME_STORAGE_KEY,
  computeSmartTogglePreference,
  detectSystemTheme,
  readStoredTheme,
  resolveTheme,
  writeStoredTheme,
} from '../ThemeContext';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('ThemeContext waterfall & helpers', () => {
  it('reads valid stored theme overrides and ignores invalid values', () => {
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'light' }))).toBe('light');
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'dark' }))).toBe('dark');
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'system' }))).toBeNull();
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'invalid' }))).toBeNull();
    expect(readStoredTheme(createMemoryStorage())).toBeNull();
  });

  it('handles storage exceptions gracefully', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readStoredTheme(throwingStorage)).toBeNull();
    expect(() => writeStoredTheme('light', throwingStorage)).not.toThrow();
    expect(() => writeStoredTheme('system', throwingStorage)).not.toThrow();
  });

  it('persists explicit overrides and removes storage key for system', () => {
    const store = createMemoryStorage();
    writeStoredTheme('light', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBe('light');

    writeStoredTheme('dark', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBe('dark');

    writeStoredTheme('system', store);
    expect(store.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('detects device preference and falls back to site default dark', () => {
    expect(
      detectSystemTheme((q) => ({ matches: q === '(prefers-color-scheme: light)' })),
    ).toBe('light');
    expect(
      detectSystemTheme((q) => ({ matches: q === '(prefers-color-scheme: dark)' })),
    ).toBe('dark');
    // Neither matches -> site default is dark
    expect(detectSystemTheme(() => ({ matches: false }))).toBe('dark');
  });

  it('resolves waterfall: stored override -> system preference -> site default dark', () => {
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', 'dark')).toBe('dark');
  });

  it('smart 2-state toggle pins opposite theme and reverts to system when matching OS', () => {
    // OS is light, currently following OS (light) -> toggle pins 'dark'
    expect(computeSmartTogglePreference('light', 'light')).toBe('dark');
    // OS is light, currently pinned 'dark' -> toggle reverts to 'system' (light)
    expect(computeSmartTogglePreference('dark', 'light')).toBe('system');
    // OS is dark, currently following OS (dark) -> toggle pins 'light'
    expect(computeSmartTogglePreference('dark', 'dark')).toBe('light');
    // OS is dark, currently pinned 'light' -> toggle reverts to 'system' (dark)
    expect(computeSmartTogglePreference('light', 'dark')).toBe('system');
  });
});
