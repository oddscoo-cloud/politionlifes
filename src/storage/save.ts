import { deckScenario } from '../sim/calendar';
import { cards, dates } from '../data/events/catalog';
import { termCard } from '../sim/government';
import { valleyCard } from '../sim/valley';
import { promiseOptions } from '../data/promises';
import { campaignScenarios, presidencyScenarios } from '../data/scenarios';
import { electionScore, electionWon } from '../sim/election';
import { turnNumber } from '../sim/agenda';
import { validateFollow } from '../sim/events';
import { nextRandom } from '../sim/random';
import { eventCatalog } from '../data/events/catalog';
import type {
  GameState,
  GameStateV2,
  GroupId,
  JournalEntry,
  Phase,
  PromiseRecord,
  PledgeId,
  StatId,
} from '../sim/types';

const saveKey = 'beyond-president-save';
const saveKeyV2 = 'beyond-president-save-v2';
const backupKeyV2 = 'beyond-president-save-v2-backup';
const phases: readonly Phase[] = ['campaign', 'election', 'presidency', 'defeated', 'finished'];
const statIds: readonly StatId[] = [
  'popularity',
  'trust',
  'institutions',
  'budget',
  'employment',
  'services',
  'parliament',
];
const groupIds: readonly GroupId[] = ['workers', 'families', 'business', 'rural', 'students', 'retirees'];
const pledgeIds = new Set<PledgeId>(promiseOptions.map(({ id }) => id));

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class InvalidSaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidSaveError';
  }
}

export function readSave(storage: SaveStorage = window.localStorage, version: 1 | 2 = 1): GameState | null {
  const raw = storage.getItem(version === 1 ? saveKey : saveKeyV2);
  if (raw === null) return null;
  return parseSave(raw, version);
}

export function readBackup(storage: SaveStorage = window.localStorage): GameState | null {
  const raw = storage.getItem(backupKeyV2);
  return raw === null ? null : parseSave(raw, 2);
}

export function restoreBackup(storage: SaveStorage = window.localStorage): GameState {
  const backup = storage.getItem(backupKeyV2);
  if (backup === null) throw new InvalidSaveError('Резервная копия отсутствует.');
  const state = parseSave(backup, 2);
  const current = storage.getItem(saveKeyV2);
  if (current !== null) {
    let value: unknown;
    try {
      value = JSON.parse(current);
    } catch {
      value = null;
    }
    if (
      isRecord(value) &&
      (value.version !== 2 ||
        (value.rulesVersion !== undefined && value.rulesVersion !== 1) ||
        (value.contentVersion !== undefined && value.contentVersion !== 1))
    )
      throw new InvalidSaveError('Неизвестная версия сохранения не будет перезаписана.');
  }
  storage.setItem(saveKeyV2, backup);
  if (storage.getItem(saveKeyV2) !== backup)
    throw new InvalidSaveError('Не удалось проверить восстановленное сохранение.');
  return state;
}

function parseSave(raw: string, version: 1 | 2): GameState {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new InvalidSaveError(`Не удалось разобрать сохранение: ${errorMessage(error)}`);
  }
  const addedFields = [
    'step',
    'countryId',
    'backgroundId',
    'flagshipId',
    'flags',
    'people',
    'bills',
    'crises',
    'usedIds',
    'activeCardId',
    'answerOrder',
    'pending',
    'obligations',
    'inauguration',
  ];
  if (
    version === 2 &&
    isRecord(value) &&
    value.version === 2 &&
    addedFields.every((key) => !Object.hasOwn(value as object, key)) &&
    isGameState(value, true)
  )
    value = upgradeLegacyV2(value as GameStateV2);
  if (!isGameState(value) || value.version !== version)
    throw new InvalidSaveError('Формат сохранения повреждён или не поддерживается.');
  return value;
}

function upgradeLegacyV2(old: GameStateV2): GameStateV2 {
  const causes = old.causes;
  const history: JournalEntry[] = old.history.map((entry, index) => {
    const cause = causes.find((item) => item.date === entry.date && item.title === entry.title);
    if (cause) return { ...cause, text: cause.detail };
    const kind =
      index === 0
        ? 'start'
        : entry.date === 'День выборов'
          ? 'election'
          : entry.date === 'Начало срока'
            ? 'inauguration'
            : 'ending';
    const turn = kind === 'start' ? 1 : kind === 'election' ? 6 : kind === 'inauguration' ? 7 : 54;
    const causeId =
      kind === 'election'
        ? 'choice-6'
        : kind === 'inauguration'
          ? 'election'
          : kind === 'ending'
            ? causes.at(-1)?.id
            : undefined;
    return {
      ...entry,
      id: kind,
      turn,
      kind,
      actualDelta: {},
      text: entry.detail,
      ...(causeId ? { causeId } : {}),
    };
  });
  const hasTerm = old.phase === 'presidency' || old.phase === 'finished';
  const stats = { ...old.stats };
  const groups = { ...old.groups };
  if (hasTerm) {
    for (const cause of causes.slice(6)) {
      for (const [key, delta] of Object.entries(cause.actualDelta)) {
        if (statIds.includes(key as StatId)) stats[key as StatId] -= delta!;
        else groups[key as GroupId] -= delta!;
      }
    }
  }
  const scenario =
    old.phase === 'campaign'
      ? campaignScenarios[old.month]
      : old.phase === 'presidency'
        ? presidencyScenarios[old.month % presidencyScenarios.length]
        : undefined;
  const offset = old.answerOffset % (scenario?.choices.length ?? 1);
  return {
    ...old,
    step: scenario ? 'choice' : 'report',
    countryId: 'control',
    backgroundId: old.candidate.background,
    flagshipId: old.promises[0]!.id,
    flags: {},
    people: {},
    bills: [],
    crises: [],
    usedIds: causes.map((cause) => cause.cardId),
    activeCardId: scenario ? `${old.phase}-${old.month + 1}` : null,
    answerOrder: scenario
      ? [...scenario.choices.slice(offset), ...scenario.choices.slice(0, offset)].map((c) => c.id)
      : [],
    pending: [],
    obligations: [],
    history,
    inauguration: hasTerm ? { stats, groups, promises: old.promises.map((p) => ({ ...p, progress: 0 })) } : null,
  };
}

export class SaveConflict extends Error {
  constructor() {
    super('В другой вкладке изменилась партия. Загрузите актуальное сохранение.');
  }
}

export function writeSave(
  state: GameState,
  storage: SaveStorage = window.localStorage,
  expected?: GameState | null
): void {
  if (!isGameState(state)) throw new InvalidSaveError('Нельзя сохранить некорректное состояние игры.');
  const key = state.version === 1 ? saveKey : saveKeyV2;
  const previous = storage.getItem(key);
  const current = previous === null ? null : parseSave(previous, state.version);
  if (JSON.stringify(current) === JSON.stringify(state) && previous === JSON.stringify(state)) return;
  // Compare the full snapshot too: restored saves can share the same revision.
  if (expected !== undefined && JSON.stringify(current) !== JSON.stringify(expected)) throw new SaveConflict();
  if (
    current?.version === 2 &&
    state.version === 2 &&
    expected === undefined &&
    JSON.stringify(current) !== JSON.stringify(state) &&
    (current.runId !== state.runId ||
      state.revision !== current.revision + 1 ||
      JSON.stringify(state.history.slice(0, current.history.length)) !== JSON.stringify(current.history))
  ) {
    throw new SaveConflict();
  }
  if (state.version === 2 && previous !== null) {
    storage.setItem(backupKeyV2, previous);
    if (storage.getItem(backupKeyV2) !== previous)
      throw new InvalidSaveError('Не удалось проверить резервную копию.');
  }
  const raw = JSON.stringify(state);
  storage.setItem(key, raw);
  if (storage.getItem(key) !== raw) throw new InvalidSaveError('Не удалось проверить записанное сохранение.');
}

export function clearSave(storage: SaveStorage = window.localStorage, version: 1 | 2 = 1): void {
  const key = version === 1 ? saveKey : saveKeyV2;
  const previous = storage.getItem(key);
  if (previous !== null) parseSave(previous, version);
  storage.removeItem(key);
}

function isGameState(value: unknown, allowLegacy = false): value is GameState {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2) || !isPhase(value.phase)) return false;
  if (
    !isRecord(value.candidate) ||
    !isString(value.candidate.name, 1, 40) ||
    !isString(value.candidate.background, 1, 80)
  )
    return false;
  if (!isInteger(value.month, 0, 48) || !isRecord(value.stats) || !isRecord(value.groups)) return false;
  const stats = value.stats;
  const groups = value.groups;
  if (!statIds.every((id) => isNumber(stats[id], 0, 100)) || !groupIds.every((id) => isNumber(groups[id], 0, 100)))
    return false;
  if (!Array.isArray(value.promises) || value.promises.length !== 3) return false;
  const promises = value.promises.filter(isPromiseRecord);
  if (promises.length !== 3 || new Set(promises.map(({ id }) => id)).size !== 3) return false;
  if (value.version === 2 && promises.some(({ progress }) => progress > 3)) return false;
  if (!Array.isArray(value.history) || value.history.length > 1000 || !value.history.every(isHistoryEntry))
    return false;

  const phase = value.phase;
  if (phase === 'campaign' && value.month > 5) return false;
  if ((phase === 'election' || phase === 'defeated') && value.month !== 6) return false;
  if (phase === 'presidency' && value.month > 47) return false;
  if (phase === 'finished' && value.month !== 48) return false;
  if (value.electionScore !== null && !isNumber(value.electionScore, 0, 100)) return false;
  const version = value.version;
  const rules = {
    version: value.version,
    flags: { valleyStory: isRecord(value.flags) && value.flags.valleyStory === true },
  } as const;
  if (
    (phase === 'election' &&
      (typeof value.electionScore !== 'number' || !electionWon(rules, value.electionScore))) ||
    (phase === 'defeated' && (typeof value.electionScore !== 'number' || electionWon(rules, value.electionScore)))
  )
    return false;
  if (phase === 'campaign' && value.electionScore !== null) return false;
  if (
    (phase === 'presidency' || phase === 'finished') &&
    (typeof value.electionScore !== 'number' || !electionWon(rules, value.electionScore))
  )
    return false;
  if (version === 2) {
    if (
      value.rulesVersion !== 1 ||
      value.contentVersion !== 1 ||
      !isInteger(value.seed, 0, 0xffffffff) ||
      !isInteger(value.rngState, 0, 0xffffffff) ||
      !isInteger(value.answerOffset, 0, 2) ||
      (value.runId !== undefined && !isString(value.runId, 1, 100)) ||
      !isInteger(value.revision, 0, 72) ||
      !Array.isArray(value.causes) ||
      value.causes.length > 54 ||
      !value.causes.every(isCauseEntry)
    )
      return false;
    const story = isRecord(value.flags) && value.flags.valleyStory === true;
    const paid = isRecord(value.flags) && value.flags.routePaid === true;
    const government = isRecord(value.flags) && value.flags.government === true;
    const agendas = value.history.filter((e) => typeof e.id === 'string' && e.id.startsWith('agenda-'));
    const inTerm = phase === 'presidency' || phase === 'finished';
    const due = government && phase === 'presidency' && value.month % 3 === 0 && value.step !== 'agenda';
    const completed = government && inTerm ? Math.ceil(value.month / 3) + Number(due) : 0;
    if (
      agendas.length !== completed ||
      agendas.some(
        (e, i) =>
          e.id !== 'agenda-' + i * 3 ||
          e.turn !== 7 + i * 3 ||
          e.kind !== 'effect' ||
          typeof e.answerId !== 'string'
      )
    )
      return false;
    const actions = value.causes as GameStateV2['causes'];
    if (story && value.countryId !== 'valley' && value.countryId !== 'port' && value.countryId !== 'capital')
      return false;
    if (
      paid &&
      (!story ||
        actions[2]?.answerId !== 'defer' ||
        !(phase === 'finished' || (phase === 'presidency' && value.month >= 1)) ||
        !value.history.some((e) => e.id === 'fund-route' && e.turn >= 8 && e.turn <= 12))
    )
      return false;
    const expectedChoices =
      phase === 'campaign' ? value.month : phase === 'election' || phase === 'defeated' ? 6 : 6 + value.month;
    if (
      value.causes.length !== expectedChoices ||
      value.revision !==
        expectedChoices + completed + Number(paid) + (phase === 'presidency' || phase === 'finished' ? 1 : 0)
    )
      return false;
    if (
      !value.causes.every((entry: unknown, index: number) => {
        if (!isRecord(entry)) return false;
        const campaign = index < 6;
        if (!campaign && isRecord(value.flags) && value.flags.deck) {
          const card = cards.get(entry.cardId as string);
          const fixed = dates[index - 5];
          return (
            !!card &&
            (!fixed || fixed === card.id) &&
            entry.turn === index + 1 &&
            entry.id === 'choice-' + (index + 2) &&
            card.answers.some((a) => a.id === entry.answerId)
          );
        }
        const scenario = campaign
          ? story
            ? valleyCard(index, actions[0]?.answerId)
            : campaignScenarios[index]
          : termCard(index - 6, government);
        return (
          entry.turn === index + 1 &&
          entry.id === `choice-${index + 1 + (campaign ? 0 : 1)}` &&
          entry.cardId === `${campaign ? 'campaign' : 'presidency'}-${campaign ? index + 1 : index - 5}` &&
          !!scenario?.choices.some(({ id }) => id === entry.answerId)
        );
      })
    )
      return false;
    if (
      (phase === 'election' || phase === 'defeated') &&
      electionScore(stats as Record<StatId, number>, groups as Record<GroupId, number>) !== value.electionScore
    )
      return false;
    if (!allowLegacy && !isV2Contract(value)) return false;
  }
  return true;
}

function isV2Contract(value: Record<string, unknown>): boolean {
  const phase = value.phase as Phase;
  const month = value.month as number;
  const government = isRecord(value.flags) && value.flags.government === true;
  const agenda = government && phase === 'presidency' && month % 3 === 0 && value.step === 'agenda';
  const active = phase === 'campaign' || phase === 'presidency';
  const story = isRecord(value.flags) && value.flags.valleyStory === true;
  const deck = isRecord(value.flags) && value.flags.deck === true && phase === 'presidency';
  if (deck && (!Array.isArray(value.pending) || !government)) return false;
  if (
    deck &&
    !agenda &&
    (typeof value.activeCardId !== 'string' ||
      !cards.has(value.activeCardId) ||
      (dates[month + 1] && dates[month + 1] !== value.activeCardId) ||
      (Array.isArray(value.usedIds) && value.usedIds.includes(value.activeCardId)))
  )
    return false;
  if (
    value.invitation != null &&
    (!isRecord(value.invitation) ||
      !isString(value.invitation.title, 1, 100) ||
      !isInteger(value.invitation.turn, 7, 56) ||
      ![...statIds, ...groupIds].includes(value.invitation.side as StatId))
  )
    return false;
  const scenario =
    phase === 'campaign'
      ? story
        ? valleyCard(month, (value.causes as GameStateV2['causes'])[0]?.answerId)
        : campaignScenarios[month]
      : deck
        ? agenda
          ? undefined
          : deckScenario(value as unknown as GameStateV2)
        : phase === 'presidency'
          ? termCard(month, government)
          : undefined;
  if (
    value.step !== (agenda ? 'agenda' : active ? 'choice' : 'report') ||
    !['control', 'valley', 'port', 'capital'].includes(String(value.countryId)) ||
    !isString(value.backgroundId, 1, 80) ||
    !isPledgeId(value.flagshipId) ||
    !(value.promises as PromiseRecord[]).some((promise) => promise.id === value.flagshipId) ||
    (deck
      ? agenda && value.activeCardId !== null
      : value.activeCardId !== (active ? `${phase}-${month + 1}` : null)) ||
    !Array.isArray(value.answerOrder)
  )
    return false;
  const offset = (value.answerOffset as number) % (scenario?.choices.length ?? 1);
  const expectedOrder = scenario
    ? [...scenario.choices.slice(offset), ...scenario.choices.slice(0, offset)].map((c) => c.id)
    : [];
  if (JSON.stringify(value.answerOrder) !== JSON.stringify(expectedOrder)) return false;
  if (
    !isRecord(value.flags) ||
    Object.entries(value.flags).length > 1000 ||
    !Object.entries(value.flags).every(([key, item]) => isString(key, 1, 100) && typeof item === 'boolean')
  )
    return false;
  if (
    !isRecord(value.people) ||
    Object.entries(value.people).length > 1000 ||
    !Object.entries(value.people).every(([key, item]) => isString(key, 1, 100) && isNumber(item, -100, 100))
  )
    return false;
  if (
    !Array.isArray(value.usedIds) ||
    value.usedIds.length > 1000 ||
    !value.usedIds.every((id) => isString(id, 1, 100)) ||
    new Set(value.usedIds).size !== value.usedIds.length
  )
    return false;
  const causes = value.causes as GameStateV2['causes'];
  if (JSON.stringify(value.usedIds) !== JSON.stringify(causes.map((cause) => cause.cardId))) return false;
  let rng = value.seed as number;
  let rngOffset = 0;
  for (let i = 0; i <= causes.length; i++) {
    const draw = nextRandom(rng);
    rng = draw.state;
    rngOffset = Math.floor(draw.value * 3);
  }
  if (value.rngState !== rng || value.answerOffset !== rngOffset) return false;
  if (!Array.isArray(value.history) || !value.history.every(isJournalEntry)) return false;
  const history = value.history as JournalEntry[];
  const historyIds = new Set<string>();
  for (const entry of history) {
    if (historyIds.has(entry.id) || (entry.causeId && !historyIds.has(entry.causeId))) return false;
    historyIds.add(entry.id);
  }
  const recordIds = new Set<string>();
  for (const [records, kind] of [
    [value.bills, 'bill'],
    [value.crises, 'crisis'],
  ] as const) {
    if (!Array.isArray(records) || records.length > 1000) return false;
    for (const record of records) {
      if (
        !isRecord(record) ||
        !isString(record.id, 1, 100) ||
        recordIds.has(record.id) ||
        !isString(record.sourceEntryId, 1, 100) ||
        !historyIds.has(record.sourceEntryId)
      )
        return false;
      if (
        kind === 'bill' &&
        (!isPledgeId(record.pledge) ||
          !['draft', 'passed', 'rejected'].includes(String(record.status)) ||
          !isInteger(record.votes, 0, 100))
      )
        return false;
      if (kind === 'crisis' && !isInteger(record.stage, 0, 3)) return false;
      recordIds.add(record.id);
    }
  }
  if (
    history[0]?.kind !== 'start' ||
    history.filter((entry) => entry.kind === 'choice').length !== causes.length ||
    causes.some(
      (cause) =>
        !history.some(
          (entry) =>
            entry.id === cause.id &&
            entry.cardId === cause.cardId &&
            entry.answerId === cause.answerId &&
            JSON.stringify(entry.actualDelta) === JSON.stringify(cause.actualDelta) &&
            JSON.stringify(entry.promiseDelta) === JSON.stringify(cause.promiseDelta)
        )
    )
  )
    return false;
  const hasTerm = phase === 'presidency' || phase === 'finished';
  if (!hasTerm && value.inauguration !== null) return false;
  if (
    hasTerm &&
    (!isRecord(value.inauguration) ||
      !isRecord(value.inauguration.stats) ||
      !isRecord(value.inauguration.groups) ||
      !statIds.every((id) =>
        isNumber((value.inauguration as Record<string, Record<string, unknown>>).stats![id], 0, 100)
      ) ||
      !groupIds.every((id) =>
        isNumber((value.inauguration as Record<string, Record<string, unknown>>).groups![id], 0, 100)
      ) ||
      !Array.isArray(value.inauguration.promises) ||
      value.inauguration.promises.length !== 3 ||
      !value.inauguration.promises.every(
        (promise: unknown) => isPromiseRecord(promise) && promise.progress <= 3
      ) ||
      JSON.stringify(value.inauguration.promises.map((promise: PromiseRecord) => promise.id)) !==
        JSON.stringify((value.promises as PromiseRecord[]).map((promise) => promise.id)))
  )
    return false;
  if (
    !Array.isArray(value.pending) ||
    value.pending.length > 1000 ||
    !Array.isArray(value.obligations) ||
    value.obligations.length > 1000
  )
    return false;
  const queueIds = new Set<string>();
  const currentTurn = turnNumber(phase, month);
  for (const event of value.pending) {
    if (
      !isRecord(event) ||
      !isString(event.id, 1, 100) ||
      queueIds.has(event.id) ||
      !isInteger(event.createdTurn, 1, 54) ||
      !isInteger(event.dueTurn, Math.max(event.createdTurn + 1, currentTurn), 54) ||
      !isString(event.sourceEntryId, 1, 100) ||
      !historyIds.has(event.sourceEntryId)
    )
      return false;
    queueIds.add(event.id);
    try {
      validateFollow(event.payload as GameStateV2['pending'][number]['payload']);
    } catch {
      return false;
    }
    if (!isRecord(event.payload)) return false;
    const delay = event.dueTurn - event.createdTurn;
    if (event.payload.kind === 'letter' && delay !== event.payload.delay) return false;
    if (
      event.payload.kind === 'scene' &&
      (typeof event.payload.minDelay !== 'number' ||
        typeof event.payload.maxDelay !== 'number' ||
        delay < event.payload.minDelay ||
        delay > event.payload.maxDelay)
    )
      return false;
    if (isRecord(event.payload) && event.payload.kind === 'scene') {
      const target = event.payload.target;
      if (!eventCatalog.some((card) => card.id === target)) return false;
    }
  }
  for (const obligation of value.obligations) {
    if (
      !isRecord(obligation) ||
      !isString(obligation.id, 1, 100) ||
      queueIds.has(obligation.id) ||
      !isString(obligation.sourceEntryId, 1, 100) ||
      !historyIds.has(obligation.sourceEntryId) ||
      !isInteger(obligation.dueTurn, currentTurn, 54) ||
      !isInteger(obligation.cost, 0, 100)
    )
      return false;
    queueIds.add(obligation.id);
  }
  return true;
}

function isJournalEntry(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !isHistoryEntry(value) ||
    !isString(value.id, 1, 100) ||
    !isInteger(value.turn, 1, 54) ||
    !['start', 'choice', 'election', 'inauguration', 'ending', 'effect'].includes(String(value.kind)) ||
    !isString(value.text, 1, 1000) ||
    !isRecord(value.actualDelta)
  )
    return false;
  if (
    !Object.entries(value.actualDelta).every(
      ([key, delta]) =>
        ([...statIds, ...groupIds] as readonly string[]).includes(key) && isNumber(delta, -100, 100)
    )
  )
    return false;
  if (value.causeId !== undefined && !isString(value.causeId, 1, 100)) return false;
  if (value.kind === 'choice' && (!isString(value.cardId, 1, 100) || !isString(value.answerId, 1, 100)))
    return false;
  if (value.cardId !== undefined && !isString(value.cardId, 1, 100)) return false;
  if (value.answerId !== undefined && !isString(value.answerId, 1, 100)) return false;
  if (
    value.promiseDelta !== undefined &&
    (!isRecord(value.promiseDelta) ||
      !Object.entries(value.promiseDelta).every(([key, delta]) => isPledgeId(key) && isInteger(delta, -3, 3)))
  )
    return false;
  return true;
}

function isCauseEntry(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !isHistoryEntry(value) ||
    !isString(value.id, 1, 100) ||
    !isInteger(value.turn, 1, 54) ||
    value.kind !== 'choice' ||
    !isString(value.cardId, 1, 100) ||
    !isString(value.answerId, 1, 100) ||
    !isRecord(value.actualDelta)
  )
    return false;
  return Object.entries(value.actualDelta).every(
    ([key, delta]) => ([...statIds, ...groupIds] as readonly string[]).includes(key) && isNumber(delta, -100, 100)
  );
}

function isPromiseRecord(value: unknown): value is PromiseRecord {
  return (
    isRecord(value) && isPledgeId(value.id) && isString(value.title, 1, 100) && isInteger(value.progress, 0, 4)
  );
}

function isHistoryEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.date, 1, 100) &&
    isString(value.title, 1, 160) &&
    isString(value.detail, 1, 1000)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPhase(value: unknown): value is Phase {
  return typeof value === 'string' && phases.includes(value as Phase);
}

function isPledgeId(value: unknown): value is PledgeId {
  return typeof value === 'string' && pledgeIds.has(value as PledgeId);
}

function isString(value: unknown, minLength: number, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length >= minLength && value.length <= maxLength;
}

function isNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
