import type { GameStateV2 } from './types';
import { groupIds } from './effects';
import { witnesses } from './society';

export function legacy(s: GameStateV2) {
  const levels = Object.values(s.groups);
  const gap = Math.max(...levels) - Math.min(...levels);
  const done = s.promises.filter((p) => p.progress === 3).length;
  const { budget, services, trust, institutions, parliament } = s.stats;
  const signs: string[] = [];
  if (budget <= 5 || services < 35) signs.push('Счёт отложен');
  if (done === 3 && trust >= 55) signs.push('Обещанное сделано');
  if (gap >= 30) signs.push('Две страны');
  if (institutions >= 70 && parliament >= 50) signs.push('Правила переживут кабинет');
  if (!done) signs.push('Забытый мандат');
  if (!signs.length) signs.push('Цена компромисса');
  const badges: string[] = [];
  if (s.flags.routePaid || s.causes[2]?.answerId === 'sign') badges.push('Успеть к смене');
  if (done === 3) badges.push('Три из трёх');
  if (
    s.bills.some(
      (b, i) =>
        b.status === 'rejected' &&
        s.bills.slice(i + 1).some((other) => other.pledge === b.pledge && other.status === 'passed')
    )
  )
    badges.push('После отказа');
  if (Math.min(...levels) >= 50) badges.push('Никто не забыт');
  const before = s.inauguration?.groups ?? s.groups;
  const weakest = [...groupIds].sort().sort((a, b) => s.groups[a] - before[a] - (s.groups[b] - before[b]))[0]!;
  return {
    headline: signs[0]!,
    signs,
    badges,
    done,
    gap,
    weakest,
    before: before[weakest],
    after: s.groups[weakest],
  };
}

export function yearly(s: GameStateV2) {
  const year = s.month / 12;
  const achievement = s.history
    .filter(
      (e) => e.turn >= s.month - 5 && e.turn <= s.month + 6 && e.promiseDelta && Object.keys(e.promiseDelta).length
    )
    .at(-1);
  const voices = groupIds
    .filter((g) => s.people[g] === -2)
    .map((g) => {
      const last = s.causes.filter((c) => (c.actualDelta[g] ?? 0) < 0).at(-1);
      return witnesses[g] + ' спрашивает о решении «' + last?.title + '».';
    });
  return (
    'Год ' +
    year +
    ' · ' +
    (achievement?.detail ?? 'Ни одна реформа не продвинулась за год.') +
    ' Выполнено ' +
    legacy(s).done +
    ' из 3. ' +
    voices.join(' ')
  );
}
