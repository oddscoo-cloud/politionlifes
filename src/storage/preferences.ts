export type Theme = 'light' | 'dark';

const themeKey = 'beyond-president-theme';

export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class InvalidThemePreferenceError extends Error {
  constructor(value: string) {
    super(`Unsupported saved theme: ${value}`);
    this.name = 'InvalidThemePreferenceError';
  }
}

export function readTheme(storage: PreferenceStorage = window.localStorage): Theme {
  const saved = storage.getItem(themeKey);
  if (saved === null || saved === 'light' || saved === 'dark') return saved ?? 'light';
  throw new InvalidThemePreferenceError(saved);
}

export function writeTheme(theme: Theme, storage: PreferenceStorage = window.localStorage): void {
  storage.setItem(themeKey, theme);
}
