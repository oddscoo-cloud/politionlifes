import type { PledgeId } from '../sim/types';

export const promiseOptions: readonly { readonly id: PledgeId; readonly title: string; readonly group: string }[] = [
  { id: 'health', title: 'Доступная медицина', group: 'Здравоохранение' },
  { id: 'jobs', title: 'Работа и достойная оплата', group: 'Занятость' },
  { id: 'homes', title: 'Доступное жильё', group: 'Жильё' },
  { id: 'schools', title: 'Сильные школы', group: 'Образование' },
  { id: 'regions', title: 'Равные возможности регионов', group: 'Регионы' },
  { id: 'energy', title: 'Надёжная и чистая энергия', group: 'Энергетика' },
];
