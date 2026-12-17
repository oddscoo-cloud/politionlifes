export type Phase = 'campaign' | 'election' | 'presidency' | 'defeated' | 'finished';

export type StatId = 'popularity' | 'trust' | 'institutions' | 'budget' | 'employment' | 'services' | 'parliament';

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
  readonly promiseDelta?: Partial<Readonly<Record<PledgeId, number>>>;
}

export type Delta = Partial<Readonly<Record<StatId | GroupId, number>>>;
export type When =
  | { readonly kind: 'flag'; readonly id: string; readonly value: boolean }
  | { readonly kind: 'stage'; readonly pledge: PledgeId; readonly min: 0 | 1 | 2 | 3 }
  | { readonly kind: 'stat'; readonly id: StatId | GroupId; readonly min?: number; readonly max?: number };
export interface Effect {
  readonly delta: Delta;
  readonly set?: readonly string[];
  readonly clear?: readonly string[];
  readonly memory?: { readonly person: string; readonly shift: number };
}
export type Follow =
  | { readonly kind: 'letter'; readonly delay: number; readonly text: string; readonly effect: Effect }
  | {
      readonly kind: 'scene';
      readonly target: string;
      readonly minDelay: number;
      readonly maxDelay: number;
      readonly fallback: { readonly text: string; readonly effect: Effect };
    };
export interface Answer {
  readonly id: string;
  readonly label: string;
  readonly cost: number;
  readonly requires: readonly When[];
  readonly now: Effect;
  readonly reaction: string;
  readonly follow?: Follow;
}
export interface Card {
  readonly id: string;
  readonly topic: string;
  readonly from: number;
  readonly to: number;
  readonly requires: readonly When[];
  readonly title: string;
  readonly body: string;
  readonly answers: readonly Answer[];
}
export interface PendingEvent {
  readonly id: string;
  readonly dueTurn: number;
  readonly createdTurn: number;
  readonly sourceEntryId: string;
  readonly payload: Follow;
}
export interface Obligation {
  readonly id: string;
  readonly sourceEntryId: string;
  readonly dueTurn: number;
  readonly cost: number;
}
export interface Bill {
  readonly id: string;
  readonly pledge: PledgeId;
  readonly status: 'draft' | 'passed' | 'rejected';
  readonly votes: number;
  readonly sourceEntryId: string;
}
export interface Crisis {
  readonly id: string;
  readonly stage: 0 | 1 | 2 | 3;
  readonly sourceEntryId: string;
}
export interface JournalEntry extends HistoryEntry {
  readonly id: string;
  readonly turn: number;
  readonly kind: 'start' | 'choice' | 'election' | 'inauguration' | 'ending' | 'effect';
  readonly cardId?: string;
  readonly answerId?: string;
  readonly causeId?: string;
  readonly actualDelta: Delta;
  readonly promiseDelta?: Partial<Readonly<Record<PledgeId, number>>>;
  readonly text: string;
}
export type Step = 'intro' | 'agenda' | 'choice' | 'receipt' | 'report';
export interface InaugurationSnapshot {
  readonly stats: Readonly<Record<StatId, number>>;
  readonly groups: Readonly<Record<GroupId, number>>;
  readonly promises: readonly PromiseRecord[];
}
export interface GameStateV2 extends GameStateBase {
  readonly version: 2;
  readonly rulesVersion: 1;
  readonly contentVersion: 1;
  readonly seed: number;
  readonly rngState: number;
  readonly answerOffset: number;
  readonly invitation?: { side: GroupId | StatId; source: string; title: string; turn: number } | null;
  readonly runId?: string;
  readonly revision: number;
  readonly causes: readonly CauseEntry[];
  readonly history: readonly JournalEntry[];
  readonly step: Step;
  readonly countryId: 'control' | 'valley' | 'port' | 'capital';
  readonly backgroundId: string;
  readonly flagshipId: PledgeId;
  readonly flags: Readonly<Record<string, boolean>>;
  readonly people: Readonly<Record<string, number>>;
  readonly bills: readonly Bill[];
  readonly crises: readonly Crisis[];
  readonly usedIds: readonly string[];
  readonly activeCardId: string | null;
  readonly answerOrder: readonly string[];
  readonly pending: readonly PendingEvent[];
  readonly obligations: readonly Obligation[];
  readonly inauguration: InaugurationSnapshot | null;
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
