import { thresholds, witnesses } from '../../sim/society';
import { groupIds } from '../../sim/effects';
import { voices, outcomes } from './voices';
import type { Answer, Card, Delta, Follow, PledgeId } from '../../sim/types';
import { ordinary } from './ordinary';

export function answer(id: string, label: string, delta: Delta, cost = 0, follow?: Follow): Answer {
  return { id, label, cost, requires: [], now: { delta }, reaction: label, ...(follow ? { follow } : {}) };
}
function branch(target: string, text: string, delta: Delta): Follow {
  return { kind: 'scene', target, minDelay: 2, maxDelay: 4, fallback: { text, effect: { delta } } };
}
function gated(a: Answer, pledge: PledgeId, min: 1 | 2 | 3): Answer {
  return { ...a, requires: [{ kind: 'stage', pledge, min }] };
}
export function card(
  id: string,
  title: string,
  body: string,
  answers: Answer[],
  topic = id,
  from = 1,
  to = 48
): Card {
  return { id, title, body, topic, answers, requires: [], from: from + 6, to: to + 6 };
}

const combinations: Record<string, string> = {
  health01: 'Нанять сменного фармацевта',
  health02: 'Оплатить выезд второго врача',
  jobs01: 'Нанять подменную бригаду',
  jobs02: 'Открыть вторую волну практики',
  homes01: 'Переоборудовать соседний корпус',
  homes02: 'Арендовать подъёмник до конца конкурса',
  schools01: 'Арендовать зал клуба',
  schools02: 'Оплатить второго преподавателя',
  regions01: 'Добавить местную электричку',
  regions02: 'Арендовать пассажирский катер',
  energy01: 'Субсидировать оба тарифа',
  energy02: 'Оплатить обходную линию',
};
const regular = ordinary.map(([id, title, a, b, x, y], index) => {
  const topic = id.slice(0, -2) as PledgeId;
  const choices = [answer('a', a, { [x]: 3, [y]: -2 }), answer('b', b, { [y]: 3, [x]: -2 })];
  if (combinations[id]) choices.push(gated(answer('both', combinations[id], { [x]: 2, [y]: 2 }, 4), topic, 2));
  return card(
    id,
    title,
    voices[index]!,
    choices.map((a, i) => ({ ...a, reaction: outcomes[index]![i] ?? 'Обе стороны приняли совместный план.' })),
    topic
  );
});

export const dates: Record<number, string> = {
  1: 'first',
  12: 'report',
  24: 'middle',
  36: 'last-budget',
  48: 'signature',
};
const emergencies: Record<string, Answer[]> = {
  budget: [
    answer('cut', 'Урезать закупки', { budget: 7, services: -3 }),
    answer('levy', 'Ввести сбор', { budget: 6, business: -4 }),
    {
      ...answer('medic', 'Врач · сохранить медицинские закупки', { budget: 7 }),
      requires: [
        { kind: 'flag', id: 'doctor', value: true },
        { kind: 'flag', id: 'skillUsed', value: false },
      ],
    },
  ],
  services: [
    answer('move', 'Перераспределить персонал', { services: 6, employment: -3 }),
    answer('pay', 'Вскрыть резерв', { services: 9 }, 4),
    answer('volunteer', 'Призвать волонтёров', { services: 3, workers: -2 }),
  ],
  institutions: [
    answer('audit', 'Независимый аудит', { institutions: 7, popularity: -3 }),
    answer('panel', 'Открытый комитет', { institutions: 5, parliament: -2 }),
  ],
  parliament: [
    answer('cabinet', 'Кабинет согласия', { parliament: 8, trust: -4 }),
    answer('listen', 'Открытые слушания', { parliament: 5, popularity: -2 }),
  ],
};
export const special = [
  ...thresholds.flatMap(([key, title, , , goal]) =>
    [1, 2].map((stage) =>
      card(
        'crisis-' + key + '-' + stage,
        title + (stage === 2 ? ' · повторная проверка' : ''),
        (stage === 1
          ? 'Службы запросили срочную помощь.'
          : 'Первых мер не хватило. Повторный кризис подорвал доверие.') +
          ' Для выхода нужно ' +
          goal +
          '.',
        emergencies[key]!.map((a) =>
          stage === 1 ? a : { ...a, now: { delta: { ...a.now.delta, trust: (a.now.delta.trust ?? 0) - 1 } } }
        ),
        'urgent'
      )
    )
  ),
  ...groupIds.flatMap((g) =>
    Array.from({ length: 8 }, (_, i) =>
      card(
        'demand-' + g + '-' + (i + 1),
        witnesses[g] + (i ? ' снова просит слова' : ' передаёт петицию'),
        'Поддержка упала ниже 40 два месяца подряд. Стороны требуют ответа.',
        [
          answer('pay', 'Срочная помощь', { [g]: 7 }, 4),
          answer('deal', 'Соглашение с депутатами', { parliament: -3, [g]: 4 }),
          answer('refuse', 'Отказать · пересмотр через полгода', { trust: -2, [g]: -2 }),
        ],
        'urgent'
      )
    )
  ),
];

export const eventCatalog: readonly Card[] = [
  ...regular,
  ...special,
  card('first', 'Первые сто дней', 'Кому вы отдадите первое утро в должности?', [
    answer('plan', 'Представить календарь', { institutions: 3, popularity: -1 }),
    answer('families', 'Принять семьи', { families: 3, parliament: -1 }),
    answer('talk', 'Встретиться с фракциями', { parliament: 3, students: -2 }),
  ]),
  card('report', 'Первый отчёт', 'В эфире хватит времени только на одну тему.', [
    answer('risks', 'Открыто обсудить трудности', { trust: 3, popularity: -2 }),
    answer('success', 'Показать достижения', { popularity: 3, institutions: -1 }),
  ]),
  card('middle', 'Середина срока', 'Оппозиция требует объяснить расходы кабинета.', [
    answer('costs', 'Открыть сметы', { institutions: 4, business: -2 }),
    answer('team', 'Пересобрать команду', { parliament: 5, trust: -2 }),
  ]),
  card('last-budget', 'Последний бюджет', 'Выпускники ждут мест для практики.', [
    answer('reserve', 'Пополнить резерв', { budget: 6, families: -3 }),
    answer('intern', 'Оплатить стажировки', { employment: 4 }, 4),
    answer('consult', 'Организовать консультации', { workers: 2, business: -1 }),
  ]),
  card('signature', 'Последняя подпись', 'Кому вы доверите подвести черту?', [
    answer('audit', 'Передать архив аудиторам', { institutions: 3, popularity: -1 }),
    answer('voice', 'Дать слово самой недовольной группе', { parliament: -2 }),
    answer('publish', 'Оставить публичный отчёт', { trust: 2, popularity: -1 }),
  ]),
  card(
    'F01',
    'Вода в долине',
    'В спортзале ночуют 80 семей. Подрядчик откроет общежитие завтра, если получит аванс сегодня.',
    [
      answer(
        'advance',
        'Перечислить аванс',
        { families: 5, institutions: -2 },
        5,
        branch('F02', 'Проверка вернула часть аванса.', { budget: 1 })
      ),
      answer(
        'local',
        'Передать дело муниципалитету',
        { parliament: -2, rural: 3 },
        0,
        branch('F03', 'Районы договорились.', { rural: 1 })
      ),
      answer(
        'gym',
        'Оставить зал ещё на неделю',
        { families: -4, budget: 1 },
        0,
        branch('F04', 'Секции пропустили сезон.', { students: -2 })
      ),
    ],
    'regions',
    4,
    30
  ),
  card('F02', 'Лишний этаж', 'В счёте за общежитие на один этаж больше, чем в здании.', [
    answer('audit', 'Начать аудит', { budget: 2, business: -3 }),
    answer('accept', 'Принять объект под гарантию', { services: 3, trust: -2 }),
  ]),
  card('F03', 'Дорога к убежищу', 'Соседнему району не хватает автобусов для эвакуации.', [
    gated(answer('join', 'Объединить маршруты', { employment: 2, rural: 3 }), 'regions', 1),
    answer('rent', 'Арендовать автобусы', { families: 4 }, 3),
    answer('queue', 'Ввести очерёдность', { families: -2, institutions: 2 }),
    answer('help', 'Позвать волонтёров', { workers: -2, families: 2 }),
  ]),
  card('F04', 'Сезон под угрозой', 'В спортзале ещё живут семьи. Детям негде тренироваться.', [
    answer('fund', 'Компенсировать занятия', { students: 4 }, 2),
    answer('library', 'Перейти в библиотеку', { services: -2, students: 2 }),
    answer('yard', 'Заниматься во дворе', { families: -1, workers: 1 }),
  ]),
  card(
    'J01',
    'Последняя смена',
    'Илья принёс диплом. Завод отказывается его признать.',
    [
      answer(
        'intern',
        'Оплатить стажировку',
        { workers: 4 },
        4,
        branch('J02', 'Практика закончилась.', { employment: 1 })
      ),
      answer(
        'exam',
        'Договориться об экзамене',
        { business: -2, institutions: 2 },
        0,
        branch('J03', 'Илья подал апелляцию.', { workers: -1 })
      ),
      answer('fair', 'Провести ярмарку вакансий', { services: -1, workers: 1 }),
    ],
    'jobs',
    6,
    35
  ),
  card('J02', 'Ещё одна смена', 'Завод просит продлить практику Ильи.', [
    answer('extend', 'Продлить контракт', { employment: 4 }, 3),
    answer('end', 'Завершить практику', { workers: -2, business: 2 }),
    answer('teach', 'Передать наставникам', { services: -1, employment: 2 }),
  ]),
  card('J03', 'Половина не сдала', 'Илья просит ещё одну попытку.', [
    answer('redo', 'Оплатить пересдачу', { workers: 3 }, 2),
    answer('accept', 'Признать опыт', { institutions: -2, employment: 3 }),
    answer('rules', 'Сохранить правила', { institutions: 2, workers: -3 }),
    gated(answer('review', 'Созвать комиссию', { workers: 2 }), 'jobs', 3),
  ]),
  card(
    'H01',
    'Дом с тёмными окнами',
    'Мира нашла пустые квартиры по соседству с очередью на жильё.',
    [
      answer(
        'open',
        'Обнародовать реестр',
        { trust: 3, business: -3 },
        0,
        branch('H02', 'Реестр уточнён.', { institutions: 1 })
      ),
      answer(
        'deal',
        'Договориться с владельцами',
        { business: 3, families: -2 },
        0,
        branch('H03', 'Квартиры остались пустыми.', { families: -1 })
      ),
    ],
    'homes',
    8,
    40
  ),
  card('H02', 'Ошибки в списке', 'Мира узнала в реестре адрес заселённого дома.', [
    answer('fix', 'Исправить публично', { institutions: 3, popularity: -2 }),
    answer('appeal', 'Принять апелляции', { parliament: -2, families: 3 }),
  ]),
  card('H03', 'Ключи под гарантию', 'Собственники просят бюджетных гарантий.', [
    answer('pay', 'Дать гарантию', { families: 5 }, 4),
    answer('limit', 'Ограничить срок', { business: -2, families: 2 }),
    answer('refuse', 'Отказать', { families: -3, budget: 1 }),
    gated(answer('rent', 'Муниципальная аренда', { families: 4, services: -1 }), 'homes', 3),
  ]),
];
export const cards = new Map(eventCatalog.map((c) => [c.id, c]));
