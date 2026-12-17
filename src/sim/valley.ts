import { campaignScenarios } from '../data/scenarios';
import type { GameStateV2, Scenario, JournalEntry, Delta } from './types';

const opening: Scenario = {
  title: 'Последний автобус',
  description: 'Надежда кладёт на стол расписание. «Последний автобус уходит в 17:10. Моя смена заканчивается в шесть. Вы вернёте рейс?»',
  choices: [
    { id: 'route', title: 'Верну рейс за первые сто дней', detail: 'Надежда записала обещание. В третьем месяце водители попросят гарантии.', changes: { popularity: 4, trust: -1 } },
    { id: 'pilot', title: 'Начнём с пятниц', detail: 'Надежда собирает список пассажиров. В третьем месяце узнаем, сколько людей ездит.', changes: { trust: 2 }, groupChanges: { rural: 2 } },
    { id: 'voucher', title: 'Оплатим дорогу после поздней смены', detail: 'Надежда зовёт коллег. В третьем месяце решим, кому положена помощь.', changes: {}, groupChanges: { workers: 3, business: -2 } },
  ],
};
const returns: Record<string, Scenario> = {
  route: { title: 'Гарантии водителям', description: '«Слово вы дали. А кто оплатит смену?» Надежда принесла график с подписями водителей.', choices: [
    { id: 'sign', title: 'Подписать график', detail: 'График опубликован. Если победим, в первый месяц спишут 3 из резерва.', changes: { trust: 2 } },
    { id: 'defer', title: 'Попросить ещё три месяца', detail: 'Надежда согласилась ждать до конца шестого месяца срока. Цена рейса — 4.', changes: { popularity: -2 } },
  ] },
  pilot: { title: 'Девятнадцать пассажиров', description: 'Надежда показывает билеты. «Пятница работает. Как быть с остальными сменами?»', choices: [
    { id: 'expand', title: 'Расширить эксперимент', detail: 'Расчёт опубликован. Первый региональный проект обойдётся на 2 дешевле.', changes: {}, groupChanges: { rural: 3, business: -2 } },
    { id: 'friday', title: 'Оставить только пятницу', detail: 'Перевозчик согласен. Семьи с другими сменами просят объяснений.', changes: {}, groupChanges: { business: 2, families: -2 } },
  ] },
  voucher: { title: 'Без справки', description: '«Сиделки тоже работают допоздна». Надежда просит включить тех, кто работает без договора.', choices: [
    { id: 'declare', title: 'Принимать заявления', detail: 'Сиделки смогут обратиться за помощью. После победы это стоит 2 в первый месяц.', changes: { institutions: -2 }, groupChanges: { families: 3 } },
    { id: 'proof', title: 'Потребовать справку', detail: 'Отчётность станет точнее. Часть сменщиков останется без помощи.', changes: { institutions: 2 }, groupChanges: { workers: -3 } },
  ] },
};

export function valleyCard(month: number, first?: string, third?: string): Scenario {
  if (month === 0) return opening;
  if (month === 2) return returns[first ?? ''] ?? opening;
  const base = campaignScenarios[month]!;
  const costed = third === 'sign' || third === 'expand';
  return { ...base, description: month === 5
    ? 'Лея спрашивает в прямом эфире, где расчёты по транспорту. ' + (costed ? 'Ваш расчёт уже опубликован.' : 'Без расчёта сравнение программ обойдётся в 2 доверия.')
    : base.description,
    choices: base.choices.map(c => {
      const changes = { ...c.changes };
      delete changes.budget;
      if (c.id === 'contrast' && !costed) changes.trust = (changes.trust ?? 0) - 2;
      const notes: Record<string,string> = {
        'tax-pause': 'После победы −3 бюджета в первый месяц.',
        'regional-fund': 'Скидка 2 на региональный пилот.',
        'transport-first': 'Вечерний рейс дешевле на 1.',
        'local-councils': '+3 голоса на первом законе.',
        'regional-talks': '+3 голоса на первом законе.',
        retraining: 'Скидка 2 на пилот занятости.',
        'move-on': 'В последнем эфире вопрос вернётся. Доверие −3.',
        'publish-context': 'К последнему эфиру доверие +1.',
        'independent-review': 'К последнему эфиру институты +2.',
      };
      return { ...c, changes, detail: [c.detail, notes[c.id]].filter(Boolean).join(' ') };
    }) };
}

function record(s: GameStateV2, id: string, source: number, text: string, actualDelta: Delta, turn: number): GameStateV2 {
  const entry: JournalEntry = { id, kind: 'effect', turn, text, detail: text, actualDelta,
    causeId: s.causes[source]!.id, date: turn <= 6 ? 'Кампания · месяц 6' : 'Срок · месяц ' + (turn - 6),
    title: id === 'press' ? 'Вопрос Леи' : id === 'tax' ? 'Налоговая передышка' : 'Вечерний рейс' };
  return { ...s, history: [...s.history, entry] };
}

export function routePrice(s: GameStateV2) {
  return s.causes[4]?.answerId === 'transport-first' ? 3 : 4;
}

export function routeOpen(s: GameStateV2) {
  return s.flags.valleyStory && s.phase === 'presidency' && s.month >= 1 && s.month <= 5
    && s.causes[2]?.answerId === 'defer' && !s.flags.routePaid;
}

export function fundRoute(s: GameStateV2, revision: number): GameStateV2 {
  const cost = routePrice(s);
  if (s.revision !== revision || !routeOpen(s) || s.stats.budget < cost) return s;
  const gain = Math.min(4, 100 - s.groups.rural);
  return record({ ...s, revision: s.revision + 1, flags: { ...s.flags, routePaid: true },
    stats: { ...s.stats, budget: s.stats.budget - cost }, groups: { ...s.groups, rural: s.groups.rural + gain } },
    'fund-route', 2, 'Надежда прислала билет на вечерний рейс. Обещание выполнено.', { budget: -cost, rural: gain }, s.month + 7);
}

export function afterValleyTurn(s: GameStateV2): GameStateV2 {
  if (!s.flags.valleyStory) return s;
  const [, jobs, reply, media, regions] = s.causes.map(c => c.answerId);
  if (s.flags.government && s.phase === 'campaign') {
    const obligations = [];
    if (jobs === 'tax-pause') obligations.push({ id: 'tax', sourceEntryId: 'choice-2', dueTurn: 7, cost: 3 });
    if (reply === 'sign' || reply === 'declare') obligations.push({
      id: reply, sourceEntryId: 'choice-3', dueTurn: 7, cost: reply === 'sign' ? routePrice(s) - 1 : 2,
    });
    s = { ...s, obligations };
  }
  if (s.phase === 'campaign' && s.month === 5) {
    const trust = media === 'move-on' ? -3 : media === 'publish-context' ? 1 : 0;
    const institutions = media === 'independent-review' ? 2 : 0;
    return record({ ...s, stats: { ...s.stats, trust: s.stats.trust + trust, institutions: s.stats.institutions + institutions } },
      'press', 3, trust < 0 ? 'Лея напомнила об ошибке штаба. Вы оставили вопрос без ответа.' :
        trust ? 'Полная публикация сняла вопросы к штабу.' : 'Независимая проверка завершена.', { trust, institutions }, 6);
  }
  if (s.phase === 'defeated') return record({ ...s, obligations: [] }, 'no-mandate', 2, 'Надежда получила письмо штаба. Мандата нет, расходы не списаны.', {}, 6);
  if (s.phase !== 'presidency') return s;
  if (s.month === 0) {
    const fare = reply === 'sign' ? routePrice(s) - 1 : reply === 'declare' ? 2 : 0;
    const tax = jobs === 'tax-pause' ? 3 : 0;
    const next = { ...s, flags: { ...s.flags, jobsDiscount: jobs === 'retraining', jobsVotes: jobs === 'regional-talks',
      pilotDiscount: reply === 'expand', fundDiscount: regions === 'regional-fund', councilVotes: regions === 'local-councils' } };
    if (s.flags.government) return next;
    const paid = tax ? record({ ...next, stats: { ...next.stats, budget: next.stats.budget - tax } },
      'tax', 1, 'Вступила в силу налоговая передышка.', { budget: -tax }, 7) : next;
    return fare ? record({ ...paid, stats: { ...paid.stats, budget: paid.stats.budget - fare } },
      'fare', 2, reply === 'sign' ? 'Вечерний рейс запущен.' : 'Начались выплаты по заявлениям.', { budget: -fare }, 7) : paid;
  }
  if (s.month === 2) {
    const letters: Record<string,string> = {
      sign: 'Сегодня вернулась с работы на автобусе. Спасибо за график!',
      expand: 'Теперь ездим и по средам. Когда добавят выходные?',
      friday: 'По пятницам успеваю к ужину. А у соседки смена по субботам.',
      declare: 'Сиделке из соседнего дома уже оплатили дорогу.',
      proof: 'У меня справка есть. А соседка всё ещё идёт пешком.',
      defer: s.flags.routePaid ? 'Теперь успеваю к ужину!' : 'Я помню про шестой месяц. Вы тоже?',
    };
    return record(s, 'letter', 2, 'Надежда пишет. «' + letters[reply!] + '»', {}, 9);
  }
  if (s.month === 6 && reply === 'defer' && !s.flags.routePaid) {
    const trust = -Math.min(5, s.stats.trust), rural = -Math.min(6, s.groups.rural);
    return record({ ...s, stats: { ...s.stats, trust: s.stats.trust + trust }, groups: { ...s.groups, rural: s.groups.rural + rural } },
      'overdue', 2, 'Шестой месяц прошёл. Надежда снова идёт домой пешком.', { trust, rural }, 12);
  }
  return s;
}
