import { describe, expect, it } from 'vitest';
import { applyChoice, applyChoiceCommand, beginTerm, createGameV2, currentScenario, dispatchCommand, electionScore, electionThreshold, electionWon } from './game';
import { nextRandom } from './random';
import type { GameState, GameStateV2, PledgeId } from './types';
import { readSave, writeSave } from '../storage/save';
import type { SaveStorage } from '../storage/save';

const candidate = { name: 'Ада', background: 'Мэр города' };
const pledges: readonly PledgeId[] = ['health', 'jobs', 'regions'];
const initial = () => createGameV2(candidate, pledges, 123);

class MemoryStorage implements SaveStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe('V2 control engine', () => {
  it('uses the fixed mulberry32 vector', () => {
    let state = 0;
    const values: number[] = [];
    for (let i = 0; i < 3; i++) {
      const next = nextRandom(state);
      state = next.state;
      values.push(next.value * 4294967296);
    }
    expect(values).toEqual([1144304738, 1416247, 958946056]);
  });

  it('applies the Valley profile once without changing the control start', () => {
    const control = initial();
    const valley = createGameV2(candidate, pledges, 123, 'valley');
    expect(valley.stats.budget).toBe(control.stats.budget + 4);
    expect(valley.groups.rural).toBe(control.groups.rural - 6);
    expect(valley.history[0]!.actualDelta).toEqual({ budget: 4, rural: -6 });
    const next = applyChoice(valley, 'clear-plan');
    expect(next.stats.budget).toBe(valley.stats.budget);
  });

  it('exhaustively applies one threshold to the old campaign cards', () => {
    const scores: number[] = [];
    let wins = 0;
    function visit(state: GameState) {
      if (state.phase !== 'campaign') {
        const score = state.electionScore!;
        scores.push(score);
        expect(state.phase === 'election').toBe(electionWon(state, score));
        if (state.phase === 'election') {
          wins++;
          expect(beginTerm(state).phase).toBe('presidency');
        } else {
          expect(() => beginTerm({ ...state, phase: 'election' })).toThrow();
        }
        return;
      }
      for (const choice of currentScenario(state)!.choices) visit(applyChoice(state, choice.id));
    }
    visit(initial());
    expect(electionThreshold(initial())).toBe(54.2);
    expect(electionWon(initial(), 54.2)).toBe(true);
    expect(electionWon(initial(), 54.1)).toBe(false);
    expect(scores).toHaveLength(729);
    expect(wins).toBe(444);
    expect([Math.min(...scores), Math.max(...scores)]).toEqual([52.5, 56.1]);
  });

  it('keeps the existing floating-point election result on a half-tenth boundary', () => {
    let game: GameState = initial();
    for (const id of ['clear-plan', 'regional-talks', 'phase-reform', 'publish-context', 'local-councils', 'contrast']) {
      game = applyChoice(game, id);
    }
    expect(game.electionScore).toBe(54.1);
    expect(game.phase).toBe('defeated');
  });

  it('recounts the Valley profile rather than assuming the control distribution', () => {
    let wins = 0;
    let total = 0;
    function visit(state: GameState) {
      if (state.phase !== 'campaign') {
        total++;
        if (state.phase === 'election') wins++;
        return;
      }
      for (const choice of currentScenario(state)!.choices) visit(applyChoice(state, choice.id));
    }
    visit(createGameV2(candidate, pledges, 123, 'valley'));
    expect({ total, wins }).toEqual({ total: 729, wins: 325 });
  });

  it('ignores a repeated command and resumes the same seeded state after loading', () => {
    const storage = new MemoryStorage();
    const start = initial();
    const choice = currentScenario(start)!.choices[0]!;
    const next = applyChoiceCommand(start, start.revision, choice.id);
    expect(applyChoiceCommand(next, start.revision, choice.id)).toBe(next);
    expect(applyChoiceCommand(next, next.revision, 'invalid')).toBe(next);
    writeSave(next, storage);
    const loaded = readSave(storage, 2) as GameStateV2;
    expect(loaded).toEqual(next);
    const second = currentScenario(next)!.choices[1]!.id;
    expect(JSON.stringify(applyChoiceCommand(loaded, loaded.revision, second)))
      .toBe(JSON.stringify(applyChoiceCommand(next, next.revision, second)));
    expect(electionScore(loaded.stats, loaded.groups)).toBe(electionScore(next.stats, next.groups));
  });

  it('records actual clamped deltas, the cause and the turn', () => {
    const start = initial();
    const state = { ...start, stats: { ...start.stats, trust: 99, popularity: 100 }, groups: { ...start.groups, families: 100 } };
    const next = applyChoiceCommand(state, 0, 'clear-plan');
    expect(next.causes[0]).toMatchObject({
      turn: 1, kind: 'choice', cardId: 'campaign-1', answerId: 'clear-plan',
      actualDelta: { trust: 1, institutions: 1, workers: 1 },
    });
  });

  it('saves and reloads every phase of a complete control term', () => {
    const storage = new MemoryStorage();
    let game: GameState = initial();
    for (let i = 0; i < 6; i++) game = applyChoice(game, currentScenario(game)!.choices[0]!.id);
    expect(game.phase).toBe('election');
    writeSave(game, storage);
    if (game.version !== 2) throw new Error('V2 expected');
    expect(dispatchCommand(game, { kind: 'beginTerm', expectedRevision: game.revision - 1 })).toBe(game);
    game = beginTerm(readSave(storage, 2)!);
    for (let i = 0; i < 48; i++) {
      writeSave(game, storage);
      expect(readSave(storage, 2)).toEqual(game);
      game = applyChoice(game, currentScenario(game)!.choices[0]!.id);
    }
    expect(game.phase).toBe('finished');
    writeSave(game, storage);
    expect(readSave(storage, 2)).toEqual(game);
  });
});
