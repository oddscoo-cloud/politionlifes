import type { Delta, GroupId, PledgeId } from '../sim/types';

interface Reform {
  group: GroupId;
  pilot: string;
  price: number;
  law: string;
  exception: string;
  rollout: string;
  cost: number;
  benefit: Delta;
  letter: string;
}

export const reforms: Record<PledgeId, Reform> = {
  health: {
    group: 'retirees', pilot: 'Вечерний приём', price: 4, law: 'Стандарт доступа',
    exception: 'малые отделения', rollout: 'Сеть кабинетов', cost: 6, benefit: { services: 5 },
    letter: 'Нина впервые попала к врачу после работы.',
  },
  jobs: {
    group: 'workers', pilot: 'Оплачиваемая практика', price: 3, law: 'Гарантия ставки',
    exception: 'малые фирмы', rollout: 'Трудовые контракты', cost: 5, benefit: { employment: 5 },
    letter: 'Илья прислал фотографию первого расчётного листа.',
  },
  homes: {
    group: 'families', pilot: 'Ремонт пустого дома', price: 5, law: 'Предел аренды',
    exception: 'центр города', rollout: 'Заселение квартир', cost: 7, benefit: { services: 4 },
    letter: 'Мира вернула ключи от съёмной комнаты и переехала с детьми в квартиру.',
  },
  schools: {
    group: 'students', pilot: 'Школьный автобус', price: 3, law: 'Доступ к занятиям',
    exception: 'вечерние занятия', rollout: 'Общая сеть классов', cost: 5, benefit: { services: 4 },
    letter: 'Лев больше не пропускает первый урок.',
  },
  regions: {
    group: 'rural', pilot: 'Два маршрута', price: 4, law: 'Минимум рейсов',
    exception: 'выходные', rollout: 'Областная сеть', cost: 6, benefit: { employment: 3 },
    letter: 'Надежда прислала новое расписание. Из соседнего посёлка теперь тоже можно доехать до больницы.',
  },
  energy: {
    group: 'business', pilot: 'Накопители', price: 5, law: 'Резерв сети',
    exception: 'малые узлы', rollout: 'Стабильная сеть', cost: 7, benefit: { services: 3, employment: 2 },
    letter: 'Ян закончил смену без единого простоя.',
  },
};
