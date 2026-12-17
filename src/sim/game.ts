import { applyEffect } from './effects';
import { cards } from '../data/events/catalog';
import { sourceFor, openCard, rememberDecision, deckScenario } from './calendar';
import { decideAgenda, enterMonth, termCard } from './government';
import { valleyCard, afterValleyTurn } from './valley';
import { campaignScenarios } from '../data/scenarios';
import { promiseOptions } from '../data/promises';
import { countries, type CountryId } from '../data/countries';
import type {
  Candidate,
  Choice,
  GameState,
  GameStateV2,
  GroupId,
  JournalEntry,
  Phase,
  PledgeId,
  StatId,
} from './types';
import { electionScore, electionWon } from './election';
import { nextRandom } from './random';
import { turnNumber } from './agenda';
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
  if (!name || name.length > 40)
    throw new InvalidGameActionError('Имя кандидата должно содержать от 1 до 40 символов.');
  const background = candidate.background.trim();
  if (!background || background.length > 80)
    throw new InvalidGameActionError('Укажите допустимую биографию кандидата.');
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
    history: [
      {
        date: 'Старт кампании',
        title: 'Кандидат выдвинут',
        detail: `${name} выходит на выборы с тремя главными обещаниями.`,
      },
    ],
    electionScore: null,
  };
}

export function createGameV2(
  candidate: Candidate,
  pledgeIds: readonly PledgeId[],
  seed: number,
  countryId: CountryId = 'control'
): GameStateV2 {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new InvalidGameActionError('Seed должен быть целым 32-битным числом без знака.');
  }
  const random = nextRandom(seed);
  const base = createGame(candidate, pledgeIds);
  if (!(countryId in countries)) throw new InvalidGameActionError('Неизвестный профиль страны.');
  const offset = Math.floor(random.value * 3);
  const choices = campaignScenarios[0]!.choices;
  return {
    ...base,
    version: 2,
    rulesVersion: 1,
    contentVersion: 1,
    seed,
    rngState: random.state,
    answerOffset: offset,
    revision: 0,
    causes: [],
    step: 'choice',
    countryId,
    backgroundId: candidate.background.trim(),
    flagshipId: pledgeIds[0]!,
    flags: {},
    people: {},
    bills: [],
    crises: [],
    usedIds: [],
    activeCardId: 'campaign-1',
    answerOrder: [...choices.slice(offset), ...choices.slice(0, offset)].map((c) => c.id),
    pending: [],
    obligations: [],
    inauguration: null,
    stats: { ...base.stats, budget: base.stats.budget + (countries[countryId].delta.budget ?? 0) },
    groups: { ...base.groups, rural: base.groups.rural + (countries[countryId].delta.rural ?? 0) },
    history: [
      {
        ...base.history[0]!,
        id: 'start',
        turn: 1,
        kind: 'start',
        actualDelta: countries[countryId].delta,
        text: base.history[0]!.detail,
      },
    ],
  };
}

export function createValleyCampaign(candidate: Candidate, pledges: readonly PledgeId[], seed: number) {
  const base = createGameV2(candidate, pledges, seed, 'valley');
  const choices = valleyCard(0).choices;
  return {
    ...base,
    flags: { valleyStory: true },
    answerOrder: [...choices.slice(base.answerOffset), ...choices.slice(0, base.answerOffset)].map((c) => c.id),
  };
}

export function createGovernmentCampaign(
  candidate: Candidate,
  pledges: readonly PledgeId[],
  seed: number
): GameStateV2 {
  const base = createValleyCampaign(candidate, pledges, seed);
  return { ...base, flags: { ...base.flags, government: true } };
}

export function createStory(
  candidate: Candidate,
  pledges: readonly PledgeId[],
  seed: number,
  countryId: Exclude<CountryId, 'control'> = 'valley'
): GameStateV2 {
  const s = createGovernmentCampaign(candidate, pledges, seed);
  const delta = countries[countryId].delta;
  const base = createGame(candidate, pledges);
  const start = applyEffect({ ...s, countryId, stats: base.stats, groups: base.groups }, { delta }).state;
  return {
    ...start,
    flags: { ...s.flags, deck: true, doctor: candidate.background === 'Врач' },
    history: [{ ...s.history[0]!, actualDelta: delta }],
  };
}

export function currentScenario(state: GameState) {
  if (state.version === 2 && state.flags.deck && state.phase === 'presidency') {
    if (state.step === 'agenda') return { title: 'Повестка', description: '', choices: [] };
    return deckScenario(state);
  }
  if (state.version === 2 && state.flags.valleyStory && state.phase === 'campaign') {
    const card = valleyCard(state.month, state.causes[0]?.answerId, state.causes[2]?.answerId);
    if (state.month === 0 && (state.countryId === 'port' || state.countryId === 'capital')) {
      const transport = state.countryId === 'port' ? 'паром' : 'поезд';
      return {
        ...card,
        title: 'Последний ' + transport,
        description: card.description.replace('автобус', transport),
      };
    }
    return card;
  }
  if (state.phase === 'campaign') return campaignScenarios[state.month];
  if (state.phase === 'presidency') return termCard(state.month, state.version === 2 && !!state.flags.government);
  return undefined;
}

function beginTermInternal(state: GameState): GameState {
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
    history: [
      ...state.history,
      {
        date: 'Начало срока',
        title: 'Президент вступил в должность',
        detail: 'Начинается срок из 48 месячных ходов. Законы требуют поддержки парламента.',
      },
    ],
  } as GameState;
}

function applyChoiceInternal(state: GameState, choiceId: string): GameState {
  if (state.phase !== 'campaign' && state.phase !== 'presidency') {
    throw new InvalidGameActionError('Сейчас нельзя принимать решение для игрового хода.');
  }
  const scenario = currentScenario(state);
  const choice = scenario?.choices.find(({ id }) => id === choiceId);
  if (!scenario || !choice) throw new InvalidGameActionError('Выбранного решения нет в текущем событии.');

  if (
    state.version === 2 &&
    state.flags.government &&
    (state.step !== 'choice' || state.stats.budget + (choice.changes.budget ?? 0) < 0)
  ) {
    throw new InvalidGameActionError('Сначала решите повестку и проверьте бюджет.');
  }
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
    progress:
      state.phase === 'presidency' &&
      (state.version === 1 || !state.flags.government) &&
      promise.id === choice.promise
        ? clamp(promise.progress + (choice.promiseProgress ?? 1), 0, state.version === 1 ? 4 : 3)
        : promise.progress,
  }));
  const entry = {
    date:
      state.phase === 'campaign'
        ? `Кампания · месяц ${state.month + 1} из 6`
        : `Срок · год ${Math.floor(state.month / 12) + 1}, месяц ${(state.month % 12) + 1}`,
    title: scenario.title,
    detail:
      state.version === 2 && state.flags.deck && state.phase === 'presidency'
        ? cards.get(state.activeCardId!)!.answers.find((a) => a.id === choiceId)!.reaction
        : choice.detail,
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
  const v2 =
    state.version === 2 && random
      ? {
          revision: state.revision + 1,
          rngState: random.state,
          answerOffset: Math.floor(random.value * 3),
          causes: [
            ...state.causes,
            {
              ...entry,
              id: `choice-${state.causes.length + (state.phase === 'campaign' ? 1 : 2)}`,
              turn: turnNumber(state.phase, state.month),
              kind: 'choice' as const,
              cardId: state.activeCardId!,
              answerId: choice.id,
              actualDelta,
            },
          ],
        }
      : {};

  if (state.phase === 'campaign') {
    const nextMonth = state.month + 1;
    if (nextMonth < campaignScenarios.length) {
      return { ...state, ...v2, month: nextMonth, stats, groups, promises, history } as GameState;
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
      history: [
        ...history,
        {
          date: 'День выборов',
          title: won ? 'Победа на выборах' : 'Кампания завершена',
          detail: won
            ? `${state.version === 1 ? 'Индекс' : 'Число'} поддержки составил${state.version === 1 ? '' : 'о'} ${score}. Избиратели дали мандат на один срок.`
            : `${state.version === 1 ? 'Индекс' : 'Число'} поддержки составил${state.version === 1 ? '' : 'о'} ${score}. Кандидату не хватило ${state.version === 1 ? 'голосов' : 'поддержки'} для победы.`,
        },
      ],
    } as GameState;
  }

  const nextMonth = state.month + 1;
  if (nextMonth < 48) return { ...state, ...v2, month: nextMonth, stats, groups, promises, history } as GameState;

  const phase: Phase = 'finished';
  const fulfilled = promises.filter(({ progress }) => progress >= 3).length;
  const closingDetail =
    fulfilled === 0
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
  } as GameState;
}

function finishV2(previous: GameStateV2, raw: GameState): GameStateV2 {
  const next = raw as GameStateV2;
  const choice = next.causes.length > previous.causes.length ? next.causes.at(-1) : undefined;
  const promiseDelta: Partial<Record<PledgeId, number>> = {};
  for (const promise of next.promises) {
    const before = previous.promises.find((p) => p.id === promise.id)?.progress ?? promise.progress;
    if (promise.progress !== before) promiseDelta[promise.id] = promise.progress - before;
  }
  const causes = choice ? [...next.causes.slice(0, -1), { ...choice, promiseDelta }] : next.causes;
  const extra = next.history.slice(previous.history.length);
  const history: JournalEntry[] = [...previous.history];
  for (const entry of extra) {
    if (choice && entry.title === choice.title && entry.date === choice.date) {
      const source = sourceFor(previous, choice.cardId);
      history.push({ ...choice, promiseDelta, text: choice.detail, ...(source ? { causeId: source.id } : {}) });
    } else {
      const kind =
        next.phase === 'presidency' && previous.phase === 'election'
          ? 'inauguration'
          : next.phase === 'finished'
            ? 'ending'
            : 'election';
      const causeId = kind === 'inauguration' ? 'election' : choice?.id;
      history.push({
        ...entry,
        id: kind,
        turn: kind === 'inauguration' ? 7 : turnNumber(previous.phase, previous.month),
        kind,
        actualDelta: {},
        text: entry.detail,
        ...(causeId ? { causeId } : {}),
      });
    }
  }
  const scenario = next.flags.deck && next.phase === 'presidency' ? { choices: [] } : currentScenario(next);
  const activeCardId = scenario ? `${next.phase}-${next.month + 1}` : null;
  const offset = next.answerOffset % (scenario?.choices.length ?? 1);
  const answerOrder = scenario
    ? [...scenario.choices.slice(offset), ...scenario.choices.slice(0, offset)].map((c) => c.id)
    : [];
  return {
    ...next,
    causes,
    history,
    activeCardId,
    answerOrder,
    step: scenario ? 'choice' : 'report',
    usedIds: choice ? [...previous.usedIds, choice.cardId] : previous.usedIds,
    inauguration:
      previous.phase === 'election' && next.phase === 'presidency'
        ? {
            stats: { ...previous.stats },
            groups: { ...previous.groups },
            promises: previous.promises.map((p) => ({ ...p })),
          }
        : previous.inauguration,
  };
}

export function beginTerm(state: GameState): GameState {
  const next = beginTermInternal(state);
  return state.version === 2
    ? openCard(enterMonth(afterValleyTurn(rememberDecision(state, finishV2(state, next)))))
    : next;
}

export function applyChoice(state: GameState, choiceId: string): GameState {
  const next = applyChoiceInternal(state, choiceId);
  return state.version === 2
    ? openCard(enterMonth(afterValleyTurn(rememberDecision(state, finishV2(state, next)))))
    : next;
}

export type GameCommand =
  | { readonly kind: 'agenda'; readonly expectedRevision: number; readonly id: string }
  | {
      readonly kind: 'choose';
      readonly expectedRevision: number;
      readonly cardId: string;
      readonly answerId: string;
    }
  | { readonly kind: 'beginTerm'; readonly expectedRevision: number };

export function dispatchCommand(state: GameStateV2, command: GameCommand): GameStateV2 {
  if (state.revision !== command.expectedRevision) return state;
  if (command.kind === 'agenda') {
    const changed = decideAgenda(state, command.id);
    return changed === state ? state : openCard(changed);
  }
  if (command.kind === 'beginTerm') {
    if (
      state.phase !== 'election' ||
      state.step !== 'report' ||
      state.electionScore === null ||
      !electionWon(state, state.electionScore)
    )
      return state;
    return beginTerm(state) as GameStateV2;
  }
  if (
    state.step !== 'choice' ||
    (state.phase !== 'campaign' && state.phase !== 'presidency') ||
    state.activeCardId !== command.cardId ||
    !state.answerOrder.includes(command.answerId) ||
    !choiceById(state, command.answerId)
  )
    return state;
  if (
    state.flags.government &&
    state.stats.budget + (choiceById(state, command.answerId)?.changes.budget ?? 0) < 0
  )
    return state;
  return applyChoice(state, command.answerId) as GameStateV2;
}

export function applyChoiceCommand(state: GameStateV2, expectedRevision: number, choiceId: string): GameStateV2 {
  return dispatchCommand(state, {
    kind: 'choose',
    expectedRevision,
    cardId: state.activeCardId ?? '',
    answerId: choiceId,
  });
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
