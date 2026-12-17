import { legacy } from '../sim/legacy';
import type { GameStateV2 } from '../sim/types';
import { countries } from '../data/countries';

const key = 'beyond-president-archive-v1';
interface RecordRow {
  id: string;
  summary: string;
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function archive(store: Store): RecordRow[] {
  const rows: unknown = JSON.parse(store.getItem(key) ?? '[]');
  if (!Array.isArray(rows) || !rows.every((r) => typeof r?.id === 'string' && typeof r.summary === 'string'))
    throw Error('Архив повреждён');
  return rows.slice(0, 10);
}
export function archiveRun(store: Store, s: GameStateV2) {
  if (s.phase !== 'finished' || !s.runId || !s.flags.deck) return;
  const result = legacy(s);
  const summary = [
    countries[s.countryId].title,
    s.candidate.name,
    result.headline,
    result.done + '/3',
    ...result.badges,
  ].join(' · ');
  const rows = [{ id: s.runId, summary }, ...archive(store).filter((r) => r.id !== s.runId)].slice(0, 10);
  store.setItem(key, JSON.stringify(rows));
}
export function clearArchive(store: Store) {
  store.removeItem(key);
}
