import { beginTerm, applyChoice, createGame } from './sim/game';
import type { GameState } from './sim/types';
import { clearSave, readSave, writeSave } from './storage/save';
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
let screen: 'home' | 'candidate' | 'game' = 'home';

function render(): void {
  if (screen === 'candidate') {
    root.replaceChildren(candidateScreen(
      () => {
        screen = 'home';
        render();
      },
      (candidate, pledges) => {
        const next = createGame(candidate, pledges);
        saveAndOpen(next);
      },
    ));
    return;
  }
  if (!state || screen === 'home') {
    root.replaceChildren(homeScreen(state, {
      start: () => {
        if (state && !window.confirm('Новая кампания заменит текущее сохранение. Продолжить?')) return;
        screen = 'candidate';
        render();
      },
      continueGame: () => {
        screen = 'game';
        render();
      },
    }));
    return;
  }

  const current = state;
  if (current.phase === 'campaign' || current.phase === 'presidency') {
    root.replaceChildren(dashboardScreen(
      current,
      (choiceId) => {
        const next = applyChoice(current, choiceId);
        saveAndOpen(next);
      },
      () => {
        screen = 'home';
        render();
      },
    ));
  } else if (current.phase === 'election') {
    root.replaceChildren(electionScreen(current, () => {
      const next = beginTerm(current);
      saveAndOpen(next);
    }));
  } else {
    root.replaceChildren(endingScreen(current, () => {
      state = null;
      screen = 'candidate';
      render();
    }));
  }
}

function saveAndOpen(next: GameState): void {
  try {
    writeSave(next);
    state = next;
    screen = 'game';
    render();
  } catch (error) {
    showError(
      `Не удалось сохранить ход. Предыдущее сохранение не изменено. ${messageOf(error)}`,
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
        clearSave();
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
  try {
    state = readSave();
    render();
  } catch (error) {
    showError(`Сохранение не удалось прочитать. ${messageOf(error)}`, initialLoad);
  }
}

initialLoad();
