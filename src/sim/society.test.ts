import { expect, it } from 'vitest';
import { createStory, applyChoice, beginTerm } from './game';
import { agendaOptions, decideAgenda } from './government';
import { urgent, watch, thresholds } from './society';
import { deckScenario } from './calendar';
import type { GameStateV2 } from './types';

function base(background = 'Врач') {
  let s = createStory({ name: 'Тест', background }, ['health', 'regions', 'jobs'], 7);
  for (const id of ['route', 'retraining', 'sign', 'publish-context', 'regional-fund', 'fact-check'])
    s = applyChoice(s, id) as GameStateV2;
  return beginTerm(s) as GameStateV2;
}

it('gives each crisis two stages with a three-month delay and a free escape', () => {
  for (const [key, , , limit, exit] of thresholds) {
    const s = base();
    const low = { ...s, stats: { ...s.stats, [key]: limit }, month: 1 };
    const first = urgent(low)!;
    expect(first).toBe('crisis-' + key + '-1');
    const choices = deckScenario(low, first)!.choices;
    expect(choices.filter((a) => (a.changes.budget ?? 0) >= 0).length).toBeGreaterThanOrEqual(2);
    const seen = watch({
      ...low,
      usedIds: [...s.usedIds, first],
      causes: [...s.causes, { ...s.causes[0]!, cardId: first, turn: 8 }],
    });
    expect(urgent(seen)).toBeUndefined();
    expect(urgent({ ...seen, month: 4 })).toBe('crisis-' + key + '-2');
    expect(watch({ ...seen, stats: { ...seen.stats, [key]: exit } }).crises).toHaveLength(0);
  }
});
it('warns, petitions and cancels after support reaches 45', () => {
  const s = base();
  const one = watch({ ...s, groups: { ...s.groups, families: 39 } });
  expect(urgent(one)).toBeUndefined();
  const two = watch(one);
  expect(urgent(two)).toBe('demand-families-1');
  expect(urgent({ ...two, groups: { ...two.groups, families: 45 } })).toBeUndefined();
});
it('consumes the five career actions only once', () => {
  for (const career of ['Мэр города', 'Юрист', 'Предприниматель', 'Общественный деятель']) {
    const s = base(career);
    const start = {
      ...s,
      stats: { ...s.stats, parliament: 48 },
      groups: { ...s.groups, families: 39 },
      promises: s.promises.map((p) => ({ ...p, progress: career === 'Юрист' ? 1 : 0 })),
    };
    const option = agendaOptions(start).find((a) => a.id.startsWith('skill-'))!;
    const next = decideAgenda(start, option.id);
    expect(next.flags.skillUsed).toBe(true);
    expect(agendaOptions({ ...next, step: 'agenda' }).some((a) => a.id.startsWith('skill-'))).toBe(false);
  }
  const s = base();
  const crisis = 'crisis-budget-1';
  const available = (state: GameStateV2) => deckScenario(state, crisis)!.choices.some((c) => c.id === 'medic');
  expect(available(s)).toBe(true);
  expect(available(watch({ ...s, causes: [{ ...s.causes[0]!, answerId: 'medic', cardId: crisis }] }))).toBe(false);
});
