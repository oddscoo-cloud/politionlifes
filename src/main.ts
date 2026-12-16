import { beginTerm, applyChoice, createGameV2, dispatchCommand } from './sim/game';
import type { GameState } from './sim/types';
import { clearSave, readBackup, readSave, restoreBackup, writeSave } from './storage/save';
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
        const next = createGameV2(candidate, pledges, seed, countryId);
        saveAndOpen(next);
      },
    ));
    return;
  }
  if (!state || screen === 'home') {
    root.replaceChildren(homeScreen(saves, {
      start: () => {
        if (slotErrors[2]) {
          window.alert('Слот V2 недоступен. Сначала восстановите или сохраните его данные.');
          return;
        }
        if (saves.some((save) => save.version === 2) && !window.confirm('Новая кампания заменит сохранение V2. Сохранение V1 останется. Продолжить?')) return;
        screen = 'candidate';
        render();
      },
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
        const next = current.version === 2
          ? dispatchCommand(current, { kind: 'choose', expectedRevision: current.revision, cardId: current.activeCardId ?? '', answerId: choiceId })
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
    root.replaceChildren(endingScreen(current, () => {
      if (slotErrors[2]) {
        window.alert('Слот V2 недоступен. Сначала восстановите или сохраните его данные.');
        return;
      }
      if (saves.some((save) => save.version === 2) && !window.confirm('Новая кампания заменит сохранение V2. Сохранение V1 останется. Продолжить?')) return;
      state = null;
      screen = 'candidate';
      render();
    }));
  }
}

function saveAndOpen(next: GameState): void {
  state = next;
  try {
    writeSave(next);
    saves = [...saves.filter((save) => save.version !== next.version), next];
    screen = 'game';
    render();
  } catch (error) {
    showError(
      `Не удалось подтвердить сохранение. Ход остался в памяти; повторите запись без повторного применения. ${messageOf(error)}`,
      () => saveAndOpen(next),
    );
  }
}

function showError(message: string, retry: () => void): void {
  root.replaceChildren(errorScreen(
    message,
    retry,
    () => {
      try {
        if (state) clearSave(window.localStorage, state.version);
        state = null;
        screen = 'candidate';
        render();
      } catch (error) {
        showError(`Не удалось удалить сохранение. ${messageOf(error)}`, retry);
      }
    },
  ));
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

function restoreV2(): void {
  try {
    restoreBackup();
    initialLoad();
  } catch (error) {
    slotErrors[2] = messageOf(error);
    render();
  }
}

initialLoad();
