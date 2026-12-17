import { urgent, watch } from './society';
import { cards, dates, eventCatalog } from '../data/events/catalog';
import { groupIds, meetsRequirements } from './effects';
import { resolveDueEvents } from './events';
import { nextRandom } from './random';
import type { Card, GameStateV2, PendingEvent, Scenario, StatId, GroupId, Answer } from './types';

const fixed = new Set(Object.values(dates));
const pool = eventCatalog
  .filter((c) => c.topic !== 'urgent' && !fixed.has(c.id) && !/^[FJH]0[234]$/.test(c.id))
  .sort((a, b) => (a.id < b.id ? -1 : 1));
export function reserve(s: GameStateV2, a: Answer, sourceEntryId: string): PendingEvent | undefined {
  const f = a.follow;
  if (f?.kind !== 'scene') return;
  const createdTurn = s.month + 7;
  const base = { id: 'follow-' + sourceEntryId, sourceEntryId, createdTurn };
  for (let delay = f.minDelay; delay <= f.maxDelay; delay++) {
    const dueTurn = createdTurn + delay;
    if (
      dueTurn <= 54 &&
      !dates[dueTurn - 6] &&
      !s.pending.some((p) => p.dueTurn === dueTurn && p.payload.kind === 'scene')
    )
      return { ...base, dueTurn, payload: f };
  }
  const delay = Math.min(2, 54 - createdTurn);
  if (delay > 0)
    return { ...base, dueTurn: createdTurn + delay, payload: { kind: 'letter', delay, ...f.fallback } };
}

function draw(s: GameStateV2): Card {
  const recent = s.usedIds.slice(-2).map((id) => cards.get(id)?.topic);
  const eligible = pool.filter((c) => c.from <= s.month + 7 && c.to >= s.month + 7 && !s.usedIds.includes(c.id));
  const fresh = eligible.filter((c) => !recent.includes(c.topic));
  const weighted = (fresh.length ? fresh : eligible).map((c) => {
    const relevant = s.promises.some((p) => p.id === c.topic);
    const local =
      c.topic === (s.countryId === 'valley' ? 'regions' : s.countryId === 'capital' ? 'homes' : 'jobs');
    const pressure = groupIds.some((g) => s.groups[g] < 45 && c.answers.some((a) => a.now.delta[g]));
    return {
      c,
      weight:
        1 +
        (relevant ? 3 : 0) +
        (local ? 2 : 0) +
        (pressure ? 2 : 0) +
        (c.id.endsWith('01') && c.id.length === 3 ? 7 : 0),
    };
  });
  let roll = nextRandom(s.rngState).value * weighted.reduce((t, w) => t + w.weight, 0);
  for (const { c, weight } of weighted) if ((roll -= weight) < 0) return c;
  throw new Error('Нет доступной карточки');
}

export function sourceFor(s: GameStateV2, id: string) {
  if (!/^[FJH]0[234]$/.test(id)) return undefined;
  return s.causes.find((entry) => {
    const follow = cards.get(entry.cardId)?.answers.find((a) => a.id === entry.answerId)?.follow;
    return follow?.kind === 'scene' && follow.target === id;
  });
}

export function deckScenario(s: GameStateV2, id = s.activeCardId): Scenario | undefined {
  const c = cards.get(id ?? '');
  if (!c) return;
  const weakest = [...groupIds].sort().sort((a, b) => s.groups[a] - s.groups[b])[0]!;
  return {
    title: c.title,
    description: c.body,
    choices: c.answers
      .filter((a) => meetsRequirements(s, a.requires))
      .map((a) => {
        const changes: Partial<Record<StatId, number>> = {};
        const groupChanges: Partial<Record<GroupId, number>> = {};
        for (const [k, v] of Object.entries(a.now.delta)) {
          if (groupIds.includes(k as GroupId)) groupChanges[k as GroupId] = v;
          else changes[k as StatId] = v;
        }
        if (a.id === 'voice') groupChanges[weakest] = 3;
        if (a.cost) changes.budget = -a.cost;
        const later = reserve(s, a, 'preview');
        const hint = later
          ? ' · ' +
            (later.payload.kind === 'scene' ? 'Продолжение' : 'Письмо') +
            ' в месяце ' +
            (later.dueTurn - 6)
          : '';
        return { id: a.id, title: a.label, detail: hint.slice(3), changes, groupChanges };
      }),
  };
}

export function openCard(s: GameStateV2): GameStateV2 {
  if (!s.flags.deck || s.phase !== 'presidency') return s;
  if (s.step === 'agenda') return { ...s, activeCardId: null, answerOrder: [] };
  const { state, scenes } = resolveDueEvents(s, eventCatalog, s.month + 7);
  const id = dates[s.month + 1] ?? scenes[0] ?? urgent(state) ?? draw(state).id;
  const choices = deckScenario(state, id)!.choices;
  const offset = state.answerOffset % choices.length;
  return {
    ...state,
    activeCardId: id,
    answerOrder: [...choices.slice(offset), ...choices.slice(0, offset)].map((a) => a.id),
  };
}

export function rememberDecision(previous: GameStateV2, next: GameStateV2): GameStateV2 {
  if (!previous.flags.deck || previous.phase !== 'presidency') return next;
  next = watch(next);
  const last = next.causes.at(-1)!;
  const card = cards.get(last.cardId)!;
  const answer = card.answers.find((a) => a.id === last.answerId)!;
  const future = reserve(previous, answer, last.id);
  if (future) return { ...next, pending: [...next.pending, future] };
  if (!next.invitation && /0[3-8]$/.test(card.id) && card.id.length > 3) {
    const side = Object.entries(answer.now.delta).find(([, v]) => v < 0)?.[0] as StatId | GroupId | undefined;
    if (side) return { ...next, invitation: { side, source: last.id, title: card.title, turn: last.turn + 2 } };
  }
  return next;
}
