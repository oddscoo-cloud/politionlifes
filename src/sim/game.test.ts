import { describe, expect, it } from 'vitest';
import { beginTerm, applyChoice, createGame, currentScenario } from './game';
import type { PledgeId } from './types';
import { writeSave } from '../storage/save';
import type { SaveStorage } from '../storage/save';

const pledges: readonly PledgeId[] = ['health', 'jobs', 'regions'];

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

describe('presidential simulator flow', () => {
  it('moves from a six-month campaign through election into a complete term', () => {
    let game = createGame({ name: 'Ада', background: 'Мэр города' }, pledges);
    for (let month = 0; month < 6; month += 1) {
      const choice = currentScenario(game)?.choices[0];
      expect(choice).toBeDefined();
      game = applyChoice(game, choice!.id);
    }

    expect(game.phase).toBe('election');
    game = beginTerm(game);
    expect(game.phase).toBe('presidency');
    expect(() => writeSave(game, new MemoryStorage())).not.toThrow();
    for (let month = 0; month < 48; month += 1) {
      const choice = currentScenario(game)?.choices[0];
      expect(choice).toBeDefined();
      game = applyChoice(game, choice!.id);
    }

    expect(game.phase).toBe('finished');
    expect(game.month).toBe(48);
    expect(game.history.at(-1)?.title).toBe('Президентский срок завершён');
  });

  it('rejects candidate setup without exactly three distinct pledges', () => {
    expect(() => createGame({ name: 'Ада', background: 'Мэр города' }, ['health', 'health'])).toThrow();
  });
});
