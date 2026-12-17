import { expect, it } from 'vitest';
import { createStory } from './game';
import { legacy } from './legacy';
import { archive, archiveRun, clearArchive } from '../storage/archive';

const base = createStory({ name: 'Надежда', background: 'Врач' }, ['jobs', 'regions', 'health'], 1);
const s = {
  ...base,
  phase: 'finished' as const,
  promises: base.promises.map((p, i) => ({ ...p, progress: i ? 0 : 3 })),
};
it('prioritizes six headlines and retains overlapping signs', () => {
  expect(legacy(s).headline).toBe('Цена компромисса');
  expect(legacy(base).headline).toBe('Забытый мандат');
  expect(legacy({ ...s, groups: { ...s.groups, rural: 85 } }).headline).toBe('Две страны');
  expect(legacy({ ...s, stats: { ...s.stats, institutions: 70, parliament: 50 } }).headline).toBe(
    'Правила переживут кабинет'
  );
  const full = {
    ...s,
    promises: s.promises.map((p) => ({ ...p, progress: 3 })),
    stats: { ...s.stats, trust: 55 },
  };
  expect(legacy(full).headline).toBe('Обещанное сделано');
  expect(legacy({ ...full, stats: { ...full.stats, budget: 5 } }).signs).toEqual([
    'Счёт отложен',
    'Обещанное сделано',
  ]);
});
it('bounds the archive, deduplicates a retry and clears separately', () => {
  const map = new Map<string, string>();
  const store = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  };
  for (let i = 0; i < 12; i++) archiveRun(store, { ...s, runId: String(i) });
  archiveRun(store, { ...s, runId: '11' });
  archiveRun(store, base);
  expect(archive(store).map((r) => r.id)).toEqual(['11', '10', '9', '8', '7', '6', '5', '4', '3', '2']);
  clearArchive(store);
  expect(archive(store)).toEqual([]);
});
