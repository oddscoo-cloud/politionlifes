import { describe, expect, it } from 'vitest';
import { createGameV2, dispatchCommand } from './game';
import { applyEffect, meetsRequirements } from './effects';
import { availableAnswers, executeAnswer, resolveDueEvents, selectEvent, validateCatalog } from './events';
import { quarterNumber, quarterTransition, turnNumber } from './agenda';
import type { Card } from './types';

const start = () => createGameV2({ name: 'Ада', background: 'Мэр' }, ['health', 'jobs', 'regions'], 17);
const card: Card = {
  id: 'c1', topic: 'transport', from: 1, to: 5, requires: [{ kind: 'flag', id: 'ready', value: true }],
  title: 'Пилот', body: 'Выбор.', answers: [{
    id: 'yes', label: 'Начать', cost: 3, requires: [{ kind: 'stat', id: 'trust', min: 50 }],
    now: { delta: { trust: 100 }, set: ['started'] }, reaction: 'Начато.',
    follow: { kind: 'letter', delay: 1, text: 'Результат.', effect: { delta: { rural: 2 } } },
  }],
};

describe('V2 contract helpers', () => {
  it('validates identifiers, links, cycles, costs and effect keys', () => {
    expect(() => validateCatalog([card])).not.toThrow();
    expect(() => validateCatalog([card, card])).toThrow();
    const invalid = { ...card, answers: [{ ...card.answers[0]!, now: { delta: { budget: -1 } } }] };
    expect(() => validateCatalog([invalid])).toThrow();
    const cyclic: Card = { ...card, answers: [{ ...card.answers[0]!, follow: {
      kind: 'scene', target: 'c1', minDelay: 1, maxDelay: 2, fallback: { text: 'Нет сцены', effect: { delta: {} } },
    } }] };
    expect(() => validateCatalog([cyclic])).toThrow();
    expect(() => validateCatalog([{ ...cyclic, answers: [{ ...cyclic.answers[0]!, follow: {
      kind: 'scene', target: 'missing', minDelay: 1, maxDelay: 1, fallback: { text: 'Нет', effect: { delta: {} } },
    } }] }])).toThrow();
  });

  it('combines requirements, charges once, records actual deltas and resolves the scheduled consequence', () => {
    const game = { ...start(), flags: { ready: true }, activeCardId: 'c1', answerOrder: ['yes'] };
    expect(meetsRequirements(game, card.requires)).toBe(true);
    expect(meetsRequirements(game, [{ kind: 'stage', pledge: 'energy', min: 0 }])).toBe(false);
    expect(availableAnswers(game, card)).toHaveLength(1);
    expect(selectEvent(game, [card], 1)).toEqual(selectEvent(game, [card], 1));
    const result = executeAnswer(game, card, 'yes', 1, 0);
    expect(result.stats.budget).toBe(51);
    expect(result.stats.trust).toBe(100);
    expect(result.history.at(-1)).toMatchObject({ answerId: 'yes', actualDelta: { budget: -3, trust: 49 } });
    expect(executeAnswer(result, card, 'yes', 1, 0)).toBe(result);
    expect(result.pending[0]).toMatchObject({ createdTurn: 1, dueTurn: 2, sourceEntryId: 'event-1' });
    const resolved = resolveDueEvents(result, [card], 2).state;
    expect(resolved.groups.rural).toBe(47);
    expect(resolved.pending).toEqual([]);
    expect(resolved.history.at(-1)).toMatchObject({ causeId: 'event-1', actualDelta: { rural: 2 } });
    expect(() => resolveDueEvents(result, [card], 3)).toThrow();
    expect(() => applyEffect(game, { delta: { budget: -3 } })).toThrow();
  });

  it('checks phase, step, card and revision for commands', () => {
    const state = start();
    expect(dispatchCommand(state, { kind: 'beginTerm', expectedRevision: 0 })).toBe(state);
    expect(dispatchCommand(state, { kind: 'choose', expectedRevision: 0, cardId: 'wrong', answerId: state.answerOrder[0]! })).toBe(state);
    expect(dispatchCommand({ ...state, step: 'receipt' }, { kind: 'choose', expectedRevision: 0, cardId: state.activeCardId!, answerId: state.answerOrder[0]! }).revision).toBe(0);
    expect(turnNumber('presidency', 0)).toBe(7);
    expect(quarterNumber(47)).toBe(16);
    expect(quarterTransition(1)).toBeNull();
    expect(quarterTransition(2)).toEqual({ completed: 1, next: 2 });
    expect(quarterTransition(47)).toEqual({ completed: 16, next: null });
  });
});
