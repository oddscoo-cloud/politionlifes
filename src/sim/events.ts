import type { Answer, Card, Effect, Follow, GameStateV2, PendingEvent, When } from './types';
import { canAfford, turnNumber } from './agenda';
import { applyEffect, groupIds, meetsRequirements, statIds } from './effects';
import { nextRandom } from './random';

const ids = [...statIds, ...groupIds] as readonly string[];
const pledges = ['health', 'jobs', 'homes', 'schools', 'regions', 'energy'];
const identifier = (value: string) => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
const integer = (value: number, min: number, max: number) => Number.isSafeInteger(value) && value >= min && value <= max;

function validateConditions(conditions: readonly When[]): void {
  if (!Array.isArray(conditions) || conditions.length > 100) throw new Error('Некорректные условия.');
  for (const condition of conditions) {
    if (!condition || typeof condition !== 'object') throw new Error('Некорректное условие.');
    if (condition.kind === 'flag') {
      if (!identifier(condition.id) || typeof condition.value !== 'boolean') throw new Error('Некорректный флаг.');
    } else if (condition.kind === 'stage') {
      if (!pledges.includes(condition.pledge) || !integer(condition.min, 0, 3)) throw new Error('Некорректный этап.');
    } else if (condition.kind === 'stat') {
      if (!ids.includes(condition.id) || (condition.min !== undefined && !integer(condition.min, 0, 100))
        || (condition.max !== undefined && !integer(condition.max, 0, 100))
        || (condition.min !== undefined && condition.max !== undefined && condition.min > condition.max)) throw new Error('Некорректный диапазон.');
    } else throw new Error('Неизвестное условие.');
  }
}

export function validateEffect(effect: Effect): void {
  if (!effect || typeof effect !== 'object' || !effect.delta || typeof effect.delta !== 'object' || Array.isArray(effect.delta)) throw new Error('Некорректный эффект.');
  for (const [key, value] of Object.entries(effect.delta)) {
    if (!ids.includes(key) || typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 100) throw new Error('Некорректная дельта.');
  }
  for (const list of [effect.set ?? [], effect.clear ?? []]) {
    if (!Array.isArray(list) || list.length > 100 || !list.every(identifier) || new Set(list).size !== list.length) throw new Error('Некорректные флаги.');
  }
  if (effect.set?.some((id) => effect.clear?.includes(id))) throw new Error('Флаг одновременно устанавливается и очищается.');
  if (effect.memory && (!identifier(effect.memory.person) || !Number.isFinite(effect.memory.shift) || Math.abs(effect.memory.shift) > 100)) throw new Error('Некорректная память.');
}

export function validateFollow(follow: Follow): void {
  if (!follow || typeof follow !== 'object') throw new Error('Некорректное продолжение.');
  if (follow.kind === 'letter') {
    if (!integer(follow.delay, 1, 53) || !identifier(follow.text)) throw new Error('Некорректное письмо.');
    validateEffect(follow.effect);
  } else if (follow.kind === 'scene') {
    if (!identifier(follow.target) || !integer(follow.minDelay, 1, 53) || !integer(follow.maxDelay, follow.minDelay, 53)
      || !follow.fallback || !identifier(follow.fallback.text)) throw new Error('Некорректная сцена.');
    validateEffect(follow.fallback.effect);
  } else throw new Error('Неизвестное продолжение.');
}

export function validateCatalog(cards: readonly Card[]): void {
  if (!Array.isArray(cards) || cards.length > 10000) throw new Error('Некорректный каталог.');
  const byId = new Map<string, Card>();
  for (const card of cards) {
    if (!card || !identifier(card.id) || byId.has(card.id) || !identifier(card.topic)
      || !identifier(card.title) || typeof card.body !== 'string' || !card.body.trim()
      || !integer(card.from, 1, 54) || !integer(card.to, card.from, 54)
      || !Array.isArray(card.answers) || !card.answers.length || card.answers.length > 100) throw new Error('Некорректная карточка.');
    byId.set(card.id, card);
    validateConditions(card.requires);
    const answers = new Set<string>();
    for (const answer of card.answers) {
      if (!answer || !identifier(answer.id) || answers.has(answer.id) || !identifier(answer.label)
        || typeof answer.reaction !== 'string' || !integer(answer.cost, 0, 100)) throw new Error('Некорректный ответ.');
      answers.add(answer.id);
      validateConditions(answer.requires);
      validateEffect(answer.now);
      if ((answer.now.delta.budget ?? 0) < 0 || (answer.cost && answer.now.delta.budget !== undefined)) throw new Error('Расход бюджета проводится только через cost.');
      if (answer.follow) validateFollow(answer.follow);
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(id: string): void {
    if (visiting.has(id)) throw new Error('Цикл продолжений.');
    if (visited.has(id)) return;
    visiting.add(id);
    for (const answer of byId.get(id)!.answers) {
      if (answer.follow?.kind !== 'scene') continue;
      if (!byId.has(answer.follow.target)) throw new Error('Отсутствует целевая карточка.');
      visit(answer.follow.target);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of byId.keys()) visit(id);
}

export function availableAnswers(state: GameStateV2, card: Card): readonly Answer[] {
  return card.answers.filter((answer) => canAfford(state.stats.budget, answer.cost) && meetsRequirements(state, answer.requires));
}

export function selectEvent(state: GameStateV2, cards: readonly Card[], turn: number): { card: Card | null; rngState: number } {
  let candidates = cards.filter((card) => card.from <= turn && turn <= card.to && !state.usedIds.includes(card.id)
    && meetsRequirements(state, card.requires) && availableAnswers(state, card).length > 0);
  if (state.countryId === 'valley') {
    const transport = candidates.filter((card) => card.topic === 'transport');
    if (transport.length) candidates = transport;
  }
  if (!candidates.length) return { card: null, rngState: state.rngState };
  const random = nextRandom(state.rngState);
  return { card: candidates[Math.floor(random.value * candidates.length)]!, rngState: random.state };
}

export function scheduleFollow(state: GameStateV2, follow: Follow, turn: number, sourceEntryId: string): { event: PendingEvent; rngState: number } {
  validateFollow(follow);
  const random = follow.kind === 'scene' ? nextRandom(state.rngState) : null;
  const delay = follow.kind === 'letter' ? follow.delay : follow.minDelay + Math.floor(random!.value * (follow.maxDelay - follow.minDelay + 1));
  if (turn + delay > 54) throw new Error('Продолжение выходит за срок.');
  return { event: { id: `pending-${sourceEntryId}`, createdTurn: turn, dueTurn: turn + delay, sourceEntryId, payload: follow },
    rngState: random?.state ?? state.rngState };
}

export function dueEvents(pending: readonly PendingEvent[], turn: number): readonly PendingEvent[] {
  if (pending.some((event) => event.dueTurn < turn)) throw new Error('Обнаружено просроченное событие.');
  return pending.filter((event) => event.dueTurn === turn);
}

export function executeAnswer(state: GameStateV2, card: Card, answerId: string, turn: number, expectedRevision: number): GameStateV2 {
  const answer = availableAnswers(state, card).find((item) => item.id === answerId);
  if (state.revision !== expectedRevision || state.step !== 'choice' || (state.phase !== 'campaign' && state.phase !== 'presidency')
    || turn !== turnNumber(state.phase, state.month) || state.activeCardId !== card.id
    || !state.answerOrder.includes(answerId) || !answer || !meetsRequirements(state, card.requires)
    || turn < card.from || turn > card.to || state.usedIds.includes(card.id)) return state;
  const id = `event-${state.revision + 1}`;
  const result = applyEffect(state, answer.now, answer.cost);
  let updated = result.state;
  if (answer.follow) {
    const scheduled = scheduleFollow(updated, answer.follow, turn, id);
    updated = { ...updated, rngState: scheduled.rngState, pending: [...updated.pending, scheduled.event] };
  }
  return { ...updated, revision: state.revision + 1, step: 'receipt', usedIds: [...state.usedIds, card.id],
    history: [...state.history, { id, turn, kind: 'choice', cardId: card.id, answerId, actualDelta: result.actualDelta,
      date: `Ход ${turn}`, title: card.title, detail: answer.reaction, text: answer.reaction }] };
}

export function resolveDueEvents(state: GameStateV2, cards: readonly Card[], turn: number): { state: GameStateV2; scenes: readonly string[] } {
  const due = dueEvents(state.pending, turn);
  let updated: GameStateV2 = { ...state, pending: state.pending.filter((event) => event.dueTurn !== turn) };
  const scenes: string[] = [];
  for (const event of due) {
    const payload = event.payload;
    const target = payload.kind === 'scene' ? cards.find((card) => card.id === payload.target
      && card.from <= turn && turn <= card.to && !updated.usedIds.includes(card.id)
      && meetsRequirements(updated, card.requires) && availableAnswers(updated, card).length > 0) : undefined;
    if (target) { scenes.push(target.id); continue; }
    const effect = payload.kind === 'letter' ? payload.effect : payload.fallback.effect;
    const text = payload.kind === 'letter' ? payload.text : payload.fallback.text;
    const result = applyEffect(updated, effect);
    updated = { ...result.state, history: [...updated.history, {
      id: `resolved-${event.id}`, turn, kind: 'effect', causeId: event.sourceEntryId, actualDelta: result.actualDelta,
      date: `Ход ${turn}`, title: 'Последствие решения', detail: text, text,
    }] };
  }
  return { state: updated, scenes };
}
