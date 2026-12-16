import { campaignScenarios, presidencyScenarios } from '../data/scenarios';
import { promiseOptions } from '../data/promises';
import type { Candidate, Choice, GameState, GameStateV2, GroupId, Phase, PledgeId, StatId } from './types';
import { electionScore, electionWon } from './election';
import { nextRandom } from './random';
export { electionScore, electionThreshold, electionWon } from './election';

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

export function createGameV2(candidate: Candidate, pledgeIds: readonly PledgeId[], seed: number): GameStateV2 {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new InvalidGameActionError('Seed должен быть целым 32-битным числом без знака.');
  }
  const random = nextRandom(seed);
  return { ...createGame(candidate, pledgeIds), version: 2, rulesVersion: 1, contentVersion: 1,
    seed, rngState: random.state, answerOffset: Math.floor(random.value * 3), revision: 0, causes: [] };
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
  if (!electionWon(state, state.electionScore)) {
    throw new InvalidGameActionError('Кандидат не получил достаточной поддержки для вступления в должность.');
  }
  return {
    ...state,
    ...(state.version === 2 ? { revision: state.revision + 1 } : {}),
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
      ? clamp(promise.progress + (choice.promiseProgress ?? 1), 0, state.version === 1 ? 4 : 3)
      : promise.progress,
  }));
  const entry = {
    date: state.phase === 'campaign' ? `Кампания · месяц ${state.month + 1} из 6`
      : `Срок · год ${Math.floor(state.month / 12) + 1}, месяц ${(state.month % 12) + 1}`,
    title: scenario.title,
    detail: choice.detail,
  };
  const history = [...state.history, entry];
  const actualDelta: Partial<Record<StatId | GroupId, number>> = {};
  for (const key of Object.keys(choice.changes) as StatId[]) {
    if (stats[key] !== state.stats[key]) actualDelta[key] = stats[key] - state.stats[key];
  }
  for (const key of Object.keys(choice.groupChanges ?? {}) as GroupId[]) {
    if (groups[key] !== state.groups[key]) actualDelta[key] = groups[key] - state.groups[key];
  }
  const random = state.version === 2 ? nextRandom(state.rngState) : null;
  const v2 = state.version === 2 && random ? {
    revision: state.revision + 1,
    rngState: random.state,
    answerOffset: Math.floor(random.value * 3),
    causes: [...state.causes, {
      ...entry, id: `choice-${state.revision + 1}`, turn: state.phase === 'campaign' ? state.month + 1 : state.month + 7,
      kind: 'choice' as const, cardId: `${state.phase}-${state.month + 1}`, answerId: choice.id, actualDelta,
    }],
  } : {};

  if (state.phase === 'campaign') {
    const nextMonth = state.month + 1;
    if (nextMonth < campaignScenarios.length) {
      return { ...state, ...v2, month: nextMonth, stats, groups, promises, history };
    }

    const score = electionScore(stats, groups);
    const won = electionWon(state, score);
    return {
      ...state,
      ...v2,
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
  if (nextMonth < 48) return { ...state, ...v2, month: nextMonth, stats, groups, promises, history };

  const phase: Phase = 'finished';
  const fulfilled = promises.filter(({ progress }) => progress >= 3).length;
  const closingDetail = fulfilled === 0
    ? 'Срок завершён. Ни одно обещание не было выполнено полностью; хроника показывает решения и компромиссы, которые к этому привели.'
    : `Срок завершён. Полностью выполнено обещаний: ${fulfilled} из ${promises.length}. Итоги различаются для разных групп и регионов.`;
  return {
    ...state,
    ...v2,
    phase,
    month: 48,
    stats,
    groups,
    promises,
    history: [...history, { date: 'Конец срока', title: 'Президентский срок завершён', detail: closingDetail }],
  };
}

export function applyChoiceCommand(state: GameStateV2, expectedRevision: number, choiceId: string): GameStateV2 {
  if (state.revision !== expectedRevision || !choiceById(state, choiceId)) return state;
  return applyChoice(state, choiceId) as GameStateV2;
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
