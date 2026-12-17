export const languages = [
  ['ru', 'Русский'],
  ['en', 'English'],
  ['zh', '中文'],
  ['es', 'Español'],
  ['hi', 'हिन्दी'],
  ['ar', 'العربية'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['pt', 'Português'],
  ['ja', '日本語'],
  ['ko', '한국어'],
] as const;

export type Language = (typeof languages)[number][0];

const key = 'beyond-president-language';
const catalogs = import.meta.glob<Record<string, string>>('./locales/*.json', { import: 'default' });
type Catalog = Record<string, string>;

// A rendered line can contain several authored fragments separated by values
// from the simulation. Match whole phrases first, never parts of Cyrillic words.
export function translator(dictionary: Catalog) {
  const keys = Object.keys(dictionary).sort((a, b) => b.length - a.length);
  if (!keys.length) return (line: string) => line;
  const alternatives = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const pattern = new RegExp('(?<![а-яёА-ЯЁ])(?:' + alternatives + ')(?![а-яёА-ЯЁ])', 'gu');
  return (line: string) => line.replace(pattern, (k) => dictionary[k]!);
}
let translate = translator({});
export const tr = (text: string) => translate(text);

export function preference(value: string | null): Language {
  return languages.find(([code]) => code === value)?.[0] ?? 'en';
}

// Retain the authored text so switching languages preserves form values,
// expanded panels, focus and the exact turn, including unsaved input.
const originals = new WeakMap<Text | Attr, string>();
export function localize(root: Element) {
  function apply(node: Text | Attr) {
    const source = originals.get(node) ?? node.nodeValue ?? '';
    if (!/[а-яё]/i.test(source)) return;
    originals.set(node, source);
    const next = tr(source);
    if (node.nodeValue !== next) node.nodeValue = next;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.parentElement?.closest('bdi, .language-select, noscript, script')) apply(node);
  }
  for (const element of root.querySelectorAll('[aria-label],[placeholder],meta[name=description]')) {
    for (const name of ['aria-label', 'placeholder', 'content']) {
      const attr = element.getAttributeNode(name);
      if (attr) apply(attr);
    }
  }
}

export async function initializeLanguage() {
  const menu = document.createElement('select');
  menu.className = 'language-select';
  menu.setAttribute('aria-label', 'Язык');
  for (const [code, label] of languages) menu.add(new Option(label, code));
  document.querySelector('.masthead-actions')!.prepend(menu);
  let current: Language = 'ru';
  async function choose(language: Language, persist: boolean) {
    menu.disabled = true;
    try {
      const dict = language === 'ru' ? {} : await catalogs['./locales/' + language + '.json']!();
      translate = translator(dict);
      current = language;
      if (persist)
        try {
          localStorage.setItem(key, current);
        } catch {
          /* Session only. */
        }
    } catch {
      document.querySelector('#theme-status')!.textContent = 'Language unavailable. Please retry.';
    } finally {
      menu.value = current;
      menu.disabled = false;
      document.documentElement.lang = current;
      document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
      localize(document.documentElement);
    }
  }
  let saved = null;
  try {
    saved = localStorage.getItem(key);
  } catch {
    /* Use the default. */
  }
  menu.onchange = () => void choose(preference(menu.value), true);
  await choose(preference(saved), false);
}
