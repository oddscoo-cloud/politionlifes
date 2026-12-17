import { localize, tr } from './i18n';
import { sourceFor } from '../sim/calendar';
import { legacy, yearly } from '../sim/legacy';
import { careers, witnesses, warnings } from '../sim/society';
import { agendaOptions, availableVotes } from '../sim/government';
import { routeOpen, routePrice } from '../sim/valley';
import { promiseOptions } from '../data/promises';
import type { CountryId } from '../data/countries';
import {
  choiceById,
  currentScenario,
  electionScore,
  electionThreshold,
  electionWon,
  phaseLabel,
} from '../sim/game';
import { electionComponents, electionTrace } from '../sim/election';
import type { GameState, GroupId, JournalEntry, PledgeId, StatId } from '../sim/types';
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
  readonly continueGame: (version: 1 | 2) => void;
  readonly retrySaves?: () => void;
  readonly archive: string[];
  readonly erase: () => void;
  readonly restoreV2?: () => void;
}

export function homeScreen(
  saved: readonly GameState[],
  actions: HomeActions,
  warnings: readonly string[] = []
): HTMLElement {
  const page = el('section', 'landing page-shell');
  const intro = el('div', 'landing-copy');
  const latest = saved.find((game) => game.version === 2) ?? saved[0];
  intro.append(
    el('h1', 'display-title', el('span', '', 'Beyond'), 'President'),
    el(
      'p',
      'lede',
      latest
        ? latest.phase === 'campaign'
          ? 'Кампания · месяц ' + (latest.month + 1) + ' из 6 · ' + (currentScenario(latest)?.title ?? 'Выборы')
          : phaseLabel(latest.phase)
        : 'Через полгода выборы. Надежде нужно знать уже сегодня, сможет ли она добраться домой после смены.'
    )
  );
  const buttons = el('div', 'button-row');
  for (const game of saved) {
    const resume = actionButton(
      'Продолжить · ',
      () => actions.continueGame(game.version),
      'button button-primary'
    );
    resume.append(el('bdi', '', game.candidate.name), game.version === 1 ? ' (классика)' : '');
    buttons.append(resume);
  }
  buttons.append(
    actionButton(
      saved.length ? 'Новая кампания' : 'Начать кампанию',
      actions.start,
      saved.length ? 'button button-secondary' : 'button button-primary'
    )
  );
  intro.append(buttons);
  const savedRun = saved.find((g) => g.version === 2 && g.phase === 'presidency');
  if (savedRun && savedRun.version === 2) {
    const issue = savedRun.step === 'agenda' ? 'Повестка квартала' : currentScenario(savedRun)?.title;
    const pending = savedRun.pending[0];
    intro.append(
      el(
        'p',
        'helper',
        'Месяц ' +
          (savedRun.month + 1) +
          ' · ' +
          issue +
          ' · Резерв ' +
          savedRun.stats.budget +
          (routeOpen(savedRun)
            ? ' · Надежда ждёт рейс до конца месяца 6.'
            : pending
              ? ' · Продолжение в месяце ' + (pending.dueTurn - 6)
              : '')
      )
    );
  }
  const runs = el('details', 'term-archive', el('summary', '', 'Мои сроки · ' + actions.archive.length));
  for (const line of actions.archive) {
    const [country, name, ...facts] = line.split(' · ');
    runs.append(el('p', '', country ?? '', ' · ', el('bdi', '', name ?? ''), ' · ', facts.join(' · ')));
  }
  if (actions.archive.length)
    runs.append(actionButton('Очистить архив', actions.erase, 'button button-secondary'));
  else runs.append(el('p', '', 'Здесь появятся итоги десяти последних сроков.'));
  intro.append(runs);
  if (warnings.length) {
    const warning = el('div', 'note-card note-warning');
    warning.setAttribute('role', 'alert');
    for (const message of warnings) warning.append(el('p', '', message));
    if (actions.retrySaves)
      warning.append(actionButton('Повторить чтение', actions.retrySaves, 'button button-secondary'));
    if (actions.restoreV2)
      warning.append(actionButton('Восстановить резерв V2', actions.restoreV2, 'button button-secondary'));
    intro.append(warning);
  }

  page.append(intro);
  const howTo = el('details', 'how-to');
  howTo.append(
    el('summary', '', 'Как играть'),
    el(
      'p',
      '',
      'Основное решение завершает месяц. В начале квартала сначала выберите одно действие правительства. Игра сохраняется после каждого решения в этом браузере. Следите за поддержкой разных групп, доверием, бюджетом и отношениями с парламентом. У решений нет универсально правильного ответа.'
    )
  );
  intro.append(howTo, el('small', 'content-note', 'Вымышленная страна · Политические конфликты и кризисы'));
  return page;
}

export function candidateScreen(
  onBack: () => void,
  onCreate: (
    candidate: { readonly name: string; readonly background: string },
    pledges: readonly PledgeId[],
    countryId: Exclude<CountryId, 'control'>
  ) => void
): HTMLElement {
  const page = el('section', 'page-shell setup-page');
  const heading = el('header', 'section-heading');
  heading.append(
    el('p', 'eyebrow', 'НОВАЯ ИСТОРИЯ'),
    el('h1', '', 'Ваш кандидат'),
    el('p', 'lede', 'Выберите три обещания. Первое станет главным, и за него придётся отчитаться уже через год.')
  );
  const form = el('form', 'candidate-form');
  const nameLabel = el('label', 'field-label', 'Имя кандидата');
  const nameInput = el('input', 'text-input');
  nameInput.name = 'name';
  nameInput.required = true;
  nameInput.maxLength = 40;
  nameInput.placeholder = 'Например, Алекс Морено';
  nameLabel.append(nameInput);
  const suggest = actionButton(
    'Подобрать имя',
    () => {
      const names = ['Ада Вест', 'Леон Март', 'Эмиль Рейн', 'Лина Ордо', 'Саша Вольт'];
      nameInput.value = tr(names[Math.floor(Math.random() * names.length)]!);
      nameInput.focus();
    },
    'button button-secondary'
  );

  const backgroundLabel = el('label', 'field-label', 'Опыт до политики');
  const background = el('select', 'text-input');
  background.name = 'background';
  for (const option of ['Мэр города', 'Юрист', 'Врач', 'Предприниматель', 'Общественный деятель']) {
    background.add(new Option(option + ' · ' + careers[option], option));
  }
  backgroundLabel.append(background);
  const countryLabel = el('label', 'field-label', 'Профиль страны');
  const country = el('select', 'text-input');
  country.add(new Option('Долина · регионы −6, бюджет +4', 'valley'));
  country.add(new Option('Порт · занятость −8, бизнес +5', 'port'));
  country.add(new Option('Столица · услуги −7, студенты +6', 'capital'));
  countryLabel.append(country);

  const fieldset = el('fieldset', 'promise-picker');
  const legend = el('legend', '', 'Обещания · 0 из 3');
  fieldset.append(legend);
  const checks: HTMLInputElement[] = [];
  const order: PledgeId[] = [];
  const priority = el('p', 'helper', 'Выберите по порядку или используйте готовую программу.');
  fieldset.append(priority);
  for (const promise of promiseOptions) {
    const label = el('label', 'promise-option');
    const input = el('input');
    input.type = 'checkbox';
    input.value = promise.id;
    input.addEventListener('change', () => {
      if (input.checked) order.push(promise.id);
      else order.splice(order.indexOf(promise.id), 1);
      if (order.length)
        priority.textContent =
          'Главная цель — ' +
          promiseOptions.find((p) => p.id === order[0])!.title +
          '. Снимите отметку, чтобы изменить порядок.';
      else priority.textContent = 'Первое выбранное обещание станет главным.';
      const selectedCount = checks.filter((check) => check.checked).length;
      legend.textContent = 'Обещания · ' + selectedCount + ' из 3';
      for (const check of checks) check.disabled = !check.checked && selectedCount >= 3;
      label.classList.toggle('selected', input.checked);
      localize(fieldset);
    });
    checks.push(input);
    label.append(
      input,
      el('span', 'promise-option-copy', el('strong', '', promise.title), el('small', '', promise.group))
    );
    fieldset.append(label);
  }
  const formError = el('p', 'form-error');
  formError.setAttribute('role', 'alert');
  const buttons = el('div', 'button-row');
  buttons.append(actionButton('Назад', onBack, 'button button-quiet'));
  const submit = el('button', 'button button-primary', 'Начать кампанию');
  submit.type = 'submit';
  buttons.append(submit);
  const ready = actionButton(
    'Выбрать медицину, работу и регионы',
    () => {
      for (const check of checks) if (check.checked) check.click();
      for (const check of checks) if (['health', 'jobs', 'regions'].includes(check.value)) check.click();
    },
    'button button-secondary'
  );
  fieldset.append(ready);
  form.append(el('div', 'bio', nameLabel, suggest, backgroundLabel, countryLabel), fieldset, formError, buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const selected = checks.filter((check) => check.checked).map((check) => check.value as PledgeId);
    if (!nameInput.value.trim()) {
      formError.textContent = 'Введите имя кандидата.';
      localize(formError);
      nameInput.focus();
      return;
    }
    if (selected.length !== 3) {
      formError.textContent = 'Для старта выберите ровно три обещания.';
      localize(formError);
      return;
    }
    formError.textContent = '';
    onCreate(
      { name: nameInput.value, background: background.value },
      order,
      country.value as Exclude<CountryId, 'control'>
    );
  });
  page.append(heading, form);
  nameInput.focus();
  return page;
}

export function dashboardScreen(
  state: GameState,
  onChoose: (choiceId: string) => void,
  onHome: () => void
): HTMLElement {
  const page = el('section', 'page-shell game-page');
  const campaign = state.phase === 'campaign';
  const completedMonths = campaign ? state.month : state.month;
  const totalMonths = campaign ? 6 : 48;
  const currentMonth = campaign ? state.month + 1 : state.month + 1;
  const date = campaign
    ? `МЕСЯЦ ${currentMonth} / 6`
    : `ГОД ${Math.floor(state.month / 12) + 1} · МЕСЯЦ ${currentMonth} / 48`;
  const top = el('header', 'game-header');
  const titleGroup = el('div', '');
  titleGroup.append(
    el('p', 'eyebrow', `${phaseLabel(state.phase)} · ${date}`),
    el('h1', '', el('bdi', '', state.candidate.name), ' · ', state.candidate.background)
  );
  if (campaign)
    titleGroup.append(
      el(
        'p',
        'helper',
        `Прогноз выборов ${electionScore(state.stats, state.groups)} · для победы нужно ${electionThreshold(state)}`
      )
    );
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
    const agenda = state.version === 2 && state.step === 'agenda';
    const eventCard = el('section', 'event-card');
    const eventHeader = el('header', 'event-header');
    eventHeader.append(
      el(
        'p',
        'eyebrow',
        agenda ? 'КВАРТАЛ ' + (1 + state.month / 3) + ' ИЗ 16' : campaign ? 'ПОВЕСТКА КАМПАНИИ' : 'РЕШЕНИЕ МЕСЯЦА'
      ),
      el(
        'span',
        'event-mark',
        campaign ? 'До выборов · ' + (6 - state.month) + ' мес.' : 'Бюджет · ' + state.stats.budget
      )
    );
    eventCard.append(
      eventHeader,
      el('h2', '', agenda ? 'Повестка правительства' : scenario.title),
      el(
        'p',
        'event-description',
        agenda
          ? `Резерв ${state.stats.budget} · Голоса ${availableVotes(state)} из 52. Выберите одно действие, затем решите вопрос месяца.`
          : scenario.description
      ),
      el('p', 'choice-prompt', agenda ? 'Пилот → Закон → Внедрение' : 'Ваш ответ')
    );
    if (state.version === 2 && state.flags.valleyStory) {
      const news = el('div', 'note-card');
      news.setAttribute('aria-live', 'polite');
      const origin = state.activeCardId && sourceFor(state, state.activeCardId);
      if (origin)
        news.append(el('strong', '', 'Почему сейчас? ' + origin.title + ' · ' + storyText(origin.detail)));
      const recent = state.history.filter(
        (entry) =>
          (entry.kind === 'effect' && entry.turn === (campaign ? state.month + 1 : state.month + 7)) ||
          (entry.id === 'overdue' && state.month === 6 && !campaign) ||
          (entry.kind === 'choice' &&
            entry.turn === (campaign ? state.month : state.month + 6) &&
            entry.turn !== 6)
      );
      for (const entry of recent) {
        news.append(journalLine(entry.detail, state.candidate.name));
        if (Object.values(entry.actualDelta).some(Boolean))
          news.append(el('small', '', formatDelta(entry.actualDelta)));
      }
      if (!campaign && state.month === 0) {
        const bonuses = [
          state.flags.jobsDiscount && 'занятость −2 к цене пилота',
          state.flags.pilotDiscount && 'региональный эксперимент −2 к цене пилота',
          state.flags.fundDiscount && 'фонд −2 к цене регионального пилота',
          state.flags.jobsVotes && 'переговоры +3 голоса',
          state.flags.councilVotes && 'советы +3 голоса',
        ].filter(Boolean);
        if (bonuses.length) news.append(el('p', '', 'Договорённости для будущих реформ · ' + bonuses.join(' · ')));
      }
      if (campaign && state.month > 0 && state.month <= 2)
        news.append(el('p', '', 'Встреча с Надеждой · месяц 3'));
      if (routeOpen(state)) {
        const cost = routePrice(state);
        news.append(el('p', '', 'До конца месяца 6 · за просрочку доверие −5, регионы −6.'));
        const pay = actionButton(
          'Запустить рейс · −' + cost + ' бюджета · без траты хода',
          () => onChoose('fund-route'),
          'button button-secondary'
        );
        pay.disabled = state.stats.budget < cost;
        news.append(pay);
      }
      if (state.flags.government) {
        const turn = campaign ? state.month + 1 : state.month + 7;
        const recurring =
          state.flags.deck && !campaign && state.month < 45
            ? state.promises.filter((p) => p.progress > 0).length
            : 0;
        if (agenda && state.flags.deck)
          news.append(
            el(
              'p',
              '',
              'Каждая начатая программа стоит 1 за квартал со следующего квартала. При дефиците падают доверие и услуги.'
            )
          );
        const due =
          recurring + state.obligations.filter((o) => o.dueTurn <= turn + 3).reduce((sum, o) => sum + o.cost, 0);
        if (due)
          news.append(
            el(
              'p',
              '',
              (campaign
                ? 'При победе в первый месяц срока · '
                : 'Обязательные платежи в следующие три месяца · ') + due
            )
          );
      }
      if (!campaign && state.flags.deck) {
        for (const warning of warnings(state)) news.append(el('p', '', warning));
        if (!state.flags.skillUsed && careers[state.backgroundId])
          news.append(el('small', '', 'Один раз за срок · ' + careers[state.backgroundId]));
      }
      if (agenda && state.month > 0 && state.month % 12 === 0) news.prepend(el('strong', '', yearly(state)));
      if (news.childElementCount) eventCard.insertBefore(news, eventHeader);
    }
    const choices = el('div', 'choice-list');
    const orderedChoices =
      state.version === 2
        ? state.answerOrder.map((id) => scenario.choices.find((choice) => choice.id === id)!).filter(Boolean)
        : scenario.choices;
    if (agenda) {
      const visits = el('details', 'agenda-visits');
      visits.append(el('summary', '', 'Выездная приёмная · выбрать группу'));
      const visitList = el('div', 'choice-list');
      visits.append(visitList);
      for (const option of agendaOptions(state)) {
        const button = actionButton('', () => onChoose(option.id), 'agenda-option');
        button.disabled = option.cost > state.stats.budget;
        const impact = formatDelta(option.delta).replace('Фактические изменения: ', '');
        button.append(
          el('strong', '', option.title),
          el(
            'small',
            '',
            (option.cost ? 'Расход ' + option.cost + ' · ' : '') +
              impact +
              (button.disabled ? ' · Не хватает средств. Пересмотрите льготы.' : '')
          )
        );
        (option.id.startsWith('visit-') ? visitList : choices).append(button);
      }
      choices.insertBefore(visits, choices.lastChild);
    } else
      for (const [index, choice] of orderedChoices.entries()) {
        const button = actionButton('', () => onChoose(choice.id), 'choice-card');
        button.append(
          el('span', 'choice-index', String(index + 1).padStart(2, '0')),
          el(
            'span',
            'choice-copy',
            el('strong', '', choice.title),
            el('span', '', choice.detail),
            choiceEffects(choice)
          ),
          el('span', 'choice-arrow', '→')
        );
        if (
          state.version === 2 &&
          state.flags.government &&
          state.stats.budget + (choice.changes.budget ?? 0) < 0
        ) {
          button.disabled = true;
          button
            .querySelector('.choice-copy')
            ?.append(el('small', '', 'Недостаточно средств. Пополните резерв в следующем квартале.'));
        }
        choices.append(button);
      }
    eventCard.append(choices);
    if (scenario.title === 'Последний автобус') eventCard.classList.add('opening');
    mainColumn.append(eventCard);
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
  if (state.version === 2 && state.flags.government) {
    promises.append(
      el(
        'p',
        'helper',
        'Главная цель — ' +
          state.promises[0]!.title +
          '. К концу года 1 нужен пилот (иначе доверие −3), года 2 — закон (иначе поддержка −4). Внедрение к концу года 3 даст +4 доверия.'
      )
    );
  }
  for (const promise of state.promises) {
    const row = el('div', 'promise-status-row');
    row.append(
      el(
        'div',
        'promise-title-row',
        el('span', '', promise.title),
        el(
          'small',
          '',
          state.version === 2 && state.flags.government
            ? ['Обещано', 'Пилот', 'Закон', 'Внедрено'][promise.progress]!
            : promiseStatus(promise.progress)
        )
      )
    );
    const bar = el('div', 'meter meter-small');
    const fill = el('span');
    fill.style.width = `${Math.min(100, (promise.progress / 3) * 100)}%`;
    bar.append(fill);
    row.append(bar);
    promises.append(row);
  }

  const journal = el('section', 'rail-card journal-card');
  journal.append(el('p', 'eyebrow', 'ХРОНИКА'), el('h2', '', 'Недавние решения'));
  const recent = state.history.slice(-5).reverse();
  for (const entry of recent) {
    const item = el('article', 'journal-entry');
    item.append(
      el('small', '', entry.date),
      el('strong', '', entry.title),
      journalLine(entry.detail, state.candidate.name)
    );
    if (state.version === 2) {
      const journalEntry = entry as JournalEntry;
      item.id = 'record-' + journalEntry.id;
      if (journalEntry.kind === 'choice' || journalEntry.kind === 'effect')
        item.append(el('small', '', formatDelta(journalEntry.actualDelta)));
    }
    journal.append(item);
  }
  if (state.version === 2 && state.flags.deck && !campaign) {
    for (const group of groupDetails) {
      const memories = state.causes.filter((c) => c.turn > 6 && c.actualDelta[group.id]).slice(-3);
      if (!memories.length) continue;
      const person = el('details', 'helper');
      person.append(el('summary', '', witnesses[group.id] + ' · отношение ' + (state.people[group.id] ?? 0)));
      for (const m of memories) person.append(el('p', '', m.title + ' · ' + storyText(m.detail)));
      groups.append(person);
    }
  }
  const report = el(
    'details',
    'rail-card report',
    el('summary', '', 'Показатели страны · бюджет ' + state.stats.budget),
    metrics
  );
  report.open = window.matchMedia('(min-width: 951px)').matches;
  rail.append(groups, promises, journal);
  if (report.open) rail.prepend(report);
  else mainColumn.prepend(report);
  layout.append(mainColumn, rail);
  page.append(top, layout, actionButton('На главный экран', onHome, 'button button-quiet back-home'));
  return page;
}

export function electionScreen(state: GameState, onContinue: () => void): HTMLElement {
  const score = state.electionScore ?? 0;
  const won = electionWon(state, score);
  const page = el('section', 'page-shell result-page');
  const card = el('article', won ? 'result-card result-win' : 'result-card result-loss');
  card.append(
    el('p', 'eyebrow', 'ВЫБОРЫ · РЕЗУЛЬТАТ'),
    el('div', 'result-symbol', won ? '✓' : '—'),
    el('h1', '', won ? el('span', '', el('bdi', '', state.candidate.name), ', вы избраны') : 'Кампания завершена'),
    el(
      'p',
      'lede',
      won
        ? 'Избиратели дали вам мандат на один срок. Теперь каждое решение потребует времени, ресурсов и поддержки парламента.'
        : 'Поддержки оказалось недостаточно. Хроника показывает, какие решения повлияли на результат.'
    )
  );
  const scoreLine = el('div', 'score-line');
  scoreLine.append(
    el('span', '', `Число поддержки · порог ${electionThreshold(state)}`),
    el('strong', '', `${score} / 100`)
  );
  const scoreBar = el('div', 'meter score-meter');
  const scoreFill = el('span');
  scoreFill.style.width = `${score}%`;
  scoreBar.append(scoreFill);
  card.append(scoreLine, scoreBar);
  card.append(electionBreakdown(state));
  card.append(
    actionButton(won ? 'Начать президентский срок' : 'Начать новую кампанию', onContinue, 'button button-primary')
  );
  page.append(card);
  return page;
}

export function endingScreen(
  state: GameState,
  onNewGame: () => void,
  home: () => void,
  replay: (different: boolean) => void
): HTMLElement {
  const defeated = state.phase === 'defeated';
  const page = el('section', 'page-shell ending-page');
  const heading = el('header', 'section-heading');
  heading.append(
    el('p', 'eyebrow', defeated ? 'ИТОГ КАМПАНИИ' : 'ИТОГ ПРЕЗИДЕНТСКОГО СРОКА'),
    el('h1', '', defeated ? 'Одна история завершилась' : 'Срок завершён. Последствия остались.'),
    el(
      'p',
      'lede',
      defeated
        ? el('span', '', el('bdi', '', state.candidate.name), ' не получил мандат. Вот что запомнила страна.')
        : 'Нет единого балла за президентство: у разных людей остались разные воспоминания.'
    )
  );
  if (defeated && state.electionScore !== null)
    heading.append(
      el('p', 'helper', `Прогноз выборов ${state.electionScore} · для победы нужно ${electionThreshold(state)}`)
    );
  if (defeated && state.version === 2 && state.flags.valleyStory)
    heading.append(el('p', 'helper', storyText(state.history.at(-1)!.detail)));
  if (defeated) heading.append(electionBreakdown(state));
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
    row.append(
      el('strong', '', promise.title),
      el('span', 'promise-pill', promiseStatus(promise.progress)),
      el('p', '', `${promise.progress} из 3 шагов отражены в решениях.`)
    );
    pledges.append(row);
  }
  summary.append(stats, pledges);
  const timeline = el('section', 'rail-card ending-timeline');
  timeline.append(el('p', 'eyebrow', 'ХРОНИКА'), el('h2', '', 'Путь решений'));
  for (const entry of [...state.history].reverse()) {
    const item = el('article', 'journal-entry');
    item.append(
      el('small', '', entry.date),
      el('strong', '', entry.title),
      journalLine(entry.detail, state.candidate.name)
    );
    if (state.version === 2) {
      const journalEntry = entry as JournalEntry;
      item.id = 'record-' + journalEntry.id;
      if (journalEntry.kind === 'choice' || journalEntry.kind === 'effect')
        item.append(el('small', '', formatDelta(journalEntry.actualDelta)));
    }
    timeline.append(item);
  }
  const controls = el('div', 'button-row', actionButton('Новая кампания', onNewGame, 'button button-primary'));
  if (state.version === 2 && state.flags.deck) {
    if (!defeated) {
      const result = legacy(state);
      heading.querySelector('h1')!.textContent = result.headline;
      heading.querySelector('.lede')!.textContent =
        'Выполнено ' +
        result.done +
        ' из 3 · Доверие ' +
        state.stats.trust +
        ' · Резерв ' +
        state.stats.budget +
        ' · Разрыв поддержки ' +
        result.gap;
      const project = [...state.promises].sort((a, b) => b.progress - a.progress)[0]!;
      for (const text of [...result.signs.slice(1), ...result.badges])
        heading.append(el('span', 'promise-pill', text));
      const group = groupDetails.find((g) => g.id === result.weakest)!;
      const witness = state.history.filter((e) => e.id.startsWith('letter')).at(-1);
      const facts = [
        [
          project.title + ' · ' + project.progress + '/3',
          state.history.filter((e) => e.promiseDelta?.[project.id]).at(-1),
        ],
        [
          group.title + ' · ' + result.before + ' → ' + result.after,
          state.history.filter((e) => e.actualDelta[group.id]).at(-1),
        ],
        [witness ? storyText(witness.text) : undefined, witness],
      ] as const;
      for (const [text, entry] of facts)
        if (text) {
          const link = el('a', 'legacy-link', text);
          if (entry) link.href = '#record-' + entry.id;
          heading.append(link);
        }
      if (state.invitation)
        heading.append(
          el(
            'p',
            'helper',
            'Остался открытым вопрос о компенсации после решения «' + state.invitation.title + '».'
          )
        );
    }
    const alternative =
      state.causes[0]?.answerId === 'route' ? 'начать с пятничного рейса' : 'сразу пообещать ежедневный рейс';
    heading.append(el('p', 'lede', 'Что изменится, если в этот раз ' + alternative + '?'));
    controls.append(
      actionButton('Та же страна', () => replay(false), 'button button-secondary'),
      actionButton('Другая судьба', () => replay(true), 'button button-secondary')
    );
  }
  controls.append(actionButton('На главный экран', home, 'button button-quiet'));
  page.append(heading, controls, summary, timeline);
  return page;
}

export function errorScreen(
  message: string,
  onRetry: () => void,
  onReset?: () => void,
  onRestore?: () => void,
  retryLabel = 'Повторить',
  onCancel?: () => void
): HTMLElement {
  const page = el('section', 'page-shell error-page');
  const card = el('article', 'result-card result-loss');
  card.append(
    el('p', 'eyebrow', 'СОХРАНЕНИЕ НЕДОСТУПНО'),
    el('h1', '', 'Не удалось продолжить игру'),
    el('p', 'lede', message),
    el('p', 'helper', 'Перед перезагрузкой убедитесь, что хотите продолжить с последней сохранённой позиции.')
  );
  const buttons = el('div', 'button-row', actionButton(retryLabel, onRetry, 'button button-secondary'));
  if (onCancel)
    buttons.append(actionButton('Отменить ход и загрузить сохранение', onCancel, 'button button-quiet'));
  if (onRestore) buttons.append(actionButton('Восстановить резерв V2', onRestore, 'button button-secondary'));
  if (onReset) buttons.append(actionButton('Удалить сохранение и начать', onReset, 'button button-primary'));
  card.append(buttons);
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

function formatDelta(delta: Partial<Readonly<Record<StatId | GroupId, number>>>): string {
  const labels: Record<string, string> = {
    ...effectsLabels,
    ...Object.fromEntries(groupDetails.map(({ id, title }) => [id, title])),
  };
  const changes = Object.entries(delta).map(([id, value]) => `${labels[id]} ${value! > 0 ? '+' : ''}${value}`);
  return changes.length ? `Фактические изменения: ${changes.join(', ')}` : 'Показатели не изменились.';
}

function electionBreakdown(state: GameState): HTMLElement {
  const section = el('section', 'helper');
  const parts = electionComponents(state.stats, state.groups);
  section.append(
    el(
      'p',
      '',
      `Вклады: поддержка ${parts.popularity.toFixed(2)}, доверие ${parts.trust.toFixed(2)}, институты ${parts.institutions.toFixed(2)}, группы ${parts.groups.toFixed(2)}. Сумма округляется один раз; это не процент голосов.`
    )
  );
  for (const { cause, before, after } of electionTrace(state)) {
    section.append(
      el('p', '', `${cause.title}: ${before.toFixed(1)} → ${after.toFixed(1)} (${formatDelta(cause.actualDelta)})`)
    );
  }
  return section;
}

// Keep saved history byte-for-byte intact for conflict checks. Never rewrite candidate names.
function storyText(text: string): string {
  return text.replace(/(?<![а-яёА-ЯЁ])Вера(?= )/g, 'Надежда');
}

function journalLine(detail: string, name: string) {
  const prefix = name + ' выходит на выборы';
  return detail.startsWith(prefix)
    ? el('p', '', el('bdi', '', name), detail.slice(name.length))
    : el('p', '', storyText(detail));
}
