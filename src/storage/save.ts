import { promiseOptions } from '../data/promises';
import { campaignScenarios, presidencyScenarios } from '../data/scenarios';
import { electionScore, electionWon } from '../sim/election';
import type { GameState, GroupId, Phase, PromiseRecord, PledgeId, StatId } from '../sim/types';

const saveKey = 'beyond-president-save';
const saveKeyV2 = 'beyond-president-save-v2';
const backupKeyV2 = 'beyond-president-save-v2-backup';
const phases: readonly Phase[] = ['campaign', 'election', 'presidency', 'defeated', 'finished'];
const statIds: readonly StatId[] = [
  'popularity', 'trust', 'institutions', 'budget', 'employment', 'services', 'parliament',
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
    try { value = JSON.parse(current); } catch { value = null; }
    if (isRecord(value) && value.version !== 2) throw new InvalidSaveError('Неизвестная версия сохранения не будет перезаписана.');
  }
  storage.setItem(saveKeyV2, backup);
  if (storage.getItem(saveKeyV2) !== backup) throw new InvalidSaveError('Не удалось проверить восстановленное сохранение.');
  return state;
}

function parseSave(raw: string, version: 1 | 2): GameState {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new InvalidSaveError(`Не удалось разобрать сохранение: ${errorMessage(error)}`);
  }
  if (!isGameState(value) || value.version !== version) throw new InvalidSaveError('Формат сохранения повреждён или не поддерживается.');
  return value;
}

export function writeSave(state: GameState, storage: SaveStorage = window.localStorage): void {
  if (!isGameState(state)) throw new InvalidSaveError('Нельзя сохранить некорректное состояние игры.');
  const key = state.version === 1 ? saveKey : saveKeyV2;
  const previous = storage.getItem(key);
  if (state.version === 2 && previous !== null) {
    parseSave(previous, 2);
    storage.setItem(backupKeyV2, previous);
    if (storage.getItem(backupKeyV2) !== previous) throw new InvalidSaveError('Не удалось проверить резервную копию.');
  }
  const raw = JSON.stringify(state);
  storage.setItem(key, raw);
  if (storage.getItem(key) !== raw) throw new InvalidSaveError('Не удалось проверить записанное сохранение.');
}

export function clearSave(storage: SaveStorage = window.localStorage, version: 1 | 2 = 1): void {
  storage.removeItem(version === 1 ? saveKey : saveKeyV2);
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2) || !isPhase(value.phase)) return false;
  if (!isRecord(value.candidate) || !isString(value.candidate.name, 1, 40)
    || !isString(value.candidate.background, 1, 80)) return false;
  if (!isInteger(value.month, 0, 48) || !isRecord(value.stats) || !isRecord(value.groups)) return false;
  const stats = value.stats;
  const groups = value.groups;
  if (!statIds.every((id) => isNumber(stats[id], 0, 100))
    || !groupIds.every((id) => isNumber(groups[id], 0, 100))) return false;
  if (!Array.isArray(value.promises) || value.promises.length !== 3) return false;
  const promises = value.promises.filter(isPromiseRecord);
  if (promises.length !== 3 || new Set(promises.map(({ id }) => id)).size !== 3) return false;
  if (value.version === 2 && promises.some(({ progress }) => progress > 3)) return false;
  if (!Array.isArray(value.history) || value.history.length > 1000
    || !value.history.every(isHistoryEntry)) return false;

  const phase = value.phase;
  if (phase === 'campaign' && value.month > 5) return false;
  if ((phase === 'election' || phase === 'defeated') && value.month !== 6) return false;
  if (phase === 'presidency' && value.month > 47) return false;
  if (phase === 'finished' && value.month !== 48) return false;
  if (value.electionScore !== null && !isNumber(value.electionScore, 0, 100)) return false;
  const version = value.version;
  if ((phase === 'election' && (typeof value.electionScore !== 'number' || !electionWon({ version }, value.electionScore)))
    || (phase === 'defeated' && (typeof value.electionScore !== 'number' || electionWon({ version }, value.electionScore)))) return false;
  if (phase === 'campaign' && value.electionScore !== null) return false;
  if ((phase === 'presidency' || phase === 'finished')
    && (typeof value.electionScore !== 'number' || !electionWon({ version }, value.electionScore))) return false;
  if (version === 2) {
    if (value.rulesVersion !== 1 || value.contentVersion !== 1
      || !isInteger(value.seed, 0, 0xffffffff) || !isInteger(value.rngState, 0, 0xffffffff)
      || !isInteger(value.answerOffset, 0, 2)
      || !isInteger(value.revision, 0, 55) || !Array.isArray(value.causes)
      || value.causes.length > 54 || !value.causes.every(isCauseEntry)) return false;
    const expectedChoices = phase === 'campaign' ? value.month : phase === 'election' || phase === 'defeated'
      ? 6 : 6 + value.month;
    if (value.causes.length !== expectedChoices
      || value.revision !== expectedChoices + (phase === 'presidency' || phase === 'finished' ? 1 : 0)) return false;
    if (!value.causes.every((entry: unknown, index: number) => {
      if (!isRecord(entry)) return false;
      const campaign = index < 6;
      const scenario = campaign ? campaignScenarios[index] : presidencyScenarios[(index - 6) % presidencyScenarios.length];
      return entry.turn === index + 1
        && entry.id === `choice-${index + 1 + (campaign ? 0 : 1)}`
        && entry.cardId === `${campaign ? 'campaign' : 'presidency'}-${campaign ? index + 1 : index - 5}`
        && !!scenario?.choices.some(({ id }) => id === entry.answerId);
    })) return false;
    if ((phase === 'election' || phase === 'defeated')
      && electionScore(stats as Record<StatId, number>, groups as Record<GroupId, number>) !== value.electionScore) return false;
  }
  return true;
}

function isCauseEntry(value: unknown): boolean {
  if (!isRecord(value) || !isHistoryEntry(value) || !isString(value.id, 1, 100)
    || !isInteger(value.turn, 1, 54) || value.kind !== 'choice'
    || !isString(value.cardId, 1, 100) || !isString(value.answerId, 1, 100)
    || !isRecord(value.actualDelta)) return false;
  return Object.entries(value.actualDelta).every(([key, delta]) =>
    ([...statIds, ...groupIds] as readonly string[]).includes(key) && isNumber(delta, -100, 100));
}

function isPromiseRecord(value: unknown): value is PromiseRecord {
  return isRecord(value) && isPledgeId(value.id)
    && isString(value.title, 1, 100) && isInteger(value.progress, 0, 4);
}

function isHistoryEntry(value: unknown): boolean {
  return isRecord(value) && isString(value.date, 1, 100)
    && isString(value.title, 1, 160) && isString(value.detail, 1, 1000);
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
