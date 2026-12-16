import { describe, expect, it } from 'vitest';
import { applyChoice, createGame, createGameV2, currentScenario } from '../sim/game';
import { InvalidSaveError, readBackup, readSave, restoreBackup, writeSave } from './save';
import type { SaveStorage } from './save';

class MemoryStorage implements SaveStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe('independent save slots', () => {
  it('keeps V1, backs up V2, rejects corruption and restores explicitly', () => {
    const storage = new MemoryStorage();
    const candidate = { name: 'Ада', background: 'Мэр' };
    const pledges = ['health', 'jobs', 'regions'] as const;
    const old = createGame(candidate, pledges);
    const first = createGameV2(candidate, pledges, 7);
    writeSave(old, storage);
    writeSave(first, storage);
    const second = applyChoice(first, currentScenario(first)!.choices[0]!.id);
    writeSave(second, storage);
    expect(readSave(storage, 1)).toEqual(old);
    expect(readBackup(storage)).toEqual(first);
    storage.setItem('beyond-president-save-v2', '{broken');
    expect(() => readSave(storage, 2)).toThrow(InvalidSaveError);
    expect(restoreBackup(storage)).toEqual(first);
    expect(readSave(storage, 2)).toEqual(first);
    storage.setItem('beyond-president-save-v2', '{"version":3}');
    expect(() => restoreBackup(storage)).toThrow(InvalidSaveError);
    expect(storage.getItem('beyond-president-save-v2')).toBe('{"version":3}');
  });
});
