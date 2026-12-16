import type { GameState, GroupId, StatId } from './types';

export function electionThreshold(state: Pick<GameState, 'version'>): number {
  return state.version === 1 ? 50 : 54.2;
}

export function electionWon(state: Pick<GameState, 'version'>, score: number): boolean {
  return score >= electionThreshold(state);
}

export function electionScore(
  stats: Readonly<Record<StatId, number>>,
  groups: Readonly<Record<GroupId, number>>,
): number {
  const parts = electionComponents(stats, groups);
  return Math.round((parts.popularity + parts.trust + parts.institutions + parts.groups) * 10) / 10;
}

export function electionComponents(
  stats: Readonly<Record<StatId, number>>,
  groups: Readonly<Record<GroupId, number>>,
) {
  const groupValues = Object.values(groups);
  const average = groupValues.reduce((sum, value) => sum + value, 0) / groupValues.length;
  return { popularity: stats.popularity * 0.4, trust: stats.trust * 0.2,
    institutions: stats.institutions * 0.1, groups: average * 0.3 };
}

export function electionTrace(state: GameState) {
  if (state.version !== 2) return [];
  const stats = { ...state.stats };
  const groups = { ...state.groups };
  for (const cause of state.causes) {
    for (const [id, delta] of Object.entries(cause.actualDelta)) {
      if (id in stats) stats[id as StatId] -= delta!;
      else groups[id as GroupId] -= delta!;
    }
  }
  return state.causes.map((cause) => {
    const before = electionScore(stats, groups);
    for (const [id, delta] of Object.entries(cause.actualDelta)) {
      if (id in stats) stats[id as StatId] += delta!;
      else groups[id as GroupId] += delta!;
    }
    return { cause, before, after: electionScore(stats, groups) };
  });
}
