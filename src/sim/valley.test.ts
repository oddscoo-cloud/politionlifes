import { it, expect } from 'vitest';
import { applyChoice, beginTerm, createValleyCampaign, currentScenario } from './game';
import { fundRoute } from './valley';
import type { GameStateV2 } from './types';
import { readSave, writeSave } from '../storage/save';

function start() {
  return createValleyCampaign({ name: 'Ада', background: 'Врач' }, ['regions','health','jobs'], 1);
}
function choose(s: GameStateV2, id = currentScenario(s)!.choices[0]!.id) {
  return applyChoice(s, id) as GameStateV2;
}
function reload(s: GameStateV2): GameStateV2 {
  const map = new Map<string,string>();
  const storage = { getItem: (k:string) => map.get(k) ?? null,
    setItem: (k:string,v:string) => map.set(k,v), removeItem: (k:string) => map.delete(k) };
  writeSave(s, storage);
  return readSave(storage, 2) as GameStateV2;
}

it('keeps both outcomes reachable for every reply and charges winners only', () => {
  let wins = 0, count = 0;
  const outcomes = new Set<string>();
  function walk(s: GameStateV2) {
    if (s.phase === 'campaign') {
      if (s.month === 2) expect(reload(s)).toEqual(s);
      for (const id of s.answerOrder) walk(choose(s,id));
      return;
    }
    count++;
    const reply = s.causes[2]!.answerId;
    outcomes.add(reply + s.phase);
    expect(reload(s).stats.budget).toBe(s.stats.budget);
    const transport = s.causes[4]!.answerId === 'transport-first';
    expect(s.stats.budget).toBe(58);
    if (s.phase === 'defeated') {
      expect(() => beginTerm(s)).toThrow();
      return;
    }
    wins++;
    const first = reload(beginTerm(s) as GameStateV2);
    const cost = reply === 'sign' ? 3 - Number(transport) : reply === 'declare' ? 2 : 0;
    expect(first.stats.budget).toBe(s.stats.budget - cost - (s.causes[1]!.answerId === 'tax-pause' ? 3 : 0));
    expect(reload(choose(choose(first))).history.at(-1)?.id).toBe('letter');
  }
  walk(start());
  expect([count,wins,outcomes.size]).toEqual([486,227,12]);
});

it('accepts payment through M6 once and penalizes only a missed deadline', () => {
  let s: GameStateV2 = start();
  for (const id of ['route','retraining','defer','publish-context','local-councils','fact-check']) s = reload(choose(s,id));
  s = beginTerm(s) as GameStateV2;
  for (let i=0;i<5;i++) s = reload(choose(s));
  const missed = reload(choose(s));
  expect(missed.history.at(-1)?.id).toBe('overdue');
  expect(fundRoute(missed, missed.revision)).toBe(missed);
  const paid = reload(fundRoute(s, s.revision));
  expect(paid.stats.budget).toBe(s.stats.budget - 4);
  expect(fundRoute(paid, paid.revision)).toBe(paid);
  s = reload(choose(paid));
  expect(s.stats.trust).toBe(missed.stats.trust + 5);
  expect(s.groups.rural).toBe(missed.groups.rural + 10);
  while (s.phase === 'presidency') s = reload(choose(s));
  expect(s.phase).toBe('finished');
});
