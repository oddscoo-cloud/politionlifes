import { campaignScenarios, presidencyScenarios } from '../data/scenarios';
import { promiseOptions } from '../data/promises';
import type { Candidate, Choice, GameState, GroupId, Phase, PledgeId, StatId } from './types';

const initialStats: Readonly<Record<StatId, number>> = {
  popularity: 48,
  trust: 51,
  institutions: 54,
  budget: 54,
  employment: 50,
  services: 50,
  parliament: 47,
};

const initialGroups: Readonly<Record<GroupId, number>> = {
  workers: 49,
  families: 52,
  business: 46,
  rural: 45,
  students: 50,
  retirees: 55,
};

const promiseTitle = new Map(promiseOptions.map(({ id, title }) => [id, title]));

export class InvalidGameActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGameActionError';
  }
}

export function createGame(candidate: Candidate, pledgeIds: readonly PledgeId[]): GameState {
  const name = candidate.name.trim();
  if (!name || name.length > 40) throw new InvalidGameActionError('Имя кандидата должно содержать от 1 до 40 символов.');
  const background = candidate.background.trim();
  if (!background || background.length > 80) throw new InvalidGameActionError('Укажите допустимую биографию кандидата.');
  if (pledgeIds.length !== 3 || new Set(pledgeIds).size !== 3) {
    throw new InvalidGameActionError('Выберите ровно три предвыборных обещания.');
  }
  const promises = pledgeIds.map((id) => {
    const title = promiseTitle.get(id);
    if (!title) throw new InvalidGameActionError('Неизвестное предвыборное обещание.');
    return { id, title, progress: 0 };
  });

  return {
    version: 1,
    phase: 'campaign',
    candidate: { name, background },
    month: 0,
    stats: { ...initialStats },
    groups: { ...initialGroups },
    promises,
    history: [{
      date: 'Старт кампании',
      title: 'Кандидат выдвинут',
      detail: `${name} выходит на выборы с тремя главными обещаниями.`,
    }],
    electionScore: null,
  };
}

export function currentScenario(state: GameState) {
  if (state.phase === 'campaign') return campaignScenarios[state.month];
  if (state.phase === 'presidency') return presidencyScenarios[state.month % presidencyScenarios.length];
  return undefined;
}

export function beginTerm(state: GameState): GameState {
  if (state.phase !== 'election' || state.electionScore === null) {
    throw new InvalidGameActionError('Президентский срок начинается только после объявления результатов выборов.');
  }
  if (state.electionScore < 50) {
    throw new InvalidGameActionError('Кандидат не получил достаточной поддержки для вступления в должность.');
  }
  return {
    ...state,
    phase: 'presidency',
    month: 0,
    history: [...state.history, {
      date: 'Начало срока',
      title: 'Президент вступил в должность',
      detail: 'Начинается срок из 48 месячных ходов. Законы требуют поддержки парламента.',
    }],
  };
}

export function applyChoice(state: GameState, choiceId: string): GameState {
  if (state.phase !== 'campaign' && state.phase !== 'presidency') {
    throw new InvalidGameActionError('Сейчас нельзя принимать решение для игрового хода.');
  }
  const scenario = currentScenario(state);
  const choice = scenario?.choices.find(({ id }) => id === choiceId);
  if (!scenario || !choice) throw new InvalidGameActionError('Выбранного решения нет в текущем событии.');

  const stats = { ...state.stats };
  for (const [key, delta] of Object.entries(choice.changes) as [StatId, number][]) {
    stats[key] = clamp(stats[key] + delta);
  }
  const groups = { ...state.groups };
  for (const [key, delta] of Object.entries(choice.groupChanges ?? {}) as [GroupId, number][]) {
    groups[key] = clamp(groups[key] + delta);
  }
  const promises = state.promises.map((promise) => ({
    ...promise,
    progress: state.phase === 'presidency' && promise.id === choice.promise
      ? clamp(promise.progress + (choice.promiseProgress ?? 1), 0, 4)
      : promise.progress,
  }));
  const entry = {
    date: state.phase === 'campaign' ? `Кампания · месяц ${state.month + 1} из 6`
      : `Срок · год ${Math.floor(state.month / 12) + 1}, месяц ${(state.month % 12) + 1}`,
    title: scenario.title,
    detail: choice.detail,
  };
  const history = [...state.history, entry];

  if (state.phase === 'campaign') {
    const nextMonth = state.month + 1;
    if (nextMonth < campaignScenarios.length) {
      return { ...state, month: nextMonth, stats, groups, promises, history };
    }

    const score = electionScore(stats, groups);
    const won = score >= 50;
    return {
      ...state,
      phase: won ? 'election' : 'defeated',
      month: campaignScenarios.length,
      stats,
      groups,
      promises,
      electionScore: score,
      history: [...history, {
        date: 'День выборов',
        title: won ? 'Победа на выборах' : 'Кампания завершена',
        detail: won
          ? `Индекс поддержки составил ${score}. Избиратели дали мандат на один срок.`
          : `Индекс поддержки составил ${score}. Кандидату не хватило голосов для победы.`,
      }],
    };
  }

  const nextMonth = state.month + 1;
  if (nextMonth < 48) return { ...state, month: nextMonth, stats, groups, promises, history };

  const phase: Phase = 'finished';
  const fulfilled = promises.filter(({ progress }) => progress >= 3).length;
  const closingDetail = fulfilled === 0
    ? 'Срок завершён. Ни одно обещание не было выполнено полностью; хроника показывает решения и компромиссы, которые к этому привели.'
    : `Срок завершён. Полностью выполнено обещаний: ${fulfilled} из ${promises.length}. Итоги различаются для разных групп и регионов.`;
  return {
    ...state,
    phase,
    month: 48,
    stats,
    groups,
    promises,
    history: [...history, { date: 'Конец срока', title: 'Президентский срок завершён', detail: closingDetail }],
  };
}

export function electionScore(
  stats: Readonly<Record<StatId, number>>,
  groups: Readonly<Record<GroupId, number>>,
): number {
  const groupValues = Object.values(groups);
  const groupAverage = groupValues.reduce((sum, value) => sum + value, 0) / groupValues.length;
  return Math.round((stats.popularity * 0.4 + stats.trust * 0.2
    + stats.institutions * 0.1 + groupAverage * 0.3) * 10) / 10;
}

export function phaseLabel(phase: Phase): string {
  if (phase === 'campaign') return 'Избирательная кампания';
  if (phase === 'election') return 'Результаты выборов';
  if (phase === 'presidency') return 'Президентский срок';
  if (phase === 'defeated') return 'Кампания завершена';
  return 'Итоги срока';
}

export function choiceById(state: GameState, choiceId: string): Choice | undefined {
  return currentScenario(state)?.choices.find(({ id }) => id === choiceId);
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}
