export type Phase = 'campaign' | 'election' | 'presidency' | 'defeated' | 'finished';

export type StatId =
  | 'popularity'
  | 'trust'
  | 'institutions'
  | 'budget'
  | 'employment'
  | 'services'
  | 'parliament';

export type GroupId = 'workers' | 'families' | 'business' | 'rural' | 'students' | 'retirees';

export type PledgeId = 'health' | 'jobs' | 'homes' | 'schools' | 'regions' | 'energy';

export interface Candidate {
  readonly name: string;
  readonly background: string;
}

export interface PromiseRecord {
  readonly id: PledgeId;
  readonly title: string;
  readonly progress: number;
}

export interface HistoryEntry {
  readonly date: string;
  readonly title: string;
  readonly detail: string;
}

export interface GameState {
  readonly version: 1;
  readonly phase: Phase;
  readonly candidate: Candidate;
  readonly month: number;
  readonly stats: Readonly<Record<StatId, number>>;
  readonly groups: Readonly<Record<GroupId, number>>;
  readonly promises: readonly PromiseRecord[];
  readonly history: readonly HistoryEntry[];
  readonly electionScore: number | null;
}

export interface Choice {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly changes: Partial<Readonly<Record<StatId, number>>>;
  readonly groupChanges?: Partial<Readonly<Record<GroupId, number>>>;
  readonly promise?: PledgeId;
  readonly promiseProgress?: number;
}

export interface Scenario {
  readonly title: string;
  readonly description: string;
  readonly choices: readonly Choice[];
}
