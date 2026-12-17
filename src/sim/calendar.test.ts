import { it, expect } from 'vitest';
import { createStory, applyChoice, beginTerm, dispatchCommand, currentScenario } from './game';
import { reserve } from './calendar';
import { validateCatalog } from './events';
import { cards, dates, eventCatalog } from '../data/events/catalog';
import { writeSave, readSave } from '../storage/save';
import type { GameStateV2 } from './types';

function term(seed: number) {
  let s = createStory({ name: 'Ада', background: 'Врач' }, ['jobs', 'homes', 'regions'], seed);
  for (const id of ['route', 'retraining', 'sign', 'publish-context', 'regional-fund', 'fact-check'])
    s = applyChoice(s, id) as GameStateV2;
  return beginTerm(s) as GameStateV2;
}

it('reserves around annual reports, falls back to letters and ends on time', () => {
  validateCatalog(eventCatalog);
  const s = { ...term(1), month: 9 };
  const a = cards.get('F01')!.answers[0]!;
  expect(reserve(s, a, 'x')?.dueTurn).toBe(19);
  const pending = [reserve(s, a, 'x')!];
  pending.push(reserve({ ...s, pending }, a, 'y')!);
  expect(reserve({ ...s, pending }, a, 'z')?.payload.kind).toBe('letter');
  expect(reserve({ ...s, month: 46 }, a, 'z')?.dueTurn).toBe(54);
  expect(reserve({ ...s, month: 47 }, a, 'z')).toBeUndefined();
});

it('plays unique calendars, resolves reservations and reloads before each decision', () => {
  const reached = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    let s = term(seed);
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    };
    const due = new Map<number, string>();
    for (let m = 1; m <= 48; m++) {
      if (s.step === 'agenda')
        s = dispatchCommand(s, { kind: 'agenda', id: 'skip', expectedRevision: s.revision });
      if (seed <= 3) {
        writeSave(s, store, readSave(store, 2));
        s = readSave(store, 2) as GameStateV2;
      }
      const id = s.activeCardId!;
      reached.add(id);
      if (dates[m] || due.has(m)) expect(id).toBe(dates[m] ?? due.get(m));
      const choices = currentScenario(s)!.choices.filter((c) => !(c.changes.budget! < 0));
      expect(choices.length).toBeGreaterThanOrEqual(2);
      s = applyChoice(s, choices[(seed + m) % choices.length]!.id) as GameStateV2;
      for (const e of s.pending) if (e.payload.kind === 'scene') due.set(e.dueTurn - 6, e.payload.target);
    }
    expect(new Set(s.usedIds.slice(6)).size).toBe(48);
    expect(s.pending).toHaveLength(0);
    expect(s.phase).toBe('finished');
  }
  expect(reached.size).toBeGreaterThan(54);
});

it('reproduces the same opening and rejects an altered active card after restart', () => {
  const s = term(123);
  const start = dispatchCommand(s, { kind: 'agenda', id: 'skip', expectedRevision: s.revision });
  const repeat = dispatchCommand(term(123), { kind: 'agenda', id: 'skip', expectedRevision: s.revision });
  expect(start).toEqual(repeat);
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  expect(() => writeSave({ ...start, activeCardId: 'middle' }, storage)).toThrow();
});

it('reserves all seven branches and shows each unlocked route', () => {
  const state = term(1);
  const targets = [];
  for (const card of eventCatalog)
    for (const answer of card.answers)
      if (answer.follow?.kind === 'scene') {
        targets.push(answer.follow.target);
        const event = reserve({ ...state, month: 8 }, answer, 'origin')!;
        expect(event.payload.kind).toBe('scene');
        expect(
          cards.get(answer.follow.target)!.answers.filter((a) => !a.cost && !a.requires.length).length
        ).toBeGreaterThanOrEqual(2);
      }
  expect(targets.sort()).toEqual(['F02', 'F03', 'F04', 'H02', 'H03', 'J02', 'J03']);
});
