import { describe, expect, it } from 'vitest';
import { createGame } from '../sim/game';
import type { PledgeId } from '../sim/types';
import { InvalidSaveError, readSave, writeSave } from './save';
import type { SaveStorage } from './save';

class MemoryStorage implements SaveStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('local game save', () => {
  it('round-trips a new game and reports malformed saved data', () => {
    const storage = new MemoryStorage();
    const game = createGame(
      { name: 'Ада', background: 'Мэр города' },
      ['health', 'jobs', 'regions'] satisfies readonly PledgeId[],
    );

    writeSave(game, storage);
    expect(readSave(storage)).toEqual(game);

    storage.setItem('beyond-president-save', '{invalid');
    expect(() => readSave(storage)).toThrow(InvalidSaveError);
  });
});
