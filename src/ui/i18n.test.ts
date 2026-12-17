import { describe, expect, it } from 'vitest';
import { preference, translator, languages } from './i18n';

const tables = import.meta.glob<Record<string, string>>('./locales/*.json', { eager: true, import: 'default' });
describe('localization', () => {
  it('defaults to English and supports explicit Russian', () => {
    expect(preference(null)).toBe('en');
    expect(preference('unknown')).toBe('en');
    expect(preference('ru')).toBe('ru');
  });
  it('keeps numerical and punctuation boundaries', () => {
    const tr = translator({ Год: 'Year', 'Год выборов': 'Election year', из: 'of' });
    expect(tr('Год выборов · 2 из 4')).toBe('Election year · 2 of 4');
    expect(tr('Годовой приз')).toBe('Годовой приз');
  });
  for (const [code] of languages) {
    if (code === 'ru') continue;
    it(code + ' has all authored phrases, including the different opening routes', () => {
      const dict = tables['./locales/' + code + '.json']!;
      expect(Object.keys(dict).sort()).toEqual(Object.keys(tables['./locales/en.json']!).sort());
      expect(Object.values(dict).filter((v) => !v.trim() || /[а-яё]/i.test(v))).toEqual([]);
      const tr = translator(dict);
      for (const title of [
        'Последний автобус',
        'Последний поезд',
        'Последний паром',
        'Число поддержки составило 52.1',
      ]) {
        expect(tr(title)).not.toMatch(/[а-яё]/i);
      }
    });
  }
});
