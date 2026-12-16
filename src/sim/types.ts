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

interface GameStateBase {
  readonly phase: Phase;
  readonly candidate: Candidate;
  readonly month: number;
  readonly stats: Readonly<Record<StatId, number>>;
  readonly groups: Readonly<Record<GroupId, number>>;
  readonly promises: readonly PromiseRecord[];
  readonly history: readonly HistoryEntry[];
  readonly electionScore: number | null;
}

export interface GameStateV1 extends GameStateBase {
  readonly version: 1;
}

export interface CauseEntry extends HistoryEntry {
  readonly id: string;
  readonly turn: number;
  readonly kind: 'choice';
  readonly cardId: string;
  readonly answerId: string;
  readonly actualDelta: Partial<Readonly<Record<StatId | GroupId, number>>>;
}

export interface GameStateV2 extends GameStateBase {
  readonly version: 2;
  readonly rulesVersion: 1;
  readonly contentVersion: 1;
  readonly seed: number;
  readonly rngState: number;
  readonly answerOffset: number;
  readonly revision: number;
  readonly causes: readonly CauseEntry[];
}

export type GameState = GameStateV1 | GameStateV2;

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
