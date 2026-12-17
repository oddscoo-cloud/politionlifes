import type { Delta, Effect, GameStateV2, GroupId, StatId, When } from './types';

export const statIds: readonly StatId[] = ['popularity', 'trust', 'institutions', 'budget', 'employment', 'services', 'parliament'];
export const groupIds: readonly GroupId[] = ['workers', 'families', 'business', 'rural', 'students', 'retirees'];

export function meetsRequirements(state: GameStateV2, conditions: readonly When[]): boolean {
  return conditions.every((condition) => {
    if (condition.kind === 'flag') return (state.flags[condition.id] ?? false) === condition.value;
    if (condition.kind === 'stage') {
      const promise = state.promises.find((p) => p.id === condition.pledge);
      return promise !== undefined && promise.progress >= condition.min;
    }
    const value = condition.id in state.stats
      ? state.stats[condition.id as StatId] : state.groups[condition.id as GroupId];
    return value !== undefined && (condition.min === undefined || value >= condition.min)
      && (condition.max === undefined || value <= condition.max);
  });
}

export function applyEffect(state: GameStateV2, effect: Effect, cost = 0): { state: GameStateV2; actualDelta: Delta } {
  if (!Number.isSafeInteger(cost) || cost < 0 || state.stats.budget < cost) throw new Error('Недопустимая цена или недостаточно бюджета.');
  if ((effect.delta.budget ?? 0) < 0 || (effect.delta.budget !== undefined && cost !== 0)) throw new Error('Расход бюджета проводится только через cost.');
  const stats = { ...state.stats, budget: state.stats.budget - cost };
  const groups = { ...state.groups };
  const actualDelta: Partial<Record<StatId | GroupId, number>> = {};
  if (cost) actualDelta.budget = -cost;
  for (const [key, delta] of Object.entries(effect.delta)) {
    if (typeof delta !== 'number' || !Number.isFinite(delta)) throw new Error('Недопустимое изменение показателя.');
    if ((statIds as readonly string[]).includes(key)) {
      const id = key as StatId;
      stats[id] = Math.max(0, Math.min(100, stats[id] + delta));
      if (stats[id] !== state.stats[id]) actualDelta[id] = stats[id] - state.stats[id];
    } else if ((groupIds as readonly string[]).includes(key)) {
      const id = key as GroupId;
      groups[id] = Math.max(0, Math.min(100, groups[id] + delta));
      if (groups[id] !== state.groups[id]) actualDelta[id] = groups[id] - state.groups[id];
    } else throw new Error(`Неизвестный показатель: ${key}`);
  }
  const flags = { ...state.flags };
  for (const id of effect.set ?? []) flags[id] = true;
  for (const id of effect.clear ?? []) flags[id] = false;
  const people = { ...state.people };
  if (effect.memory) {
    if (!Number.isFinite(effect.memory.shift)) throw new Error('Недопустимое изменение отношения.');
    people[effect.memory.person] = Math.max(-100, Math.min(100, (people[effect.memory.person] ?? 0) + effect.memory.shift));
  }
  return { state: { ...state, stats, groups, flags, people }, actualDelta };
}
