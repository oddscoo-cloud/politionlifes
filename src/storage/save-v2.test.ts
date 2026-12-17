import { describe, expect, it } from 'vitest';
import { applyChoice, beginTerm, createGame, createGameV2, currentScenario } from '../sim/game';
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

  it('upgrades the earlier V2 format without guessing choices and rejects damaged new fields', () => {
    const storage = new MemoryStorage();
    const first = createGameV2({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions'], 7);
    const next = applyChoice(first, currentScenario(first)!.choices[0]!.id);
    const legacy = JSON.parse(JSON.stringify(next)) as Record<string, unknown>;
    for (const key of ['step', 'countryId', 'backgroundId', 'flagshipId', 'flags', 'people', 'bills', 'crises',
      'usedIds', 'activeCardId', 'answerOrder', 'pending', 'obligations', 'inauguration']) delete legacy[key];
    legacy.history = (legacy.history as { date: string; title: string; detail: string }[])
      .map(({ date, title, detail }) => ({ date, title, detail }));
    storage.setItem('beyond-president-save-v2', JSON.stringify(legacy));
    const upgraded = readSave(storage, 2)!;
    expect(upgraded.version).toBe(2);
    if (upgraded.version !== 2) throw new Error('V2 expected');
    expect(upgraded.causes[0]!.answerId).toBe('clear-plan');
    expect(upgraded.history[1]).toMatchObject({ id: 'choice-1', answerId: 'clear-plan' });
    writeSave(upgraded, storage);
    expect(readSave(storage, 2)).toEqual(upgraded);
    const damaged = { ...upgraded, activeCardId: 'campaign-4' };
    storage.setItem('beyond-president-save-v2', JSON.stringify(damaged));
    expect(() => readSave(storage, 2)).toThrow(InvalidSaveError);
  });

  it('refuses to overwrite unknown versions in either slot or restore over future V2 rules', () => {
    const storage = new MemoryStorage();
    const old = createGame({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions']);
    const next = createGameV2({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions'], 7);
    storage.setItem('beyond-president-save', '{"version":3}');
    expect(() => writeSave(old, storage)).toThrow(InvalidSaveError);
    storage.setItem('beyond-president-save-v2-backup', JSON.stringify(next));
    storage.setItem('beyond-president-save-v2', '{"version":2,"rulesVersion":99}');
    expect(() => restoreBackup(storage)).toThrow(InvalidSaveError);
    expect(storage.getItem('beyond-president-save-v2')).toBe('{"version":2,"rulesVersion":99}');
  });

  it('reconstructs the inauguration snapshot of an earlier V2 save from actual deltas', () => {
    const storage = new MemoryStorage();
    let game = createGameV2({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions'], 1) as ReturnType<typeof createGame>;
    for (let i = 0; i < 6; i++) game = applyChoice(game, currentScenario(game)!.choices[0]!.id);
    game = beginTerm(game);
    const snapshot = { stats: game.stats, groups: game.groups, promises: game.promises };
    for (let i = 0; i < 12; i++) game = applyChoice(game, currentScenario(game)!.choices[0]!.id);
    const legacy = JSON.parse(JSON.stringify(game)) as Record<string, unknown>;
    for (const key of ['step', 'countryId', 'backgroundId', 'flagshipId', 'flags', 'people', 'bills', 'crises',
      'usedIds', 'activeCardId', 'answerOrder', 'pending', 'obligations', 'inauguration']) delete legacy[key];
    legacy.history = (legacy.history as { date: string; title: string; detail: string }[])
      .map(({ date, title, detail }) => ({ date, title, detail }));
    storage.setItem('beyond-president-save-v2', JSON.stringify(legacy));
    const restored = readSave(storage, 2)!;
    expect(restored.version === 2 && restored.inauguration).toEqual(snapshot);
  });

  it('rejects broken journal links, expired queues and inconsistent RNG', () => {
    const storage = new MemoryStorage();
    const game = createGameV2({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions'], 1);
    const damaged = [
      { ...game, rngState: 0 },
      { ...game, history: [...game.history, { ...game.history[0]!, id: 'effect-1', kind: 'effect', causeId: 'missing' }] },
      { ...game, pending: [{ id: 'p1', createdTurn: 1, dueTurn: 1, sourceEntryId: 'start',
        payload: { kind: 'letter', delay: 1, text: 'Позже', effect: { delta: {} } } }] },
    ];
    for (const state of damaged) {
      storage.setItem('beyond-president-save-v2', JSON.stringify(state));
      expect(() => readSave(storage, 2)).toThrow(InvalidSaveError);
    }
  });
});

it('rejects another tab and a replaced run even at the same revision', () => {
  const storage = new MemoryStorage();
  const a = { ...createGameV2({ name: 'А', background: 'Мэр' }, ['jobs','homes','health'], 1), runId: 'one' };
  writeSave(a, storage, null);
  const b = applyChoice(a, a.answerOrder[0]!);
  writeSave(b, storage, a);
  expect(() => writeSave(applyChoice(a, a.answerOrder[1]!), storage, a)).toThrow(/вкладке/);
  expect(readSave(storage, 2)).toEqual(b);
  const replacement = { ...a, runId: 'two' };
  writeSave(replacement, storage, b);
  expect(() => writeSave(b, storage, a)).toThrow(/вкладке/);
  expect(readBackup(storage)).toEqual(b);
});

it('keeps the last valid turn on quota failure and retries once', () => {
  const storage = new MemoryStorage();
  const a = createGameV2({ name: 'А', background: 'Мэр' }, ['jobs','homes','health'], 1);
  writeSave(a, storage);
  const b = applyChoice(a, a.answerOrder[0]!);
  const put = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (!key.endsWith('backup')) throw new Error('quota');
    put(key, value);
  };
  expect(() => writeSave(b, storage, a)).toThrow('quota');
  expect(readSave(storage, 2)).toEqual(a);
  storage.setItem = put;
  writeSave(b, storage, a);
  writeSave(b, storage, a);
  expect(readBackup(storage)).toEqual(a);
});

it('resumes after every choice through all 48 months', () => {
  const storage = new MemoryStorage();
  let state: ReturnType<typeof createGame> | ReturnType<typeof createGameV2> =
    createGameV2({ name: 'А', background: 'Мэр' }, ['health','jobs','regions'], 42);
  writeSave(state, storage);
  for (let step = 0; step < 55; step++) {
    const next = state.phase === 'election' ? beginTerm(state) : applyChoice(state, currentScenario(state)!.choices[0]!.id);
    writeSave(next, storage, state);
    state = readSave(storage, 2)!;
    expect(state).toEqual(next);
  }
  expect(state.phase).toBe('finished');
});
