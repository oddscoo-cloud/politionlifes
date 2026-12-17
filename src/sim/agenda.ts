import type { GameStateV2 } from './types';

export function turnNumber(phase: GameStateV2['phase'], month: number): number {
  return phase === 'campaign' ? month + 1
    : phase === 'presidency' ? month + 7
      : phase === 'finished' ? 54 : 6;
}

export function quarterNumber(month: number): number {
  if (!Number.isInteger(month) || month < 0 || month > 47) throw new Error('Недопустимый месяц срока.');
  return Math.floor(month / 3) + 1;
}

export function quarterTransition(completedMonth: number): { completed: number; next: number | null } | null {
  const completed = quarterNumber(completedMonth);
  if ((completedMonth + 1) % 3 !== 0) return null;
  return { completed, next: completed === 16 ? null : completed + 1 };
}

export function canAfford(budget: number, cost: number): boolean {
  return Number.isFinite(budget) && Number.isSafeInteger(cost) && cost >= 0 && budget >= cost;
}
