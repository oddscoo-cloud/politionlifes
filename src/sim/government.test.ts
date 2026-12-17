import { expect, it } from 'vitest';
import { applyChoice, beginTerm, createGovernmentCampaign, dispatchCommand } from './game';
import { agendaOptions, enterMonth } from './government';
import type { GameStateV2, PledgeId } from './types';

function term(ids: PledgeId[] = ['health','regions','jobs']) {
  const start = createGovernmentCampaign({ name: 'Ада', background: 'Мэр' }, ids, 42);
  let s: GameStateV2 = start;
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

it('settles shortfalls once, preserves zero-cost options and respects deadlines', () => {
  const s = term();
  const poor = { ...s, stats: { ...s.stats, budget: 1 }, month: 1,
    obligations: [{ id: 'due', dueTurn: 8, cost: 4, sourceEntryId: 'start' }] };
  const next = enterMonth(poor);
  expect(next.stats.budget).toBe(0);
  expect(next.stats.services).toBe(s.stats.services - 3);
  expect(next.stats.trust).toBe(s.stats.trust - 3);
  expect(next.obligations).toHaveLength(0);
  expect(enterMonth({ ...s, month: 12 }).stats.trust).toBe(s.stats.trust - 3);
  expect(enterMonth({ ...s, month: 24 }).stats.popularity).toBe(s.stats.popularity - 4);
  const empty = act({ ...s, stats: { ...s.stats, budget: 0 } }, 'skip');
  const choose = (answerId: string) => dispatchCommand(empty, { kind: 'choose', expectedRevision: empty.revision,
    cardId: empty.activeCardId!, answerId });
  expect(choose('health-pilot')).toBe(empty);
  expect(choose('open-calendar').month).toBe(1);
});

it('consumes discounts and votes once and alternates outreach groups', () => {
  const s = term();
  const bonus = { ...s, flags: { ...s.flags, jobsVotes: true, councilVotes: true, pilotDiscount: true } };
  const pilot = act(bonus, 'regions');
  expect(pilot.stats.budget).toBe(s.stats.budget);
  const passed = act(quarter(pilot,46),'regions');
  expect(passed.bills[0]?.votes).toBe(52);
  expect(passed.flags.jobsVotes || passed.flags.councilVotes).toBe(false);
  const next = quarter(act(s,'visit-rural'),40);
  expect(act(next,'visit-rural')).toBe(next);
  expect(act(next,'visit-business').groups.business).toBe(s.groups.business + 6);
});

it('charges campaign commitments only on inauguration, including the transport discount', () => {
  for (const win of [true,false]) {
    let s = createGovernmentCampaign({ name: 'Ада', background: 'Мэр' }, ['health','jobs','regions'], 42);
    const path = win ? ['route','tax-pause','sign','publish-context','transport-first','fact-check']
      : ['voucher','tax-pause','declare','move-on','transport-first','contrast'];
    for (const id of path.slice(0,5)) s = applyChoice(s,id) as GameStateV2;
    expect(s.obligations.map(o => o.cost)).toEqual([3,2]);
    s = applyChoice(s,path[5]!) as GameStateV2;
    expect(s.stats.budget).toBe(58);
    if (win) {
      s = beginTerm(s) as GameStateV2;
      expect(s.stats.budget).toBe(53);
    } else expect(s.phase).toBe('defeated');
    expect(s.obligations).toHaveLength(0);
  }
});
