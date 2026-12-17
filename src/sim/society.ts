import type { GameStateV2, GroupId, StatId } from './types';
import { groupIds } from './effects';

export const witnesses: Record<GroupId, string> = {
  workers: 'Илья',
  families: 'Мира',
  students: 'Лев',
  retirees: 'Нина',
  business: 'Ян',
  rural: 'Надежда',
};
export const careers: Record<string, string> = {
  'Мэр города': 'Скидка 3 на пилот',
  Врач: 'Защитить услуги при кассовом разрыве',
  Юрист: 'Получить 6 голосов без уступки',
  Предприниматель: 'Привлечь 4 бюджета за 2 доверия',
  'Общественный деятель': 'Вернуть 6 поддержки группе ниже 45',
};
export const thresholds: readonly [StatId, string, number, number, number][] = [
  ['budget', 'Кассовый разрыв', 12, 5, 15],
  ['services', 'Срыв услуг', 44, 34, 45],
  ['institutions', 'Недоверие к процедурам', 44, 34, 45],
  ['parliament', 'Распад коалиции', 39, 31, 45],
];

export function watch(s: GameStateV2): GameStateV2 {
  const last = s.causes.at(-1)!;
  const flags = { ...s.flags },
    people = { ...s.people };
  for (const g of groupIds) {
    const low = s.groups[g] < 40;
    if (low && flags['low-' + g]) flags['request-' + g] = true;
    if (s.groups[g] >= 45 || last.cardId.startsWith('demand-' + g + '-')) flags['request-' + g] = false;
    flags['low-' + g] = low;
    const move = Math.sign(last.actualDelta[g] ?? 0);
    if (move) people[g] = Math.max(-2, Math.min(2, (people[g] ?? 0) + move));
  }
  const crises = [...s.crises];
  for (const [key, , , critical, exit] of thresholds) {
    const index = crises.findIndex((c) => c.id === key);
    if (s.stats[key] >= exit && index >= 0) crises.splice(index, 1);
    else if (last.cardId.startsWith('crisis-' + key + '-')) {
      if (index >= 0) crises.splice(index, 1);
      if (s.stats[key] < exit) crises.push({ id: key, stage: 2, sourceEntryId: last.id });
    } else if (s.stats[key] <= critical && index < 0) crises.push({ id: key, stage: 1, sourceEntryId: last.id });
  }
  if (last.answerId === 'medic') flags.skillUsed = true;
  return { ...s, flags, people, crises };
}

export function urgent(s: GameStateV2) {
  const streak = s.usedIds.slice(-2).every((id) => id.startsWith('crisis-'));
  if (!streak)
    for (const [key, , , critical] of thresholds) {
      if (s.stats[key] > critical) continue;
      const first = 'crisis-' + key + '-1';
      const seen = s.causes.find((c) => c.cardId === first);
      if (!seen) return first;
      if (s.month + 7 - seen.turn >= 3 && !s.usedIds.includes('crisis-' + key + '-2'))
        return 'crisis-' + key + '-2';
    }
  for (const g of groupIds) {
    if (!s.flags['request-' + g] || s.groups[g] >= 45) continue;
    const prior = s.causes.filter((c) => c.cardId.startsWith('demand-' + g + '-'));
    if (!prior.length || s.month + 7 - prior.at(-1)!.turn >= 6) return 'demand-' + g + '-' + (prior.length + 1);
  }
}

export function warnings(s: GameStateV2) {
  const notes = thresholds
    .filter(
      ([key, , warn, , exit]) =>
        s.stats[key] <= warn || (s.stats[key] < exit && s.crises.some((c) => c.id === key))
    )
    .map(([key, name, , , exit]) => name + ' · ' + s.stats[key] + ' → цель ' + exit);
  for (const g of groupIds)
    if (s.groups[g] < 40 || (s.groups[g] < 45 && s.flags['request-' + g]))
      notes.push(
        witnesses[g] +
          (s.flags['request-' + g]
            ? ' ждёт ответа. Для отмены требования нужна поддержка 45.'
            : ' предупреждает о недовольстве.')
      );
  return notes;
}
