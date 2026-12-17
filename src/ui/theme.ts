import { localize } from './i18n';
import { readTheme, writeTheme } from '../storage/preferences';
import type { Theme } from '../storage/preferences';

export function initializeTheme(): void {
  const toggle = findToggle();
  const status = findStatus();

  let theme: Theme = 'light';
  try {
    theme = readTheme();
  } catch (error) {
    status.textContent = `Не удалось загрузить настройку темы: ${messageOf(error)}`;
  }
  applyTheme(theme);

  toggle.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    applyTheme(theme);
    status.textContent = '';
    try {
      writeTheme(theme);
    } catch (error) {
      status.textContent = `Тема изменена, но выбор не сохранён: ${messageOf(error)}`;
    }
    localize(toggle.parentElement!);
  });

  function applyTheme(selected: Theme): void {
    document.documentElement.dataset.theme = selected;
    toggle.textContent = selected === 'dark' ? 'Светлая тема' : 'Тёмная тема';
    toggle.setAttribute('aria-pressed', String(selected === 'dark'));
  }
}

function findToggle(): HTMLButtonElement {
  const toggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
  if (!toggle) throw new Error('Theme toggle is missing from the page.');
  return toggle;
}

function findStatus(): HTMLElement {
  const status = document.querySelector<HTMLElement>('#theme-status');
  if (!status) throw new Error('Theme status region is missing from the page.');
  return status;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
