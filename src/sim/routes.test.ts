import { expect, it } from 'vitest';
import { beginTerm, createGovernmentCampaign, dispatchCommand } from './game';
import { writeSave, readSave } from '../storage/save';
import type { GameStateV2, PledgeId } from './types';
import routes from '../../docs/government-routes.json';

function play(s: GameStateV2, answerId: string) {
  return dispatchCommand(s, { kind: 'choose', expectedRevision: s.revision, cardId: s.activeCardId!, answerId });
}

it('replays every saved triple to completion including all agenda and choice saves', () => {
  const triples = new Set<string>();
  for (const route of routes.agendas) {
    const ids = route.slice(0,3) as PledgeId[];
    expect(new Set(ids).size).toBe(3);
    triples.add([...ids].sort().join(','));
    const map = new Map<string,string>();
    const storage = { getItem: (k:string) => map.get(k) ?? null, setItem: (k:string,v:string) => map.set(k,v),
      removeItem: (k:string) => map.delete(k) };
    function resume(state: GameStateV2) {
      writeSave(state, storage);
      return readSave(storage, 2) as GameStateV2;
    }
    let s = createGovernmentCampaign({ name: 'Ада', background: 'Врач' }, ids, routes.seed);
    for (const id of routes.campaign) s = play(s, id);
    s = resume(beginTerm(s) as GameStateV2);
    for (let month = 0; month < 48; month++) {
      if (month % 3 === 0) {
        expect(s.step).toBe('agenda');
        const command = { kind: 'agenda' as const, expectedRevision: s.revision, id: route[month / 3]! };
        s = resume(dispatchCommand(s, command));
        expect(dispatchCommand(s, command)).toBe(s);
      }
      expect(s.step).toBe('choice');
      s = resume(play(s, routes.months[month]!));
      expect(s.month).toBe(month + 1);
    }
    expect(s.phase).toBe('finished');
    expect(s.promises.map(p => p.progress)).toEqual([3,3,3]);
    expect(s.history.filter(e => e.id.startsWith('letter-'))).toHaveLength(3);
    expect(s.bills.map(b => b.status)).toEqual(['passed','passed','passed']);
  }
  expect(triples.size).toBe(20);
}, 30000);
