import { promiseOptions } from '../data/promises';
import type { GameState, GroupId, Phase, PromiseRecord, PledgeId, StatId } from '../sim/types';

const saveKey = 'beyond-president-save';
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

export function readSave(storage: SaveStorage = window.localStorage): GameState | null {
  const raw = storage.getItem(saveKey);
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new InvalidSaveError(`Не удалось разобрать сохранение: ${errorMessage(error)}`);
  }
  if (!isGameState(value)) throw new InvalidSaveError('Формат сохранения повреждён или не поддерживается.');
  return value;
}

export function writeSave(state: GameState, storage: SaveStorage = window.localStorage): void {
  if (!isGameState(state)) throw new InvalidSaveError('Нельзя сохранить некорректное состояние игры.');
  storage.setItem(saveKey, JSON.stringify(state));
}

export function clearSave(storage: SaveStorage = window.localStorage): void {
  storage.removeItem(saveKey);
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value) || value.version !== 1 || !isPhase(value.phase)) return false;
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
  if (!Array.isArray(value.history) || value.history.length > 1000
    || !value.history.every(isHistoryEntry)) return false;

  const phase = value.phase;
  if (phase === 'campaign' && value.month > 5) return false;
  if ((phase === 'election' || phase === 'defeated') && value.month !== 6) return false;
  if (phase === 'presidency' && value.month > 47) return false;
  if (phase === 'finished' && value.month !== 48) return false;
  if (value.electionScore !== null && !isNumber(value.electionScore, 0, 100)) return false;
  if ((phase === 'election' && (typeof value.electionScore !== 'number' || value.electionScore < 50))
    || (phase === 'defeated' && (typeof value.electionScore !== 'number' || value.electionScore >= 50))) return false;
  if (phase === 'campaign' && value.electionScore !== null) return false;
  if ((phase === 'presidency' || phase === 'finished')
    && (typeof value.electionScore !== 'number' || value.electionScore < 50)) return false;
  return true;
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
