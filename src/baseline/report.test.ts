import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyChoice, beginTerm, createGame, currentScenario } from '../sim/game';
import type { GameState } from '../sim/types';
import { readSave } from '../storage/save';
import { baselineReport, saveFixtures } from './report';

const fixture = JSON.parse(readFileSync('src/baseline/fixtures/v1.json', 'utf8')) as Record<string, GameState>;

describe('V1 baseline', () => {
  it('reproduces the saved report, control values and successful pledge routes', () => {
    const report = baselineReport();
    expect(report).toEqual(JSON.parse(readFileSync('docs/baseline-report.json', 'utf8')));
    expect(report.campaign).toMatchObject({ total: 729, wins: 729, winShare: 1, min: { score: 52.5 }, max: { score: 56.1 } });
    expect(report.strategies.map(({ budget, trust, progress }) => ({ budget, trust, progress }))).toEqual([
      { budget: 0, trust: 100, progress: [4, 0, 0] },
      { budget: 28, trust: 100, progress: [0, 4, 0] },
      { budget: 72, trust: 100, progress: [0, 0, 0] },
    ]);
    expect(report.pledges).toMatchObject({ total: 20, reachable: 10 });
    expect(report.pledges.unreachable).toHaveLength(10);
    expect(report.pledges.unreachable.every((pledges) => pledges.includes('regions'))).toBe(true);

    for (const result of report.pledges.analysis.filter(({ reachable }) => reachable)) {
      let state = createGame({ name: 'Ада', background: 'Мэр города' }, result.pledges);
      while (state.phase === 'campaign') state = applyChoice(state, currentScenario(state)!.choices[0]!.id);
      state = beginTerm(state);
      expect(result.path).toHaveLength(48);
      for (const id of result.path!) state = applyChoice(state, id);
      expect(state.phase).toBe('finished');
      expect(state.promises.every(({ progress }) => progress >= 3)).toBe(true);
    }
  });

  it('loads persistent V1 fixtures and resumes each first-choice route identically', () => {
    expect(saveFixtures()).toEqual(fixture);
    for (const phase of ['campaign', 'election', 'presidency', 'finished']) {
      let state = readSave({
        getItem: () => JSON.stringify(fixture[phase]),
        setItem: () => {},
        removeItem: () => {},
      })!;
      expect(state).toEqual(fixture[phase]);
      while (state.phase !== 'finished') {
        if (state.phase === 'election') state = beginTerm(state);
        else state = applyChoice(state, currentScenario(state)!.choices[0]!.id);
      }
      expect(state).toEqual(fixture.finished);
    }
  });
});
