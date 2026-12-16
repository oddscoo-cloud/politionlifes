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
  const groupValues = Object.values(groups);
  const average = groupValues.reduce((sum, value) => sum + value, 0) / groupValues.length;
  return Math.round((stats.popularity * 0.4 + stats.trust * 0.2
    + stats.institutions * 0.1 + average * 0.3) * 10) / 10;
}
