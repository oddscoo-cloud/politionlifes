import { presidencyScenarios } from '../data/scenarios';
import { reforms } from '../data/reforms';
import { applyEffect, groupIds } from './effects';
import type { Delta, GameStateV2, GroupId, Scenario, JournalEntry, PledgeId } from './types';

interface Option {
  id: string;
  title: string;
  cost: number;
  delta: Delta;
  pledge?: PledgeId;
  vote?: { votes: number; passed: boolean; amended: boolean };
}

const groups: Record<GroupId, string> = {
  families: 'Семьи',
  retirees: 'Пенсионеры',
  rural: 'Село',
  business: 'Бизнес',
  students: 'Студенты',
  workers: 'Работники',
};

export function availableVotes(s: GameStateV2) {
  return Math.min(100, s.stats.parliament + (s.flags.jobsVotes ? 3 : 0) + (s.flags.councilVotes ? 3 : 0));
}

export function agendaOptions(s: GameStateV2): Option[] {
  if (!s.flags.government || s.phase !== 'presidency' || s.step !== 'agenda') return [];
  const options: Option[] = [];
  const skill = s.flags.deck && !s.flags.skillUsed ? s.backgroundId : '';
  for (const { id, title, progress } of s.promises) {
    const r = reforms[id];
    if (progress === 0) {
      const discount =
        id === 'jobs' && s.flags.jobsDiscount
          ? 2
          : id === 'regions'
            ? (s.flags.pilotDiscount ? 2 : 0) + (s.flags.fundDiscount ? 2 : 0)
            : 0;
      options.push({
        id,
        pledge: id,
        title: title + ' · пилот «' + r.pilot + '»',
        cost: Math.max(0, r.price - discount),
        delta: { [r.group]: 2 },
      });
      if (skill === 'Мэр города' && r.price > discount)
        options.push({
          ...options.at(-1)!,
          id: 'skill-' + id,
          title: 'Мэр · ' + r.pilot + ' со скидкой',
          cost: Math.max(0, r.price - discount - 3),
        });
    } else if (progress === 1) {
      const ally = s.people[r.group] === 2 && !s.flags['backed-' + id];
      const votes = Math.min(100, availableVotes(s) + (ally ? 3 : 0));
      const passed = votes >= 52;
      options.push({
        id,
        pledge: id,
        title:
          r.law +
          (ally ? ' · поддержка свидетеля +3' : '') +
          ' · ' +
          votes +
          '/52 · ' +
          (passed ? 'принять' : 'вынести и получить отказ'),
        cost: 0,
        vote: { votes, passed, amended: false },
        delta: passed ? { parliament: -3 } : { parliament: 3, trust: -1 },
      });
      if (!passed && votes + 6 >= 52) {
        if (skill === 'Юрист')
          options.push({
            id: 'skill-' + id,
            pledge: id,
            cost: 0,
            title: 'Юрист · ' + r.law + ' · ' + (votes + 6) + '/52 без поправок',
            vote: { votes: votes + 6, passed: true, amended: false },
            delta: { parliament: -3 },
          });
        options.push({
          id: 'amend-' + id,
          pledge: id,
          cost: 0,
          delta: { parliament: -3 },
          title:
            r.law +
            ' · ' +
            (votes + 6) +
            '/52 · поправка коалиции исключает ' +
            r.exception +
            ' (при внедрении +3 вместо +6)',
          vote: { votes: votes + 6, passed: true, amended: true },
        });
      }
    } else if (progress === 2) {
      options.push({
        id,
        pledge: id,
        title: title + ' · внедрить «' + r.rollout + '»',
        cost: r.cost,
        delta: { ...r.benefit, [r.group]: s.flags['amended-' + id] ? 3 : 6 },
      });
    }
  }
  if (skill === 'Предприниматель')
    options.push({
      id: 'skill-finance',
      title: 'Софинансирование бизнеса',
      cost: 0,
      delta: { budget: 4, trust: -2 },
    });
  if (skill === 'Общественный деятель')
    for (const group of groupIds) {
      if (s.groups[group] < 45)
        options.push({
          id: 'skill-' + group,
          title: 'Гражданская встреча · ' + groups[group],
          cost: 0,
          delta: { [group]: 6 },
        });
    }
  if (s.invitation && s.invitation.turn <= s.month + 7) {
    options.push({
      id: 'repair',
      title: 'Компенсация после решения «' + s.invitation.title + '»',
      cost: 2,
      delta: { [s.invitation.side]: 4 },
    });
  }
  options.push(
    { id: 'coalition', title: 'Собрать коалицию', cost: 0, delta: { popularity: -2, parliament: 7 } },
    { id: 'tax', title: 'Пересмотреть льготы', cost: 0, delta: { business: -4, popularity: -2, budget: 8 } }
  );
  for (const group of groupIds) {
    if (!s.flags['visit-' + group])
      options.push({
        id: 'visit-' + group,
        title: 'Выездная приёмная · ' + groups[group],
        cost: 2,
        delta: { [group]: 6 },
      });
  }
  options.push({ id: 'skip', title: 'Пропустить этот квартал', cost: 0, delta: {} });
  // Rotate the order in which the cabinet presents proposals. Keep visits and skip at the end.
  if (s.flags.deck) {
    const proposals = options.filter((o) => !o.id.startsWith('visit-') && o.id !== 'skip');
    const offset = (s.rngState >>> 8) % proposals.length;
    return [...proposals.slice(offset), ...proposals.slice(0, offset), ...options.slice(proposals.length)];
  }
  return options;
}

export function decideAgenda(s: GameStateV2, id: string): GameStateV2 {
  const option = agendaOptions(s).find((o) => o.id === id);
  if (!option || s.stats.budget < option.cost) return s;
  const { pledge, vote, title } = option;
  const { state, actualDelta } = applyEffect(s, { delta: option.delta }, option.cost);
  const flags = { ...state.flags };
  if (id.startsWith('skill-')) flags.skillUsed = true;
  if (id.startsWith('visit-')) for (const g of groupIds) flags['visit-' + g] = id === 'visit-' + g;
  const bills = [...state.bills];
  const sourceEntryId = 'agenda-' + s.month;
  if (vote && pledge) {
    if (s.people[reforms[pledge].group] === 2) flags['backed-' + pledge] = true;
    flags.jobsVotes = flags.councilVotes = false;
    flags['amended-' + pledge] = vote.amended;
    bills.push({
      id: 'bill-' + s.month,
      sourceEntryId,
      pledge,
      votes: vote.votes,
      status: vote.passed ? 'passed' : 'rejected',
    });
  }
  const advance = pledge && (!vote || vote.passed);
  if (pledge === 'jobs') flags.jobsDiscount = false;
  if (pledge === 'regions') flags.pilotDiscount = flags.fundDiscount = false;
  const promises = s.promises.map((p) => (advance && p.id === pledge ? { ...p, progress: p.progress + 1 } : p));
  const entry: JournalEntry = {
    kind: 'effect',
    id: sourceEntryId,
    answerId: id,
    turn: s.month + 7,
    date: 'Квартал ' + (1 + s.month / 3),
    title: 'Решение квартала',
    detail: title,
    text: title,
    actualDelta,
    ...(pledge && advance ? { promiseDelta: { [pledge]: 1 } } : {}),
  };
  return {
    ...state,
    ...(s.invitation && s.invitation.turn <= s.month + 7 ? { invitation: null } : {}),
    flags,
    bills,
    promises,
    step: 'choice',
    revision: s.revision + 1,
    history: [...s.history, entry],
  };
}

function note(s: GameStateV2, id: string, text: string, delta: Delta, source?: string, cost = 0): GameStateV2 {
  const { state, actualDelta } = applyEffect(s, { delta }, cost);
  const entry: JournalEntry = {
    id,
    kind: 'effect',
    turn: s.month + 7,
    date: 'Срок · месяц ' + (s.month + 1),
    title: 'Итоги месяца',
    detail: text,
    text,
    actualDelta,
    ...(source ? { causeId: source } : {}),
  };
  return { ...state, history: [...s.history, entry] };
}

function settlePayments(s: GameStateV2) {
  const due = s.obligations.filter((o) => o.dueTurn === s.month + 7).sort((a, b) => a.id.localeCompare(b.id));
  if (!due.length) return s;
  const receipts: Record<string, string> = {
    programmes: 'Обслуживание действующих программ.',
    tax: 'Вступила в силу налоговая передышка.',
    sign: 'Вечерний рейс запущен.',
    declare: 'Начались выплаты по заявлениям.',
  };
  for (const payment of due) {
    const paid = Math.min(s.stats.budget, payment.cost);
    const deficit = payment.cost - paid;
    s = note(
      s,
      'payment-' + payment.id,
      deficit
        ? 'Нехватка средств по обязательству · ' + deficit
        : (receipts[payment.id.split('-')[0]!] ?? 'Обязательный платёж проведён'),
      deficit ? { trust: -deficit, services: -deficit } : {},
      payment.sourceEntryId,
      paid
    );
  }
  return { ...s, obligations: s.obligations.filter((o) => o.dueTurn !== s.month + 7) };
}

export function enterMonth(s: GameStateV2): GameStateV2 {
  if (!s.flags.government || s.phase !== 'presidency') return s;
  const m = s.month;
  const stage = s.promises.find((p) => p.id === s.flagshipId)!.progress;
  if (m === 12 && stage < 1) s = note(s, 'year1', 'Пилот главной реформы не запущен.', { trust: -3 });
  if (m === 24 && stage < 2) s = note(s, 'year2', 'Закон о главной реформе не принят.', { popularity: -4 });
  if (m === 36 && stage === 3) s = note(s, 'year3', 'Главная реформа работает.', { trust: 4 });
  if (m % 3 === 0) {
    if (m > 0) {
      const income = s.stats.employment >= 55 ? 3 : s.stats.employment >= 40 ? 2 : 1;
      s = note(s, 'income-' + m, 'Квартальные поступления при занятости ' + s.stats.employment, {
        budget: income,
      });
      if (s.stats.services < 40)
        s = note(s, 'maintenance-' + m, 'Дополнительное обслуживание служб.', {}, undefined, 1);
    }
    if (s.flags.deck && m > 0) {
      const cost = s.promises.filter((p) => p.progress > 0).length;
      if (cost)
        s = {
          ...s,
          obligations: [
            ...s.obligations,
            { id: 'programmes-' + m, sourceEntryId: 'inauguration', dueTurn: m + 7, cost },
          ],
        };
    }
    return { ...settlePayments(s), step: 'agenda' };
  }
  s = settlePayments(s);
  if (m % 3 === 2) {
    const source = s.history.find((e) => e.id === 'agenda-' + (m - 2));
    const p = s.promises.find((p) => p.progress === 3 && source?.promiseDelta?.[p.id]);
    if (source && p) {
      const r = reforms[p.id];
      const exception = s.flags['amended-' + p.id]
        ? ' Поправка оставила за рамками программы ' + r.exception + '.'
        : '';
      return note(s, 'letter-' + p.id, r.letter + exception, {}, source.id);
    }
  }
  return s;
}

// Keep a free way forward even when the old monthly deck offers only paid actions.
export function termCard(month: number, government: boolean): Scenario | undefined {
  const card = presidencyScenarios[month % presidencyScenarios.length];
  if (!government || !card) return card;
  const choices = [...card.choices];
  const free = choices.filter((c) => (c.changes.budget ?? 0) >= 0).length;
  if (free < 2)
    choices.push({
      id: 'delay',
      title: 'Отложить до следующего бюджета',
      detail: 'Сохранить резерв ценой общественного недовольства.',
      changes: { popularity: -2 },
    });
  if (!free)
    choices.push({
      id: 'transfer',
      title: 'Перевести сотрудников из других служб',
      detail: 'Помощь будет оказана за счёт очередей в других учреждениях.',
      changes: { services: -2, trust: 1 },
    });
  return { ...card, choices };
}
