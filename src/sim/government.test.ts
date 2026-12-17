import { expect, it } from 'vitest';
import { applyChoice, beginTerm, createValleyCampaign, dispatchCommand } from './game';
import { agendaOptions, enterMonth } from './government';
import type { GameStateV2, PledgeId } from './types';

function term(ids: PledgeId[] = ['health','regions','jobs']) {
  const start = createValleyCampaign({ name: 'Ада', background: 'Мэр' }, ids, 42);
  let s: GameStateV2 = { ...start, flags: { ...start.flags, government: true } };
  for (const answer of ['route','retraining','sign','publish-context','regional-fund','fact-check']) {
    s = applyChoice(s, answer) as GameStateV2;
  }
  return beginTerm(s) as GameStateV2;
}
function act(s: GameStateV2, id: string) {
  return dispatchCommand(s, { kind: 'agenda', expectedRevision: s.revision, id });
}
function quarter(s: GameStateV2, parliament: number) {
  return enterMonth({ ...s, month: s.month + 3, stats: { ...s.stats, parliament } });
}

it('requires a funded pilot and one decision per quarter', () => {
  const s = term();
  expect(s.step).toBe('agenda');
  const poor = { ...s, stats: { ...s.stats, budget: 3 } };
  expect(act(poor, 'health')).toBe(poor);
  const pilot = act({ ...s, stats: { ...s.stats, budget: 4 } }, 'health');
  expect(pilot.stats.budget).toBe(0);
  expect(act(pilot, 'coalition')).toBe(pilot);
  expect(agendaOptions(s).find(o => o.id === 'regions')?.cost).toBe(2);
  expect(agendaOptions(s).find(o => o.id === 'jobs')?.cost).toBe(1);
});

it('rejects 51, allows another vote at 52 and records the price of an amendment', () => {
  const s = quarter(act(term(), 'health'), 51);
  const failed = act(s, 'health');
  expect(failed.bills[0]?.status).toBe('rejected');
  expect(failed.promises[0]?.progress).toBe(1);
  const law = act(quarter(failed, 52), 'health');
  expect(law.bills[1]?.status).toBe('passed');
  const full = act(quarter(law, 49), 'health');
  const amended = act(quarter(act(s, 'amend-health'), 48), 'health');
  expect(full.groups.retirees - amended.groups.retirees).toBe(3);
  expect(enterMonth({ ...amended, month: amended.month + 2 }).history.at(-1)?.text).toContain('малые отделения');
});
