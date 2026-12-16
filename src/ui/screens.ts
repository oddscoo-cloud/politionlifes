import { promiseOptions } from '../data/promises';
import { choiceById, currentScenario, phaseLabel } from '../sim/game';
import type { GameState, GroupId, PledgeId, StatId } from '../sim/types';
import { actionButton, el } from './dom';

const statDetails: readonly { readonly id: StatId; readonly title: string; readonly note: string }[] = [
  { id: 'popularity', title: 'Поддержка', note: 'Общественное мнение' },
  { id: 'trust', title: 'Доверие', note: 'К гражданским обещаниям' },
  { id: 'institutions', title: 'Институты', note: 'Прозрачность и правила' },
  { id: 'budget', title: 'Бюджет', note: 'Финансовый запас' },
  { id: 'employment', title: 'Занятость', note: 'Доступ к работе' },
  { id: 'services', title: 'Услуги', note: 'Школы, медицина, жильё' },
  { id: 'parliament', title: 'Парламент', note: 'Готовность к компромиссу' },
];

const groupDetails: readonly { readonly id: GroupId; readonly title: string }[] = [
  { id: 'workers', title: 'Работники' },
  { id: 'families', title: 'Семьи' },
  { id: 'business', title: 'Малый бизнес' },
  { id: 'rural', title: 'Регионы' },
  { id: 'students', title: 'Студенты' },
  { id: 'retirees', title: 'Пенсионеры' },
];

const effectsLabels: Readonly<Record<StatId, string>> = {
  popularity: 'Поддержка',
  trust: 'Доверие',
  institutions: 'Институты',
  budget: 'Бюджет',
  employment: 'Занятость',
  services: 'Услуги',
  parliament: 'Парламент',
};

interface HomeActions {
  readonly start: () => void;
  readonly continueGame: () => void;
}

export function homeScreen(saved: GameState | null, actions: HomeActions): HTMLElement {
  const page = el('section', 'landing page-shell');
  const intro = el('div', 'landing-copy');
  intro.append(
    el('p', 'eyebrow', 'ИНТЕРАКТИВНАЯ ПОЛИТИЧЕСКАЯ ДРАМА'),
    el('h1', 'display-title', 'Страна — это не показатель. Это люди.'),
    el('p', 'lede', 'Одна кампания. Один срок. Принимайте решения, находите компромиссы и наблюдайте, как последствия меняют жизни людей.'),
  );
  const buttons = el('div', 'button-row');
  buttons.append(actionButton(saved ? 'Начать новую кампанию' : 'Начать кампанию', actions.start, 'button button-primary'));
  if (saved) {
    buttons.append(actionButton(`Продолжить · ${saved.candidate.name}`, actions.continueGame, 'button button-secondary'));
  }
  intro.append(buttons);

  const art = el('div', 'landing-art');
  art.setAttribute('aria-hidden', 'true');
  art.append(
    el('span', 'orbit orbit-one'),
    el('span', 'orbit orbit-two'),
    el('div', 'art-seal',
      el('span', 'seal-node seal-top'),
      el('span', 'seal-node seal-left'),
      el('span', 'seal-node seal-right'),
      el('span', 'seal-center', 'Г')),
    el('p', 'art-caption', 'ГРАЖДАНЕ · ПАРЛАМЕНТ · ПРЕЗИДЕНТ'),
  );
  page.append(intro, art);

  const footer = el('div', 'landing-footer');
  footer.append(
    el('article', 'note-card',
      el('span', 'note-number', '01'),
      el('div', '',
        el('h2', '', 'Кампания и выборы'),
        el('p', '', 'Шесть месяцев, три главных обещания и разные группы избирателей.')),
    ),
    el('article', 'note-card',
      el('span', 'note-number', '02'),
      el('div', '',
        el('h2', '', 'Один президентский срок'),
        el('p', '', 'Сорок восемь решений, парламентские переговоры и последствия, которые не всегда видны сразу.')),
    ),
    el('article', 'note-card note-warning',
      el('span', 'note-number', '03'),
      el('div', '',
        el('h2', '', 'О чём эта игра'),
        el('p', '', 'Вымышленная страна. Есть темы политических конфликтов, кризисов и общественного недовольства.')),
    ),
  );
  page.append(footer);
  const howTo = el('details', 'how-to');
  howTo.append(
    el('summary', '', 'Как играть'),
    el('p', '', 'Каждый выбор завершает один месячный ход и сразу сохраняется в этом браузере. Следите за поддержкой разных групп, доверием, бюджетом и отношениями с парламентом. У решений нет универсально правильного ответа.'),
  );
  page.append(howTo);
  return page;
}

export function candidateScreen(
  onBack: () => void,
  onCreate: (candidate: { readonly name: string; readonly background: string }, pledges: readonly PledgeId[]) => void,
): HTMLElement {
  const page = el('section', 'page-shell setup-page');
  const heading = el('header', 'section-heading');
  heading.append(
    el('p', 'eyebrow', 'НОВАЯ ИСТОРИЯ'),
    el('h1', '', 'Кто поведёт кампанию?'),
    el('p', 'lede', 'Биография задаёт контекст, но не предопределяет победу. Выберите три обещания, которые станут основой программы.'),
  );
  const form = el('form', 'candidate-form');
  const nameLabel = el('label', 'field-label', 'Имя кандидата');
  const nameInput = el('input', 'text-input');
  nameInput.name = 'name';
  nameInput.required = true;
  nameInput.maxLength = 40;
  nameInput.placeholder = 'Например, Алекс Морено';
  nameLabel.append(nameInput);

  const backgroundLabel = el('label', 'field-label', 'Опыт до политики');
  const background = el('select', 'text-input');
  background.name = 'background';
  for (const option of ['Мэр города', 'Юрист', 'Врач', 'Предприниматель', 'Общественный деятель']) {
    background.add(new Option(option, option));
  }
  backgroundLabel.append(background);

  const fieldset = el('fieldset', 'promise-picker');
  fieldset.append(el('legend', '', 'Три главных обещания'));
  const checks: HTMLInputElement[] = [];
  for (const promise of promiseOptions) {
    const label = el('label', 'promise-option');
    const input = el('input');
    input.type = 'checkbox';
    input.value = promise.id;
    input.addEventListener('change', () => {
      const selectedCount = checks.filter((check) => check.checked).length;
      for (const check of checks) check.disabled = !check.checked && selectedCount >= 3;
      label.classList.toggle('selected', input.checked);
    });
    checks.push(input);
    label.append(input, el('span', 'promise-option-copy',
      el('strong', '', promise.title),
      el('small', '', promise.group)));
    fieldset.append(label);
  }
  const formError = el('p', 'form-error');
  formError.setAttribute('role', 'alert');
  const buttons = el('div', 'button-row');
  buttons.append(actionButton('Назад', onBack, 'button button-quiet'));
  const submit = el('button', 'button button-primary', 'Начать кампанию');
  submit.type = 'submit';
  buttons.append(submit);
  form.append(nameLabel, backgroundLabel, fieldset, formError, buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const selected = checks.filter((check) => check.checked).map((check) => check.value as PledgeId);
    if (!nameInput.value.trim()) {
      formError.textContent = 'Введите имя кандидата.';
      nameInput.focus();
      return;
    }
    if (selected.length !== 3) {
      formError.textContent = 'Для старта выберите ровно три обещания.';
      return;
    }
    formError.textContent = '';
    onCreate({ name: nameInput.value, background: background.value }, selected);
  });
  page.append(heading, form);
  nameInput.focus();
  return page;
}

export function dashboardScreen(
  state: GameState,
  onChoose: (choiceId: string) => void,
  onHome: () => void,
): HTMLElement {
  const page = el('section', 'page-shell game-page');
  const campaign = state.phase === 'campaign';
  const completedMonths = campaign ? state.month : state.month;
  const totalMonths = campaign ? 6 : 48;
  const currentMonth = campaign ? state.month + 1 : state.month + 1;
  const date = campaign ? `МЕСЯЦ ${currentMonth} / 6`
    : `ГОД ${Math.floor(state.month / 12) + 1} · МЕСЯЦ ${(state.month % 12) + 1} / 48`;
  const top = el('header', 'game-header');
  const titleGroup = el('div', '');
  titleGroup.append(el('p', 'eyebrow', `${phaseLabel(state.phase)} · ${date}`),
    el('h1', '', `${state.candidate.name} · ${state.candidate.background}`));
  const progress = el('div', 'phase-progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', campaign ? 'Ход кампании' : 'Ход президентского срока');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', String(totalMonths));
  progress.setAttribute('aria-valuenow', String(completedMonths));
  const progressBar = el('span');
  progressBar.style.width = `${(completedMonths / totalMonths) * 100}%`;
  progress.append(progressBar);
  top.append(titleGroup, progress);

  const layout = el('div', 'dashboard-layout');
  const mainColumn = el('div', 'main-column');
  const metrics = el('section', 'metrics-grid');
  metrics.setAttribute('aria-label', 'Показатели страны');
  for (const stat of statDetails) {
    const value = state.stats[stat.id];
    const card = el('article', 'metric-card');
    const labelRow = el('div', 'metric-heading');
    labelRow.append(el('span', '', stat.title), el('strong', '', `${value}`));
    const meter = el('div', 'meter');
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', stat.title);
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', '100');
    meter.setAttribute('aria-valuenow', String(value));
    const fill = el('span');
    fill.style.width = `${value}%`;
    meter.append(fill);
    card.append(labelRow, meter, el('small', '', stat.note));
    metrics.append(card);
  }

  const scenario = currentScenario(state);
  if (scenario) {
    const eventCard = el('section', 'event-card');
    const eventHeader = el('header', 'event-header');
    eventHeader.append(el('p', 'eyebrow', campaign ? 'ПОВЕСТКА КАМПАНИИ' : 'РЕШЕНИЕ МЕСЯЦА'),
      el('span', 'event-mark', '✳'));
    eventCard.append(
      eventHeader,
      el('h2', '', scenario.title),
      el('p', 'event-description', scenario.description),
      el('p', 'choice-prompt', 'Как поступить? Решение вступит в силу после нажатия.'),
    );
    const choices = el('div', 'choice-list');
    for (const choice of scenario.choices) {
      const button = actionButton('', () => onChoose(choice.id), 'choice-card');
      button.append(
        el('span', 'choice-index', String(scenario.choices.indexOf(choice) + 1).padStart(2, '0')),
        el('span', 'choice-copy',
          el('strong', '', choice.title),
          el('span', '', choice.detail),
          choiceEffects(choice)),
        el('span', 'choice-arrow', '→'),
      );
      choices.append(button);
    }
    eventCard.append(choices);
    mainColumn.append(metrics, eventCard);
  }

  const rail = el('aside', 'side-column');
  const groups = el('section', 'rail-card');
  groups.append(el('p', 'eyebrow', 'КТО ВАС ПОДДЕРЖИВАЕТ'), el('h2', '', 'Группы граждан'));
  for (const group of groupDetails) {
    const row = el('div', 'group-row');
    const line = el('div', 'group-line');
    line.append(el('span', '', group.title), el('strong', '', `${state.groups[group.id]}`));
    const bar = el('div', 'meter meter-small');
    const fill = el('span');
    fill.style.width = `${state.groups[group.id]}%`;
    bar.append(fill);
    row.append(line, bar);
    groups.append(row);
  }

  const promises = el('section', 'rail-card promise-status');
  promises.append(el('p', 'eyebrow', 'ОБЕЩАНИЯ'), el('h2', '', 'Программа'));
  for (const promise of state.promises) {
    const row = el('div', 'promise-status-row');
    row.append(
      el('div', 'promise-title-row',
        el('span', '', promise.title),
        el('small', '', promiseStatus(promise.progress))),
    );
    const bar = el('div', 'meter meter-small');
    const fill = el('span');
    fill.style.width = `${Math.min(100, (promise.progress / 3) * 100)}%`;
    bar.append(fill);
    row.append(bar);
    promises.append(row);
  }

  const journal = el('section', 'rail-card journal-card');
  journal.append(
    el('p', 'eyebrow', 'ХРОНИКА'),
    el('h2', '', 'Недавние решения'),
  );
  const recent = state.history.slice(-5).reverse();
  for (const entry of recent) {
    const item = el('article', 'journal-entry');
    item.append(el('small', '', entry.date), el('strong', '', entry.title), el('p', '', entry.detail));
    journal.append(item);
  }
  rail.append(groups, promises, journal);
  layout.append(mainColumn, rail);
  page.append(top, layout, actionButton('На главный экран', onHome, 'button button-quiet back-home'));
  return page;
}

export function electionScreen(state: GameState, onContinue: () => void): HTMLElement {
  const score = state.electionScore ?? 0;
  const won = score >= 50;
  const page = el('section', 'page-shell result-page');
  const card = el('article', won ? 'result-card result-win' : 'result-card result-loss');
  card.append(
    el('p', 'eyebrow', 'ВЫБОРЫ · РЕЗУЛЬТАТ'),
    el('div', 'result-symbol', won ? '✓' : '—'),
    el('h1', '', won ? `${state.candidate.name}, вы избраны` : 'Кампания завершена'),
    el('p', 'lede', won
      ? 'Избиратели дали вам мандат на один срок. Теперь каждое решение потребует времени, ресурсов и поддержки парламента.'
      : 'Поддержки оказалось недостаточно. Хроника показывает, какие решения повлияли на результат.'),
  );
  const scoreLine = el('div', 'score-line');
  scoreLine.append(el('span', '', 'Индекс поддержки'), el('strong', '', `${score} / 100`));
  const scoreBar = el('div', 'meter score-meter');
  const scoreFill = el('span');
  scoreFill.style.width = `${score}%`;
  scoreBar.append(scoreFill);
  card.append(scoreLine, scoreBar);
  const resultBreakdown = el('p', 'helper', 'Условный индекс учитывает общественную поддержку, доверие, устойчивость институтов и отношение разных групп граждан. Это не рейтинг «хорошего» политика.');
  card.append(resultBreakdown);
  card.append(actionButton(won ? 'Начать президентский срок' : 'Начать новую кампанию', onContinue, 'button button-primary'));
  page.append(card);
  return page;
}

export function endingScreen(state: GameState, onNewGame: () => void): HTMLElement {
  const defeated = state.phase === 'defeated';
  const page = el('section', 'page-shell ending-page');
  const heading = el('header', 'section-heading');
  heading.append(
    el('p', 'eyebrow', defeated ? 'ИТОГ КАМПАНИИ' : 'ИТОГ ПРЕЗИДЕНТСКОГО СРОКА'),
    el('h1', '', defeated ? 'Одна история завершилась' : 'Срок завершён. Последствия остались.'),
    el('p', 'lede', defeated
      ? `${state.candidate.name} не получил мандат. Вот что запомнила страна.`
      : 'Нет единого балла за президентство: у разных людей остались разные воспоминания.'),
  );
  const summary = el('div', 'ending-grid');
  const stats = el('section', 'rail-card');
  stats.append(el('p', 'eyebrow', 'СОСТОЯНИЕ СТРАНЫ'), el('h2', '', 'Показатели'));
  for (const stat of statDetails) {
    const line = el('div', 'ending-stat');
    line.append(el('span', '', stat.title), el('strong', '', `${state.stats[stat.id]} / 100`));
    stats.append(line);
  }
  const pledges = el('section', 'rail-card');
  pledges.append(el('p', 'eyebrow', 'ОБЕЩАНИЯ'), el('h2', '', 'Что стало с программой'));
  for (const promise of state.promises) {
    const row = el('article', 'ending-pledge');
    row.append(el('strong', '', promise.title),
      el('span', 'promise-pill', promiseStatus(promise.progress)),
      el('p', '', `${promise.progress} из 3 шагов отражены в решениях.`));
    pledges.append(row);
  }
  summary.append(stats, pledges);
  const timeline = el('section', 'rail-card ending-timeline');
  timeline.append(el('p', 'eyebrow', 'ХРОНИКА'), el('h2', '', 'Путь решений'));
  for (const entry of [...state.history].reverse()) {
    const item = el('article', 'journal-entry');
    item.append(el('small', '', entry.date), el('strong', '', entry.title), el('p', '', entry.detail));
    timeline.append(item);
  }
  page.append(heading, summary, timeline, actionButton('Новая кампания', onNewGame, 'button button-primary'));
  return page;
}

export function errorScreen(message: string, onRetry: () => void, onReset: () => void): HTMLElement {
  const page = el('section', 'page-shell error-page');
  const card = el('article', 'result-card result-loss');
  card.append(
    el('p', 'eyebrow', 'СОХРАНЕНИЕ НЕДОСТУПНО'),
    el('h1', '', 'Не удалось продолжить игру'),
    el('p', 'lede', message),
    el('p', 'helper', 'Можно повторить действие или начать заново. Сброс удалит сохранение в этом браузере.'),
    el('div', 'button-row',
      actionButton('Повторить', onRetry, 'button button-secondary'),
      actionButton('Удалить сохранение и начать', onReset, 'button button-primary')),
  );
  page.append(card);
  return page;
}

function choiceEffects(choice: NonNullable<ReturnType<typeof choiceById>>): HTMLElement {
  const effects = el('span', 'choice-effects');
  for (const [id, delta] of Object.entries(choice.changes) as [StatId, number][]) {
    const effect = el('small', delta >= 0 ? 'effect-positive' : 'effect-negative');
    effect.textContent = `${delta > 0 ? '+' : ''}${delta} ${effectsLabels[id]}`;
    effects.append(effect);
  }
  for (const [id, delta] of Object.entries(choice.groupChanges ?? {}) as [GroupId, number][]) {
    const group = groupDetails.find((item) => item.id === id);
    if (!group) continue;
    const effect = el('small', delta >= 0 ? 'effect-positive' : 'effect-negative');
    effect.textContent = `${delta > 0 ? '+' : ''}${delta} ${group.title}`;
    effects.append(effect);
  }
  return effects;
}

function promiseStatus(progress: number): string {
  if (progress >= 3) return 'Выполнено';
  if (progress > 0) return 'В работе';
  return 'Не начато';
}
