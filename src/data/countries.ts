import type { Delta } from '../sim/types';

export const countries = {
  control: { title: 'Контрольная страна', delta: { rural: 0, budget: 0 } },
  port: { title: 'Порт', delta: { employment: -8, business: 5, rural: 0, budget: 0 } },
  capital: { title: 'Столица', delta: { services: -7, students: 6, rural: 0, budget: 0 } },
  valley: { title: 'Долина', delta: { rural: -6, budget: 4 } },
} satisfies Readonly<Record<string, { readonly title: string; readonly delta: Delta }>>;

export type CountryId = keyof typeof countries;
