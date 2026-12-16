import type { Scenario } from '../sim/types';

export const campaignScenarios: readonly Scenario[] = [
  {
    title: 'Первое обращение',
    description: 'Штаб готовит выступление, которое задаст тон кампании. Избиратели хотят услышать не только обещания, но и приоритеты.',
    choices: [
      { id: 'clear-plan', title: 'Назвать три измеримые цели', detail: 'Объяснить, чего можно добиться за один срок и что потребует компромисса.', changes: { trust: 3, popularity: 2, institutions: 1 }, groupChanges: { families: 1, workers: 1 } },
      { id: 'big-vision', title: 'Сделать ставку на большой образ будущего', detail: 'Вдохновить сторонников, оставив детали для следующих встреч.', changes: { popularity: 4, trust: -1 }, groupChanges: { students: 2, business: 1 } },
      { id: 'listen-first', title: 'Начать с вопросов к гражданам', detail: 'Провести открытые встречи, прежде чем закреплять программу.', changes: { trust: 3, popularity: 1 }, groupChanges: { rural: 1, retirees: 1 } },
    ],
  },
  {
    title: 'Спор о рабочих местах',
    description: 'Предприятие в промышленном городе объявило о сокращении смен. Работники требуют гарантий, а местный бизнес опасается новых обязательств.',
    choices: [
      { id: 'retraining', title: 'Предложить программу переобучения', detail: 'Она не вернёт каждое прежнее место, но поможет перейти в растущие отрасли.', changes: { employment: 2, budget: -2, trust: 1 }, groupChanges: { workers: 3, business: 1 }, promise: 'jobs', promiseProgress: 1 },
      { id: 'regional-talks', title: 'Собрать переговоры с работодателями и профсоюзом', detail: 'Добиваться временного соглашения и публиковать его условия.', changes: { trust: 2, parliament: 1, popularity: 1 }, groupChanges: { workers: 2, business: 1 } },
      { id: 'tax-pause', title: 'Пообещать временную налоговую передышку', detail: 'Бизнес получит пространство для манёвра, но бюджету станет теснее.', changes: { employment: 1, budget: -3, popularity: 1 }, groupChanges: { business: 3, workers: -1 } },
    ],
  },
  {
    title: 'Дебаты о бюджете',
    description: 'В прямом эфире вас спрашивают, как финансировать медицину и образование, не наращивая долг.',
    choices: [
      { id: 'show-costs', title: 'Показать расчёт и назвать цену', detail: 'Честный ответ может быть менее эффектным, зато позволяет проверить план.', changes: { trust: 3, institutions: 2, popularity: 1 }, groupChanges: { families: 1, retirees: 1 } },
      { id: 'phase-reform', title: 'Предложить вводить реформу поэтапно', detail: 'Снизить нагрузку на бюджет и проверить, работает ли первый этап.', changes: { budget: 2, parliament: 2, services: 1 }, groupChanges: { business: 1, families: 1 }, promise: 'health', promiseProgress: 1 },
      { id: 'bold-promise', title: 'Пообещать быстрый заметный результат', detail: 'Простой ответ поддержит кампанию, но завышенные ожидания будет трудно удержать.', changes: { popularity: 3, trust: -2 }, groupChanges: { students: 1, retirees: 1 } },
    ],
  },
  {
    title: 'Инцидент в штабе',
    description: 'В сеть попала внутренняя переписка сотрудника. Фрагменты вырваны из контекста, но часть формулировок действительно неудачна.',
    choices: [
      { id: 'publish-context', title: 'Опубликовать полный контекст и признать ошибку', detail: 'Открытость не остановит споры, но поможет восстановить доверие.', changes: { trust: 3, institutions: 1, popularity: -1 }, groupChanges: { students: 1, families: 1 } },
      { id: 'independent-review', title: 'Попросить независимую проверку', detail: 'Дать проверяющим время и заранее согласиться опубликовать выводы.', changes: { institutions: 3, trust: 1, popularity: -1 }, groupChanges: { retirees: 1, rural: 1 } },
      { id: 'move-on', title: 'Не усиливать историю и вернуться к программе', detail: 'Сохранить время кампании, приняв риск, что вопросы останутся без ответа.', changes: { popularity: 1, trust: -2 }, groupChanges: { business: 1, workers: -1 } },
    ],
  },
  {
    title: 'Разговор с регионами',
    description: 'Небольшие города говорят, что крупные проекты обходят их стороной. Столичные избиратели ждут быстрых улучшений транспорта.',
    choices: [
      { id: 'regional-fund', title: 'Создать фонд региональных проектов', detail: 'Распределять средства по открытым критериям и публиковать результаты.', changes: { budget: -2, institutions: 2, popularity: 1 }, groupChanges: { rural: 3, workers: 1 }, promise: 'regions', promiseProgress: 1 },
      { id: 'transport-first', title: 'Сначала улучшить транспортные связи', detail: 'Сосредоточиться на маршрутах, которые связывают регионы с рабочими местами.', changes: { employment: 2, budget: -1, services: 1 }, groupChanges: { rural: 2, business: 1 } },
      { id: 'local-councils', title: 'Передать больше решений местным советам', detail: 'Дать регионам свободу выбора вместе с ответственностью за расходы.', changes: { institutions: 2, parliament: 1, budget: 1 }, groupChanges: { rural: 2, business: 1 } },
    ],
  },
  {
    title: 'Последняя неделя кампании',
    description: 'Соперники усилили агитацию, а явка пока неясна. Последний шаг может закрепить доверие или поляризовать аудиторию.',
    choices: [
      { id: 'fact-check', title: 'Провести встречу с проверкой главных обещаний', detail: 'Пригласить вопросы и перечислить риски, которые нельзя устранить за один срок.', changes: { trust: 3, institutions: 2, popularity: 1 }, groupChanges: { families: 1, retirees: 1, students: 1 } },
      { id: 'volunteer-day', title: 'Посвятить день волонтёрам и местным инициативам', detail: 'Показать, что политика начинается с совместной работы на местах.', changes: { popularity: 2, trust: 1 }, groupChanges: { rural: 2, students: 2 } },
      { id: 'contrast', title: 'Сравнить программы с программой соперников', detail: 'Указать на различия без личных выпадов и неподтверждённых обвинений.', changes: { popularity: 2, parliament: 1, trust: 1 }, groupChanges: { workers: 1, business: 1 } },
    ],
  },
];

export const presidencyScenarios: readonly Scenario[] = [
  {
    title: 'Первые сто дней',
    description: 'Кабинет просит определить один приоритет, который задаст темп сроку. Остальные направления придётся согласовывать постепенно.',
    choices: [
      { id: 'health-pilot', title: 'Запустить пилот доступной медицины', detail: 'Начать с районов, где нехватка врачей ощущается сильнее всего.', changes: { services: 3, budget: -2, trust: 1 }, groupChanges: { families: 2, retirees: 2 }, promise: 'health', promiseProgress: 1 },
      { id: 'jobs-program', title: 'Поддержать программы занятости', detail: 'Связать переобучение с реальным спросом работодателей.', changes: { employment: 3, budget: -2, popularity: 1 }, groupChanges: { workers: 2, students: 1 }, promise: 'jobs', promiseProgress: 1 },
      { id: 'open-calendar', title: 'Опубликовать календарь решений и встреч', detail: 'Показать, когда парламент и общество смогут повлиять на план.', changes: { trust: 2, institutions: 2, parliament: 1 }, groupChanges: { students: 1, business: 1 } },
    ],
  },
  {
    title: 'Смета на жильё',
    description: 'Рост стоимости строительства задерживает муниципальные проекты. Семьи ждут доступного жилья, а бюджет уже ограничен.',
    choices: [
      { id: 'housing-partners', title: 'Софинансировать проекты с муниципалитетами', detail: 'Потребовать открытых смет и долгосрочных правил доступной аренды.', changes: { services: 2, budget: -2, institutions: 1 }, groupChanges: { families: 3, rural: 1 }, promise: 'homes', promiseProgress: 1 },
      { id: 'repair-first', title: 'В первую очередь отремонтировать пустующие дома', detail: 'Более медленный запуск, но меньше новых расходов на инфраструктуру.', changes: { services: 1, budget: 1, trust: 1 }, groupChanges: { families: 2, retirees: 1 } },
      { id: 'review-costs', title: 'Провести проверку закупок и сроков', detail: 'Поставить часть строек на паузу, пока не станут ясны причины удорожания.', changes: { budget: 2, institutions: 2, popularity: -1 }, groupChanges: { business: -1, families: 1 } },
    ],
  },
  {
    title: 'Спор в парламенте',
    description: 'Фракции не согласны с деталями законопроекта. Без поправок голосов не хватает, но задержка отодвинет ожидаемые изменения.',
    choices: [
      { id: 'cross-party', title: 'Предложить совместную рабочую группу', detail: 'Согласовать ограниченный набор поправок и общий график проверки.', changes: { parliament: 3, institutions: 1, trust: 1 }, groupChanges: { business: 1, workers: 1 } },
      { id: 'revise-bill', title: 'Изменить проект и вынести его повторно', detail: 'Сохранить основную цель, приняв часть возражений депутатов.', changes: { parliament: 2, services: 1, popularity: -1 }, groupChanges: { families: 1, retirees: 1 } },
      { id: 'public-briefing', title: 'Объяснить гражданам разногласия и подождать', detail: 'Не торопить голосование, пока условия компромисса не станут прозрачнее.', changes: { trust: 2, institutions: 1, parliament: -1 }, groupChanges: { students: 1, rural: 1 } },
    ],
  },
  {
    title: 'Неожиданное наводнение',
    description: 'Сильные дожди повредили дороги и несколько общественных зданий. Местные службы просят экстренную поддержку.',
    choices: [
      { id: 'emergency-reserve', title: 'Выделить средства из резерва', detail: 'Быстрее восстановить жизненно важные объекты, сократив запас бюджета.', changes: { services: 3, budget: -3, trust: 1 }, groupChanges: { rural: 3, families: 1 } },
      { id: 'regional-response', title: 'Передать координацию региональным службам', detail: 'Поддержать местные команды оборудованием и совместным штабом.', changes: { institutions: 2, services: 2, budget: -1 }, groupChanges: { rural: 2, workers: 1 } },
      { id: 'assess-damage', title: 'Сначала провести быструю оценку ущерба', detail: 'Собрать точные данные, рискуя потерять время на первые работы.', changes: { institutions: 2, trust: 1, popularity: -1 }, groupChanges: { rural: -1, business: 1 } },
    ],
  },
  {
    title: 'Дефицит специалистов',
    description: 'Школы и клиники в отдалённых районах не могут закрыть вакансии. Профильные ведомства предлагают разные решения.',
    choices: [
      { id: 'rural-incentives', title: 'Предложить надбавки за работу в регионах', detail: 'Сделать это временной мерой и оценить, удерживает ли она специалистов.', changes: { services: 3, budget: -2, employment: 1 }, groupChanges: { rural: 2, retirees: 1 }, promise: 'health', promiseProgress: 1 },
      { id: 'training-places', title: 'Увеличить места для местного обучения', detail: 'Эффект появится не сразу, зато специалисты будут связаны с местными сообществами.', changes: { services: 2, budget: -1, institutions: 1 }, groupChanges: { students: 2, rural: 1 }, promise: 'schools', promiseProgress: 1 },
      { id: 'mobile-teams', title: 'Создать выездные команды обслуживания', detail: 'Покрыть срочные потребности, пока готовится долгосрочный план.', changes: { services: 2, budget: -1, trust: 1 }, groupChanges: { rural: 2, families: 1 } },
    ],
  },
  {
    title: 'Цены на базовые товары',
    description: 'Цены растут быстрее доходов. Экономисты спорят, поможет ли временная поддержка или она усилит давление на бюджет.',
    choices: [
      { id: 'targeted-help', title: 'Поддержать семьи с низкими доходами', detail: 'Ограничить помощь по понятным критериям и пересмотреть её через квартал.', changes: { popularity: 2, budget: -2, trust: 1 }, groupChanges: { families: 2, retirees: 2 } },
      { id: 'market-review', title: 'Проверить цепочки поставок и конкуренцию', detail: 'Искать причины роста цен, не устанавливая универсальный предел.', changes: { institutions: 2, trust: 1, services: 1 }, groupChanges: { business: 1, workers: 1 } },
      { id: 'budget-guardrails', title: 'Сохранить бюджетный резерв и объяснить ограничения', detail: 'Избежать новых обязательств, признав, что краткосрочная помощь будет меньше.', changes: { budget: 2, trust: 1, popularity: -2 }, groupChanges: { business: 1, families: -1 } },
    ],
  },
  {
    title: 'Энергетический переход',
    description: 'Старые энергоблоки требуют ремонта. Новый план обещает более устойчивую систему, но создаёт неопределённость для работников.',
    choices: [
      { id: 'mixed-investment', title: 'Инвестировать в сеть и разные источники энергии', detail: 'Диверсифицировать поставки и включить обучение работников в план.', changes: { services: 2, budget: -2, employment: 1 }, groupChanges: { workers: 2, business: 1 }, promise: 'energy', promiseProgress: 1 },
      { id: 'safety-first', title: 'Сначала отремонтировать действующую инфраструктуру', detail: 'Снизить риск перебоев, отложив часть долгосрочных проектов.', changes: { services: 2, budget: -1, trust: 1 }, groupChanges: { retirees: 1, workers: 1 } },
      { id: 'public-hearings', title: 'Провести общественные слушания по проектам', detail: 'Дать регионам время сравнить варианты и предложить условия.', changes: { institutions: 2, trust: 2, parliament: 1 }, groupChanges: { rural: 1, students: 1 } },
    ],
  },
  {
    title: 'Школьная инфраструктура',
    description: 'Аудит выявил школы, которым срочно нужен ремонт. Полная программа потребует нескольких бюджетных циклов.',
    choices: [
      { id: 'school-stages', title: 'Утвердить поэтапный ремонт', detail: 'Публиковать график, стоимость и критерии выбора школ.', changes: { services: 3, budget: -2, trust: 1 }, groupChanges: { families: 2, students: 2 }, promise: 'schools', promiseProgress: 1 },
      { id: 'urgent-repairs', title: 'Сначала устранить опасные дефекты', detail: 'Направить средства туда, где задержка несёт наибольший риск.', changes: { services: 2, budget: -1, institutions: 1 }, groupChanges: { families: 2, rural: 1 } },
      { id: 'local-partnerships', title: 'Согласовать софинансирование с регионами', detail: 'Разделить расходы, но позволить регионам выбирать темп работ.', changes: { budget: 1, parliament: 2, services: 1 }, groupChanges: { rural: 2, business: 1 } },
    ],
  },
  {
    title: 'Расследование конфликта интересов',
    description: 'Журналисты задают вопросы о связях подрядчика с бывшим советником. Доказательств нарушения пока нет.',
    choices: [
      { id: 'independent-inquiry', title: 'Назначить независимое расследование', detail: 'Передать проверку органу, который опубликует выводы независимо от исхода.', changes: { institutions: 3, trust: 2, popularity: -1 }, groupChanges: { students: 1, retirees: 1 } },
      { id: 'release-records', title: 'Опубликовать документы закупки', detail: 'Открыть доступ к материалам и объяснить, что именно они подтверждают.', changes: { trust: 3, institutions: 1, popularity: 1 }, groupChanges: { business: 1, families: 1 } },
      { id: 'recusal', title: 'Отстранить советника от решений по контракту', detail: 'Устранить возможное влияние до завершения проверки.', changes: { institutions: 2, parliament: 1, trust: 1 }, groupChanges: { workers: 1, retirees: 1 } },
    ],
  },
  {
    title: 'Забастовка работников',
    description: 'Профсоюз объявил о мирной забастовке из-за условий труда. Руководство просит не допустить перебоев в услугах.',
    choices: [
      { id: 'mediated-talks', title: 'Назначить посредника для переговоров', detail: 'Собрать обе стороны и договориться о сроках ответа на требования.', changes: { trust: 2, employment: 1, parliament: 1 }, groupChanges: { workers: 3, business: 1 } },
      { id: 'publish-standards', title: 'Опубликовать трудовые стандарты и данные', detail: 'Сравнить условия с общими правилами и обозначить, где есть пробелы.', changes: { institutions: 2, trust: 1, popularity: 1 }, groupChanges: { workers: 2, students: 1 } },
      { id: 'continuity-plan', title: 'Согласовать план непрерывности базовых услуг', detail: 'Не вмешиваться в переговоры, но подготовить поддержку для жителей.', changes: { services: 2, trust: 1, employment: -1 }, groupChanges: { retirees: 1, workers: -1 } },
    ],
  },
  {
    title: 'Дипломатическое предложение',
    description: 'Соседняя вымышленная республика предлагает совместный торговый и инфраструктурный проект. Условия ещё можно обсуждать.',
    choices: [
      { id: 'joint-review', title: 'Начать переговоры с парламентским наблюдением', detail: 'Сравнить выгоды, риски и альтернативы до подписания соглашения.', changes: { parliament: 2, institutions: 1, employment: 1 }, groupChanges: { business: 2, workers: 1 } },
      { id: 'regional-consult', title: 'Сначала запросить мнение затронутых регионов', detail: 'Уточнить местные условия и возможные последствия для занятости.', changes: { trust: 2, institutions: 1, popularity: 1 }, groupChanges: { rural: 2, workers: 1 } },
      { id: 'defer-agreement', title: 'Отложить решение до полной оценки', detail: 'Сохранить свободу действий, рискуя упустить часть выгод.', changes: { budget: 1, trust: 1, employment: -1 }, groupChanges: { business: -1, retirees: 1 } },
    ],
  },
];
