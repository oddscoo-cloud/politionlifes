import { promiseOptions } from '../data/promises';
import { applyChoice, beginTerm, createGame, currentScenario } from '../sim/game';
import type { GameState, PledgeId } from '../sim/types';

const candidate = { name: 'Ада', background: 'Мэр города' };
const controlPledges: readonly PledgeId[] = ['health', 'jobs', 'regions'];

function choose(state: GameState, index: number): { state: GameState; id: string } {
  const choice = currentScenario(state)?.choices[index];
  if (!choice) throw new Error(`Нет варианта ${index + 1} для ${state.phase}, месяц ${state.month}`);
  return { state: applyChoice(state, choice.id), id: choice.id };
}

function firstCampaign(pledges: readonly PledgeId[]): GameState {
  let state = createGame(candidate, pledges);
  while (state.phase === 'campaign') state = choose(state, 0).state;
  return state;
}

export function enumerateCampaigns() {
  const results: { score: number; phase: GameState['phase']; path: string[] }[] = [];
  function visit(state: GameState, path: string[]) {
    if (state.phase !== 'campaign') {
      if (state.electionScore === null) throw new Error('Нет результата выборов');
      results.push({ score: state.electionScore, phase: state.phase, path });
      return;
    }
    const scenario = currentScenario(state);
    if (!scenario || scenario.choices.length === 0) throw new Error('Пустой сценарий кампании');
    for (const choice of scenario.choices) visit(applyChoice(state, choice.id), [...path, choice.id]);
  }
  visit(createGame(candidate, controlPledges), []);
  const min = results.reduce((a, b) => b.score < a.score ? b : a);
  const max = results.reduce((a, b) => b.score > a.score ? b : a);
  const wins = results.filter(({ phase }) => phase === 'election').length;
  return { total: results.length, wins, winShare: wins / results.length, min, max };
}

export function runStrategy(index: number) {
  let state = beginTerm(firstCampaign(controlPledges));
  const path: string[] = [];
  while (state.phase === 'presidency') {
    const next = choose(state, index);
    state = next.state;
    path.push(next.id);
  }
  return {
    button: index + 1, budget: state.stats.budget, trust: state.stats.trust,
    progress: state.promises.map(({ progress }) => progress), path,
  };
}

function combinations(ids: readonly PledgeId[]): PledgeId[][] {
  const result: PledgeId[][] = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      for (let k = j + 1; k < ids.length; k += 1) {
        result.push([ids[i]!, ids[j]!, ids[k]!]);
      }
    }
  }
  return result;
}

export function analyzePledges(pledges: readonly PledgeId[]) {
  const initial = beginTerm(firstCampaign(pledges));
  let states = new Map<string, { state: GameState; path: string[] }>();
  states.set(initial.promises.map(({ progress }) => progress).join(','), { state: initial, path: [] });
  for (let month = 0; month < 48; month += 1) {
    const next = new Map<string, { state: GameState; path: string[] }>();
    for (const { state, path } of states.values()) {
      const scenario = currentScenario(state);
      if (!scenario || scenario.choices.length === 0) throw new Error(`Нет решений в месяце ${month + 1}`);
      for (const choice of scenario.choices) {
        const result = applyChoice(state, choice.id);
        const key = result.promises.map(({ progress }) => progress).join(',');
        if (!next.has(key)) next.set(key, { state: result, path: [...path, choice.id] });
      }
    }
    states = next;
  }
  const witness = [...states.values()].find(({ state }) =>
    state.phase === 'finished' && state.promises.every(({ progress }) => progress >= 3));
  return { pledges, reachable: !!witness, path: witness?.path ?? null, finalProgressVectors: states.size };
}

export function baselineReport() {
  const pledgeAnalysis = combinations(promiseOptions.map(({ id }) => id)).map(analyzePledges);
  return {
    campaign: enumerateCampaigns(),
    strategies: [0, 1, 2].map(runStrategy),
    pledges: {
      total: pledgeAnalysis.length,
      reachable: pledgeAnalysis.filter(({ reachable }) => reachable).length,
      unreachable: pledgeAnalysis.filter(({ reachable }) => !reachable).map(({ pledges }) => pledges),
      analysis: pledgeAnalysis,
    },
  };
}

export function saveFixtures() {
  let state = createGame(candidate, controlPledges);
  for (let i = 0; i < 3; i += 1) state = choose(state, 0).state;
  const campaign = state;
  while (state.phase === 'campaign') state = choose(state, 0).state;
  const election = state;
  state = beginTerm(state);
  for (let i = 0; i < 12; i += 1) state = choose(state, 0).state;
  const presidency = state;
  while (state.phase === 'presidency') state = choose(state, 0).state;
  return { campaign, election, presidency, finished: state };
}
