import { fundRoute } from './sim/valley';
import { createGovernmentCampaign, createGame, beginTerm, applyChoice, createGameV2, dispatchCommand } from './sim/game';
import type { GameState } from './sim/types';
import { SaveConflict, readBackup, readSave, restoreBackup, writeSave } from './storage/save';
import { initializeTheme } from './ui/theme';
import {
  candidateScreen,
  dashboardScreen,
  electionScreen,
  endingScreen,
  errorScreen,
  homeScreen,
} from './ui/screens';
import './ui/styles.css';

const root = findApplicationRoot();
initializeTheme();

const preview = import.meta.env.DEV && new URLSearchParams(location.search).get('v2') === '1';
const target = preview ? 2 : 1;
function start() {
  if (slotErrors[target]) {
    window.alert('Слот недоступен. Сначала восстановите данные.');
    return;
  }
  if (saves.some(save => save.version === target) && !window.confirm(`Заменить сохранение V${target} новой кампанией?`)) return;
  state = null;
  screen = 'candidate';
  render();
}

let state: GameState | null = null;
let saves: GameState[] = [];
let slotErrors: Partial<Record<1 | 2, string>> = {};
let backupAvailable = false;
let screen: 'home' | 'candidate' | 'game' = 'home';

function render(): void {
  if (screen === 'candidate') {
    root.replaceChildren(candidateScreen(
      () => {
        screen = 'home';
        render();
      },
      (candidate, pledges, countryId) => {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
        const next = preview
          ? { ...(countryId === 'valley' ? createGovernmentCampaign(candidate, pledges, seed) : createGameV2(candidate, pledges, seed)), runId: crypto.getRandomValues(new Uint32Array(4)).join('-') }
          : createGame(candidate, pledges);
        saveAndOpen(next);
      },
      preview,
    ));
    return;
  }
  if (!state || screen === 'home') {
    root.replaceChildren(homeScreen(saves, {
      start,
      continueGame: (version) => {
        state = saves.find((save) => save.version === version) ?? null;
        screen = 'game';
        render();
      },
      retrySaves: initialLoad,
      ...(backupAvailable && slotErrors[2] ? { restoreV2: restoreV2 } : {}),
    }, Object.entries(slotErrors).map(([version, message]) => `Слот V${version} недоступен: ${message}`)));
    return;
  }

  const current = state;
  if (current.phase === 'campaign' || current.phase === 'presidency') {
    root.replaceChildren(dashboardScreen(
      current,
      (choiceId) => {
        if (state !== current) return;
        if (choiceId === 'fund-route' && current.version === 2) {
          const funded = fundRoute(current, current.revision);
          if (funded !== current) saveAndOpen(funded);
          return;
        }
        const next = current.version === 2
          ? current.step === 'agenda'
            ? dispatchCommand(current, { kind: 'agenda', expectedRevision: current.revision, id: choiceId })
            : dispatchCommand(current, { kind: 'choose', expectedRevision: current.revision, cardId: current.activeCardId ?? '', answerId: choiceId })
          : applyChoice(current, choiceId);
        if (next === current) return;
        saveAndOpen(next);
      },
      () => {
        screen = 'home';
        render();
      },
    ));
  } else if (current.phase === 'election') {
    root.replaceChildren(electionScreen(current, () => {
      if (state !== current) return;
      const next = current.version === 2
        ? dispatchCommand(current, { kind: 'beginTerm', expectedRevision: current.revision })
        : beginTerm(current);
      if (next === current) return;
      saveAndOpen(next);
    }));
  } else {
    root.replaceChildren(endingScreen(current, start));
  }
}

let saving = false;
async function serialized(operation: () => void) {
  if (navigator.locks) await navigator.locks.request('beyond-president-save', operation);
  else operation();
}

async function saveAndOpen(next: GameState) {
  if (saving) return;
  saving = true;
  const expected = saves.find(save => save.version === next.version) ?? null;
  try {
    await serialized(() => writeSave(next, window.localStorage, expected));
  } catch (error) {
    if (error instanceof SaveConflict) {
      root.replaceChildren(errorScreen(error.message, initialLoad, undefined, undefined, 'Загрузить актуальную партию'));
    } else {
      root.replaceChildren(errorScreen(
        `Не удалось сохранить ход. Повторите запись без повторного применения. ${messageOf(error)}`,
        () => saveAndOpen(next), undefined, undefined, 'Повторить запись', initialLoad));
    }
    return;
  } finally {
    saving = false;
  }
  state = next;
  saves = [...saves.filter(save => save.version !== next.version), next];
  screen = 'game';
  render();
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function findApplicationRoot(): HTMLElement {
  const element = document.querySelector<HTMLElement>('#app');
  if (!element) throw new Error('Application root #app was not found.');
  return element;
}

function initialLoad(): void {
  saves = [];
  slotErrors = {};
  for (const version of [1, 2] as const) {
    try {
      const saved = readSave(window.localStorage, version);
      if (saved) saves.push(saved);
    } catch (error) {
      slotErrors[version] = messageOf(error);
    }
  }
  try { backupAvailable = readBackup() !== null; } catch { backupAvailable = false; }
  state = null;
  screen = 'home';
  render();
}

async function restoreV2() {
  try {
    await serialized(() => {
      try { readSave(window.localStorage, 2); }
      catch { restoreBackup(); }
    });
    initialLoad();
  } catch (error) {
    slotErrors[2] = messageOf(error);
    render();
  }
}

initialLoad();
