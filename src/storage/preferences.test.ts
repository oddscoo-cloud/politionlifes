import { describe, expect, it } from 'vitest';
import { InvalidThemePreferenceError, readTheme, writeTheme } from './preferences';
import type { PreferenceStorage } from './preferences';

class MemoryStorage implements PreferenceStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe('saved theme preference', () => {
  it('defaults to light and restores a selected dark theme', () => {
    const storage = new MemoryStorage();
    expect(readTheme(storage)).toBe('light');
    writeTheme('dark', storage);
    expect(readTheme(storage)).toBe('dark');
  });

  it('surfaces an unsupported saved value', () => {
    const storage = new MemoryStorage();
    storage.setItem('beyond-president-theme', 'neon');
    expect(() => readTheme(storage)).toThrow(InvalidThemePreferenceError);
  });
});
